# System Architecture — Request Management System (RMS)

This document describes the end-to-end architecture, request lifecycle, frontend component flow, and database schema of the **Service Request Management System (RMS)**.

---

## 1. High-Level System Architecture

```mermaid
flowchart TD
    User["Administrator / Browser"] -->|"HTTP/HTTPS"| NextApp["Next.js 16 App Router (frontend/)"]

    subgraph Frontend ["Frontend Layer (Next.js)"]
        Pages["Pages: /dashboard, /requests, /requests/[id]"]
        UI["Components: Navbar, RequestTable, Modals, Skeletons, ToastProvider"]
        Lib["Client Helpers: api.js, csv.js"]
        Proxy["Next.js Rewrite: /api/* -> BACKEND_URL/api/*"]
        Pages --> UI
        Pages --> Lib
        Lib --> Proxy
    end

    NextApp --> Pages
    Proxy -->|"CORS & JSON over HTTP"| ExpressEntry

    subgraph Backend ["Backend Layer (Node.js & Express.js 5)"]
        ExpressEntry["Entrypoints: server.js (Local) / api/index.js (Vercel)"]
        App["Express App (app.js): CORS + JSON Parser"]
        Routes["Routers: requestRoutes.js, dashboardRoutes.js"]
        Controller["requestController.js"]
        Validator["requestValidator.js"]
        Repository["requestRepository.js (Parameterized $1..$n SQL)"]
        IdGen["requestNumber.js (SERVICE-XXXXXXXX via UUIDv4)"]
        ErrHandler["errorHandler.js (400 / 404 / 409 / 500)"]

        ExpressEntry --> App
        App --> Routes
        Routes --> Controller
        Controller --> Validator
        Controller --> Repository
        Repository --> IdGen
        Controller -.->|"ValidationError / NotFoundError / DB Error"| ErrHandler
    end

    subgraph Database ["Database Layer (Neon PostgreSQL)"]
        Pool["pg.Pool + resilientLookup DNS (database.js)"]
        NeonDB[("Neon PostgreSQL: public.requests")]
        Pool -->|"TLS verify-full"| NeonDB
    end

    Repository --> Pool
```

---

## 2. Backend Request Lifecycle & Error Flow

```mermaid
flowchart LR
    Req["Incoming HTTP Request"] --> Cors["CORS (*) & express.json (100kb limit)"]
    Cors -->|"Malformed JSON"| Err400Json["400 INVALID_JSON"]
    Cors -->|"Valid JSON / GET / DELETE"| Router["Route Match"]

    Router -->|"Unknown Path"| Err404Route["404 ROUTE_NOT_FOUND"]
    Router -->|"/health"| Health["SELECT 1 -> 200 OK"]
    Router -->|"/api/auth/login"| Login["authController.login -> 200 { token, user } / 401"]
    Router -->|"/api/requests*, /api/dashboard, /api/users*"| Auth["authenticate (JWT)"]
    Auth -->|"Missing / invalid / expired token"| Err401["401 UNAUTHORIZED"]
    Auth --> Perm["requirePermission (role)"]
    Perm -->|"Role not allowed"| Err403["403 FORBIDDEN"]
    Perm --> Ctrl["requestController / userController"]

    Ctrl --> Val["Input Validation (parseRequestId, body, query)"]
    Val -->|"Invalid Input"| Err400Val["400 VALIDATION_ERROR"]
    Val -->|"Valid Input"| Repo["requestRepository (Parameterized SQL)"]

    Repo -->|"Record Missing"| Err404Res["404 NOT_FOUND"]
    Repo -->|"PG 23505 / 23514 / 23502"| ErrDb["409 / 400 Constraint Error"]
    Repo -->|"Success"| Resp["200 OK / 201 Created JSON"]
```

---

## 3. End-to-End Frontend & API Flows

```mermaid
sequenceDiagram
    actor Admin as Administrator
    participant UI as Next.js UI (/dashboard, /requests)
    participant Proxy as Next.js Rewrite (/api/*)
    participant API as Express API (backend/)
    participant DB as Neon PostgreSQL

    Note over Admin,DB: Dashboard Load (Single API Request)
    Admin->>UI: Open /dashboard
    UI-->>Admin: Render DashboardSkeleton
    UI->>Proxy: GET /api/dashboard
    Proxy->>API: GET /api/dashboard
    API->>DB: Aggregate counts + latest 5 requests
    DB-->>API: Metrics + recentRequests
    API-->>UI: 200 OK { data }
    UI-->>Admin: Render KPI cards, charts & Recent Requests

    Note over Admin,DB: Create Service Request
    Admin->>UI: Submit RequestFormModal
    UI->>Proxy: POST /api/requests
    Proxy->>API: POST /api/requests
    API->>API: Validate payload & generate SERVICE-XXXXXXXX ID
    API->>DB: INSERT INTO requests (...) VALUES ($1..$9) RETURNING *
    DB-->>API: Created row
    API-->>UI: 201 Created { data }
    UI-->>Admin: Close modal, refresh view & show Toast notification

    Note over Admin,DB: Export Filtered Requests to CSV
    Admin->>UI: Click "Export CSV" on /requests
    UI->>Proxy: GET /api/requests (paginated, limit=100)
    Proxy->>API: GET /api/requests
    API->>DB: SELECT * FROM requests WHERE ... LIMIT $n OFFSET $m
    DB-->>API: Matching rows
    API-->>UI: 200 OK { data, meta }
    UI->>UI: Escape cells (RFC 4180 + formula guard) & build UTF-8 BOM CSV
    UI-->>Admin: Download service-requests-YYYY-MM-DD.csv + Toast
```

---

## 4. Database Schema

```mermaid
erDiagram
    REQUESTS {
        text id PK "SERVICE-XXXXXXXX (UUID-derived 8 digits)"
        text client_name "NOT NULL (2-100 chars)"
        text email "NOT NULL (valid email)"
        text company_name "NOT NULL (2-150 chars)"
        text service_type "NOT NULL CHECK (Bookkeeping | Payroll | Tax Filing | CFO Advisory | Business Incorporation)"
        text description "NOT NULL (5-2000 chars)"
        text priority "NOT NULL DEFAULT Medium CHECK (Low | Medium | High)"
        text status "NOT NULL DEFAULT Pending CHECK (Pending | In Progress | Completed)"
        text due_date "NOT NULL (YYYY-MM-DD)"
        timestamptz created_at "NOT NULL DEFAULT NOW()"
        timestamptz updated_at "NOT NULL DEFAULT NOW()"
    }
    USERS {
        uuid id PK "DEFAULT gen_random_uuid()"
        text name "NOT NULL (2-100 chars)"
        text email UK "NOT NULL, lower-cased"
        text password_hash "NOT NULL (scrypt$salt$hash)"
        text role "NOT NULL DEFAULT viewer CHECK (admin | staff | viewer)"
        timestamptz created_at "NOT NULL DEFAULT NOW()"
    }
```

### Indexes on `public.requests`

| Index Name | Column(s) | Purpose |
| --- | --- | --- |
| `requests_pkey` | `id` (Unique) | Fast primary-key lookups (`GET`, `PUT`, `DELETE` by `SERVICE-XXXXXXXX`) |
| `idx_requests_status` | `status` | Filter queries and dashboard status counts |
| `idx_requests_priority` | `priority` | Filter queries and dashboard priority counts |
| `idx_requests_service_type` | `service_type` | Filter queries and dashboard service breakdown |
| `idx_requests_due_date` | `due_date` | Sorting by due date (`sort_by=due_date`) |
| `idx_requests_created_at` | `created_at DESC` | Default newest-first listing and dashboard `recentRequests` |

---

## 5. Deployment Topology (Vercel + Neon)

```mermaid
flowchart LR
    GitHub["GitHub: sairaghukiran14/Service-Request-Management-System"] -->|"Auto Deploy (Root: frontend/)"| VercelFE["Vercel Project: Frontend (Next.js)"]
    GitHub -->|"Auto Deploy (Root: backend/)"| VercelBE["Vercel Project: Backend (Express Serverless api/index.js)"]
    VercelFE -->|"BACKEND_URL rewrite (/api/*)"| VercelBE
    VercelBE -->|"NEON_POSTGRESS (TLS)"| Neon["Neon PostgreSQL Cloud"]
```

---

## 6. Authentication & Role-Based Access

```mermaid
sequenceDiagram
    actor User
    participant UI as Next.js UI
    participant API as Express API
    participant DB as PostgreSQL

    User->>UI: Submit /login form
    UI->>API: POST /api/auth/login { email, password }
    API->>DB: SELECT user by email
    API->>API: scrypt verify password, sign HS256 JWT (8h)
    API-->>UI: 200 { token, user { role, permissions } }
    UI->>UI: Save token in localStorage, show role-appropriate buttons

    User->>UI: Click Delete on a request
    UI->>API: DELETE /api/requests/:id (Authorization: Bearer token)
    API->>API: Verify signature + expiry
    API->>DB: Re-load user by id (current role)
    alt role grants requests:delete
        API->>DB: DELETE ... WHERE id = $1
        API-->>UI: 200
    else role lacks permission
        API-->>UI: 403 FORBIDDEN
    end
```

| Role | Permissions |
| --- | --- |
| `admin` | `requests:read`, `requests:create`, `requests:update`, `requests:delete`, `users:manage` |
| `staff` | `requests:read`, `requests:create`, `requests:update` |
| `viewer` | `requests:read` |

Roles and permissions are defined once in `backend/src/auth/permissions.js`. The API sends each user's permission list to the frontend, which only uses it to hide buttons; the API checks permissions on every request.
