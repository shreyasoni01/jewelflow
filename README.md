# JewelFlow Smart Jewellery ERP — Bansi Jewellers, Jamnagar

Unified, production-ready jewellery ERP using **MySQL 8.4 LTS** as the sole database engine.

## Architecture Overview

```text
JewelFlow ERP/
├── frontend/                  # React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Axios (dev :5173)
│   ├── src/
│   │   ├── components/        # Reusable UI components, Login, Header, QR Certificate
│   │   ├── context/           # AuthContext, ThemeContext
│   │   ├── lib/               # Unified Axios API client (withCredentials + Bearer), formatters, exports
│   │   ├── modules/           # Full ERP modules (POS, Inventory, CRM, Karigar, Accounting, Vault, etc.)
│   │   └── types/             # TypeScript ERP types
│   ├── public/                # PWA icons and Bansi Jewellers logo
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── backend/                   # Node.js 20+ + Express + JavaScript ESM MVC + mysql2/promise (dev :5000)
│   ├── config/                # MySQL 8.4 connection pool, idempotent migration runner
│   ├── controllers/           # 12 domain controllers (188 routes incl. /api/health)
│   ├── middleware/            # JWT + HttpOnly cookie auth, MySQL-backed login rate limit, RBAC, uploads
│   ├── models/                # Parameterized mysql2/promise models
│   ├── routes/                # REST API router
│   ├── scripts/               # migrate.js, seed.js, purge_demo_business_data.js
│   ├── services/              # Accounting, GST, rate & audit services
│   ├── tests/                 # Automated test suite
│   ├── app.js                 # Express app (serves frontend/dist in single-server mode)
│   ├── server.js              # HTTP server entry point
│   └── package.json
├── database/
│   ├── schema.sql             # 175 InnoDB tables (utf8mb4)
│   ├── migrations/            # Ordered idempotent SQL migrations (001–020)
│   ├── seed.sql               # Clean master reference data only (zero demo business records)
│   └── PURGE_DEMO_DATA_MYSQL.sql
├── deploy/hostinger-vps/      # Nginx, PM2, MySQL backup, live verification & VPS guide
├── start-jewelflow.bat        # Windows desktop launcher
└── package.json               # Root orchestration scripts
```

## Security Highlights
- **MySQL 8.4 LTS only** via parameterized `mysql2/promise` queries — zero SQLite anywhere.
- **Dual-compatible auth**: `HttpOnly; SameSite=Lax` cookie (`jf_auth_token`, `Secure` over HTTPS/proxy) plus `Authorization: Bearer` header support.
- **Persistent login rate limiting**: Shared MySQL `login_attempts` table (`migration 020`), resilient across restarts and multi-instance deployments.
- **RBAC + session revocation**: Server-side role/permission checks with active session verification in `login_sessions` / `customer_sessions`.
- **Zero demo business data**: Only master reference data and configured authentication accounts exist; Customer Vault and Accounting show clean empty states when no records exist.

## Windows Local Setup (Existing `newjewel` Database)

> **Important:** Do NOT drop or reset your existing MySQL `newjewel` database. Running `npm run migrate` preserves all 4 existing authentication accounts, password hashes, roles, permissions, and master settings.

```bat
:: 1. Ensure MySQL 8.4 is running on 127.0.0.1:3306
:: 2. Configure backend\.env from backend\.env.example
copy backend\.env.example backend\.env

:: 3. Install dependencies
cd backend && npm install
cd ..\frontend && npm install

:: 4. Run non-destructive migrations on newjewel
cd ..\backend
npm run migrate

:: 5. Start backend (:5000) and frontend (:5173) — OR double-click start-jewelflow.bat
npm run dev
:: In a second terminal:
cd ..\frontend && npm run dev
```

Open `http://localhost:5173` in Chrome. Backend health check: `http://localhost:5000/api/health`.

## Production Build & Single-Server Mode

```bash
npm run build
PORT=5000 NODE_ENV=production node backend/server.js
```

When `SERVE_FRONTEND` is not `'false'` and `frontend/dist/index.html` exists, Express serves the compiled SPA directly. Behind Nginx on Ubuntu 24.04, set `SERVE_FRONTEND=false` and follow `deploy/hostinger-vps/HOSTINGER_VPS_DEPLOYMENT_GUIDE.md`.

## Backup & Restore

```bash
# Backup
mysqldump -u root -p --single-transaction --routines --triggers newjewel > backup_newjewel.sql

# Restore
mysql -u root -p newjewel < backup_newjewel.sql
```
