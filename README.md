# Request Management System (RMS)

Full-stack client service Request Management System built with **Next.js (App Router)**, **Node.js / Express.js**, and **Neon PostgreSQL**.

## Architecture

- [`backend/`](./backend/README.md) — Express.js 5 REST API with Neon PostgreSQL (`pg`), parameterized queries, input validation, `SERVICE-XXXXXXXX` UUID-derived IDs, and dashboard aggregations.
- [`frontend/`](./frontend/README.md) — Next.js 16 App Router UI with responsive dashboard, filterable/searchable request table, dynamic `/requests/[id]` detail page, modal CRUD dialogs, toast notifications, and skeleton loading states.

## Quick Start

### 1. Configure & Start Backend (`http://localhost:5001`)

Create `backend/.env` from `backend/.env.example` and add your `NEON_POSTGRESS` connection string, then run:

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

Open [http://localhost:3000](http://localhost:3000) in your browser.

## API Summary

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/requests` | Create a service request (`SERVICE-XXXXXXXX`) |
| `GET` | `/api/requests` | List, search, filter, and paginate requests |
| `GET` | `/api/requests/:id` | Get request details |
| `PUT` | `/api/requests/:id` | Update a request or its status |
| `DELETE` | `/api/requests/:id` | Delete a request |
| `GET` | `/api/dashboard` | Get dashboard counts and recent requests |
| `GET` | `/health` | Health and database connectivity check |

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
2. **Frontend Project**
   - **Root Directory**: `frontend`
   - **Environment Variables**:
     - `BACKEND_URL` = `https://<your-backend-project>.vercel.app`
