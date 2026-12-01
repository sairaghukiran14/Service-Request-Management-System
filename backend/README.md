# RMS Backend

REST API server for the Request Management System (RMS), built with Node.js, Express.js 5, and Neon PostgreSQL (`pg`) using parameterized queries (`$1`, `$2`, ...). All `/api/*` routes except login require a JWT.

## Features

- **UUID-Derived Service IDs**: Every new request receives a unique `SERVICE-XXXXXXXX` primary key (`id`) derived from `crypto.randomUUID()` (8 digits).
- **Neon PostgreSQL Integration**: Connection pooling with automatic schema creation/migration on startup and resilient DNS fallback (`8.8.8.8` / `1.1.1.1`) if local DNS fails.
- **Validation & Error Handling**: Validates route IDs (`SERVICE-XXXXXXXX`), request bodies, query filters, malformed JSON (`400`), missing resources (`404`), and PostgreSQL constraint errors (`400` / `409`).
- **JWT Authentication**: `POST /api/auth/login` returns an HS256-signed token valid for 8 hours. Passwords are hashed with scrypt. Send the token as `Authorization: Bearer <token>`; missing, invalid or expired tokens get `401`.
- **Role-Based Access Control**: `admin`, `staff` and `viewer` roles mapped to permissions in `src/auth/permissions.js`. Routes check permissions and return `403` when the role is not allowed. The user's role is re-read from the database on every request, so changes take effect immediately.
- **Sorting**: `GET /api/requests` accepts `sort_by=created_at|due_date` and `order=asc|desc` (default: newest first; due date defaults to soonest first).
- **CORS**: Configured for cross-origin access (`CORS_ORIGIN=*` by default) and bound to `0.0.0.0`.

## Setup & Run

1. Copy `.env.example` to `.env` and set your Neon PostgreSQL connection string:

```env
HOST=0.0.0.0
PORT=5001
CORS_ORIGIN=*
NODE_ENV=development
NEON_POSTGRESS=postgresql://username:password@your-neon-host/neondb?sslmode=require
JWT_SECRET=<long random string, at least 32 characters>
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=<password for the first admin>
ADMIN_NAME=Administrator
```

`ADMIN_EMAIL` / `ADMIN_PASSWORD` only create the first admin while the `users` table is empty. Changing them later has no effect.

> Port `5001` is used by default to avoid conflicts with macOS AirPlay Receiver on port `5000`.

2. Install dependencies and start the server:

```bash
cd backend
npm install
npm run dev
```

The server creates the `requests` and `users` tables and indexes automatically on startup and listens on `http://0.0.0.0:5001`.

## Code Layout

| Path | Responsibility |
| --- | --- |
| `src/server.js`, `api/index.js` | Entry points (local server, Vercel function); both call `src/bootstrap.js` |
| `src/app.js` | Express app: middleware, routes, error handler |
| `src/auth/` | JWT signing, password hashing, role permissions, first-admin bootstrap |
| `src/middleware/` | `auth.js` (authenticate, requirePermission), `errorHandler.js` |
| `src/routes/` | URL → controller mapping and per-route permissions |
| `src/controllers/` | HTTP handlers: validate input, call repository, send JSON |
| `src/validators/` | Input validation (`common.js` holds the shared field checks) |
| `src/repositories/` | All SQL (`requests` and `users` tables) |
| `src/db/database.js` | Connection pool, schema, DNS fallback |

## Request Schema

| Field | Type | Rules |
| --- | --- | --- |
| `id` | `string` | Auto-generated primary key in `SERVICE-XXXXXXXX` format |
| `client_name` | `string` | Required, 2–100 characters |
| `email` | `string` | Required, valid email address |
| `company_name` | `string` | Required, 2–150 characters |
| `service_type` | `string` | Required: `Bookkeeping`, `Payroll`, `Tax Filing`, `CFO Advisory`, `Business Incorporation` |
| `description` | `string` | Required, 5–2000 characters |
| `priority` | `string` | Optional on create (default `Medium`): `Low`, `Medium`, `High` |
| `status` | `string` | Optional on create (default `Pending`): `Pending`, `In Progress`, `Completed` |
| `due_date` | `string` | Required, valid calendar date (`YYYY-MM-DD`) |

## Endpoints

| Method | Endpoint | Purpose | Status Codes |
| --- | --- | --- | --- |
Every `/api/*` endpoint except login can also return `401` (not signed in) and `403` (role not allowed).

| Method | Endpoint | Purpose | Roles | Status Codes |
| --- | --- | --- | --- | --- |
| `GET` | `/` | API metadata and available endpoints | Public | `200` |
| `GET` | `/health` | Check API and Neon PostgreSQL connectivity | Public | `200` |
| `POST` | `/api/auth/login` | Sign in with `{ email, password }`; returns `{ token, user }` | Public | `200`, `400`, `401` |
| `GET` | `/api/auth/me` | Current user with `permissions` | Any | `200` |
| `POST` | `/api/requests` | Create a new request | admin, staff | `201`, `400` |
| `GET` | `/api/requests` | List requests (`status`, `priority`, `service_type`, `search`, `sort_by`, `order`, `limit`, `offset`) | All | `200`, `400` |
| `GET` | `/api/requests/:id` | Get a specific request by `SERVICE-XXXXXXXX` ID | All | `200`, `400`, `404` |
| `PUT` | `/api/requests/:id` | Update a request by `SERVICE-XXXXXXXX` ID | admin, staff | `200`, `400`, `404` |
| `DELETE` | `/api/requests/:id` | Delete a request by `SERVICE-XXXXXXXX` ID | admin | `200`, `400`, `404` |
| `GET` | `/api/dashboard` | Get `totalRequests`, `byStatus`, `byPriority`, `byServiceType`, and `recentRequests` | All | `200` |
| `GET` | `/api/users` | List users (never includes password hashes) | admin | `200` |
| `POST` | `/api/users` | Create a user `{ name, email, password, role }` | admin | `201`, `400`, `409` |
| `DELETE` | `/api/users/:id` | Delete a user (not your own account) | admin | `200`, `400`, `404` |

## Tests

```bash
cd backend
npm test
```
