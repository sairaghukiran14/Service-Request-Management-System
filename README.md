# Request Management System (RMS)

Full-stack client service Request Management System built with **Next.js (App Router)**, **Node.js / Express.js**, and **Neon PostgreSQL**.

## Architecture

- [`backend/`](./backend/README.md) — Express.js 5 REST API with Neon PostgreSQL (`pg`), JWT login, role-based access control, parameterized queries, input validation, `SERVICE-XXXXXXXX` UUID-derived IDs, and dashboard aggregations.
- [`frontend/`](./frontend/README.md) — Next.js 16 App Router UI with a sign-in page, role-aware dashboard and request table (search, filters, due-date sorting, pagination, CSV export), dynamic `/requests/[id]` detail page, admin user management, modal CRUD dialogs, toast notifications, and skeleton loading states.

> **Database note:** the assignment specifies MySQL; this project uses PostgreSQL (hosted on Neon) instead. All queries are standard parameterized SQL.

## Roles

| Role | Dashboard & requests | Create / update requests | Delete requests | Manage users |
| --- | --- | --- | --- | --- |
| `admin` | ✅ | ✅ | ✅ | ✅ |
| `staff` | ✅ | ✅ | — | — |
| `viewer` | ✅ (read-only) | — | — | — |

The first admin is created automatically from `ADMIN_EMAIL` / `ADMIN_PASSWORD` when the database has no users. Sign in with that account and add other users from the **Users** page.

**Demo account** (also shown on the sign-in page with copy buttons): `admin@example.com` / `admin@123`. For this to work, the backend must be started with `ADMIN_EMAIL=admin@example.com` and `ADMIN_PASSWORD=admin@123` on an empty database. Because anyone who opens the sign-in page can see these credentials, change them and remove the note from `frontend/app/login/page.jsx` before storing real client data.

## Quick Start

### 1. Configure & Start Backend (`http://localhost:5001`)

Create `backend/.env` from `backend/.env.example` and set `NEON_POSTGRESS`, `JWT_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` (see the comments in that file), then run:

```bash
cd backend
npm install
npm run dev
```

### 2. Configure & Start Frontend (`http://localhost:3000`)

Create `frontend/.env.local` from `frontend/.env.example` (`BACKEND_URL=http://localhost:5001`), then run:

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser and sign in with the admin account from `backend/.env`.

## API Summary

All `/api/*` endpoints except login require an `Authorization: Bearer <token>` header.

| Method | Endpoint | Purpose | Allowed roles |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Exchange email + password for a JWT | Public |
| `GET` | `/api/auth/me` | Current user and permissions | Any signed-in user |
| `POST` | `/api/requests` | Create a service request (`SERVICE-XXXXXXXX`) | admin, staff |
| `GET` | `/api/requests` | List, search, filter, sort, and paginate requests | All roles |
| `GET` | `/api/requests/:id` | Get request details | All roles |
| `PUT` | `/api/requests/:id` | Update a request or its status | admin, staff |
| `DELETE` | `/api/requests/:id` | Delete a request | admin |
| `GET` | `/api/dashboard` | Get dashboard counts and recent requests | All roles |
| `GET` / `POST` | `/api/users` | List / create users | admin |
| `DELETE` | `/api/users/:id` | Delete a user (not yourself) | admin |
| `GET` | `/health` | Health and database connectivity check | Public |

## Verification Commands

```bash
# Backend unit/API tests
npm --prefix backend test

# Frontend lint & production build
npm --prefix frontend run lint
npm --prefix frontend run build
```

## Deploy on Vercel from GitHub

Import `sairaghukiran14/Service-Request-Management-System` twice in Vercel from the same repository:

1. **Backend Project**
   - **Root Directory**: `backend`
   - **Environment Variables**:
     - `NEON_POSTGRESS` = your Neon PostgreSQL connection string
     - `CORS_ORIGIN` = `*`
     - `JWT_SECRET` = a long random string (required; the API will not start without it)
     - `ADMIN_EMAIL` / `ADMIN_PASSWORD` = the first admin account (only used while there are no users)
2. **Frontend Project**
   - **Root Directory**: `frontend`
   - **Environment Variables**:
     - `BACKEND_URL` = `https://<your-backend-project>.vercel.app`
