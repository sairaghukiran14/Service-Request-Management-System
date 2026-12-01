# RMS Frontend

Next.js App Router user interface for the Request Management System (RMS), connected to the Express.js REST API.

## Features

- **Pages & Dynamic Routing**:
  - `/` — Redirects to `/dashboard`
  - `/dashboard` — Single-request (`GET /api/dashboard`) overview with KPI cards, priority & service type breakdowns, and recent requests
  - `/requests` — Full service request table (`Request ID`, `Client Name`, `Company Name`, `Service Type`, `Priority`, `Status`, `Due Date`, `Actions`) with search, `Status` / `Priority` / `Service Type` filters, pagination, and quick status updates
  - `/requests/[id]` — Dynamic request detail page (`GET /api/requests/:id`) with edit and delete actions
- **Reusable Components**:
  - `Navbar` — Responsive header navigation with adaptive `Menu` popover on narrow viewports
  - `RequestTable` — Responsive table that adapts into stacked cards on small screens
  - `RequestFormModal` — Accessible native `<dialog>` form for creating and editing requests with client and server validation
  - `DeleteConfirmModal` — Native `<dialog>` confirmation before deleting requests
  - `ToastProvider` — Top-layer `popover="manual"` toast notifications for CRUD feedback and errors
  - `Skeletons` — Skeleton loading placeholders (`DashboardSkeleton`, `RequestTableSkeleton`, `RequestDetailSkeleton`) during data retrieval

## Environment Setup

Copy `.env.example` to `.env.local`:

```env
# Backend API target used by Next.js /api/* rewrites in next.config.mjs
BACKEND_URL=http://localhost:5001

# Optional direct client-side API URL (leave empty to use the Next.js /api/* proxy)
NEXT_PUBLIC_API_URL=
```

## Run & Build

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Scripts

- `npm run dev` — Start the Next.js development server
- `npm run lint` — Run ESLint
- `npm run build` — Build for production
- `npm run start` — Start the production server
