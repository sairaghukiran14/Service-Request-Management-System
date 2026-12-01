# RMS Backend

Public REST API server for the Request Management System (RMS), built with Node.js, Express.js 5, and Neon PostgreSQL (`pg`) using parameterized queries (`$1`, `$2`, ...).

## Features

- **UUID-Derived Service IDs**: Every new request receives a unique `SERVICE-XXXXXXXX` primary key (`id`) derived from `crypto.randomUUID()` (8 digits).
- **Neon PostgreSQL Integration**: Connection pooling with automatic schema creation/migration on startup and resilient DNS fallback (`8.8.8.8` / `1.1.1.1`) if local DNS fails.
- **Validation & Error Handling**: Validates route IDs (`SERVICE-XXXXXXXX`), request bodies, query filters, malformed JSON (`400`), missing resources (`404`), and PostgreSQL constraint errors (`400` / `409`).
- **Public CORS**: Configured for cross-origin access (`CORS_ORIGIN=*` by default) and bound to `0.0.0.0`.

## Setup & Run

1. Copy `.env.example` to `.env` and set your Neon PostgreSQL connection string:

```env
HOST=0.0.0.0
PORT=5001
CORS_ORIGIN=*
NODE_ENV=development
NEON_POSTGRESS=postgresql://username:password@your-neon-host/neondb?sslmode=require
```

> Port `5001` is used by default to avoid conflicts with macOS AirPlay Receiver on port `5000`.

2. Install dependencies and start the server:

```bash
cd backend
npm install
npm run dev
```

The server initializes the `requests` table and indexes automatically on startup and listens on `http://0.0.0.0:5001`.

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
| `GET` | `/` | API metadata and available endpoints | `200` |
| `GET` | `/health` | Check API and Neon PostgreSQL connectivity | `200` |
| `POST` | `/api/requests` | Create a new request | `201`, `400` |
| `GET` | `/api/requests` | List requests (`status`, `priority`, `service_type`, `search`, `limit`, `offset`) | `200`, `400` |
| `GET` | `/api/requests/:id` | Get a specific request by `SERVICE-XXXXXXXX` ID | `200`, `400`, `404` |
| `PUT` | `/api/requests/:id` | Update a request by `SERVICE-XXXXXXXX` ID | `200`, `400`, `404` |
| `DELETE` | `/api/requests/:id` | Delete a request by `SERVICE-XXXXXXXX` ID | `200`, `400`, `404` |
| `GET` | `/api/dashboard` | Get `totalRequests`, `byStatus`, `byPriority`, `byServiceType`, and `recentRequests` | `200` |

## Tests

```bash
cd backend
npm test
```
