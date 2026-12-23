# JewelFlow ERP — Complete Technology Stack Audit Report

**Audit Type:** Read-Only Technical Audit (zero project files, databases, dependencies, or configurations were modified)
**Client / Brand Reference:** Bansi Jewellers, Jamnagar (JewelFlow ERP)
**Workspace Audited:** `/app/applet`
**Environment Observed:** Node.js `v22.24.0`, npm `10.9.9`, SQLite `3.40.1`
**Audit Date:** 2026-12-23

---

## Executive Summary

JewelFlow ERP currently contains **three distinct JavaScript/TypeScript application stacks inside one repository**:

1. **Root Full-Stack Preview App (`/`, port `3000`) — ACTIVE IN THIS ENVIRONMENT**
   - **Frontend:** React `19.3.1` (TypeScript `7.0.2`), Vite `8.3.8`, Tailwind CSS `4.3.5`, `vite-plugin-pwa` `2.0.0`
   - **Backend:** Express `4.22.3` run via `tsx` `4.23.15` (`server.ts`, `server/`)
   - **Active Database:** **SQLite `3.40.1`** via `better-sqlite3` `13.2.0` (`./jewelflow.db`, **169 tables**, **326 master/config/auth rows**)
2. **Standalone MySQL MVC Backend (`backend/`, port `5000`) — PREPARED FOR WINDOWS / HOSTINGER VPS (NOT ACTIVE HERE)**
   - **Runtime:** Node.js `>=20.0.0`, JavaScript ESM (NOT TypeScript), Express `4.22.3` (lockfile)
   - **Database Driver:** `mysql2/promise` (`^3.14.1`, lockfile `3.24.6`) targeting MySQL 8.4 LTS (`newjewel` / `jewelflow_prod`, **174 tables** in `database/schema.sql`)
   - **Status in Container:** `backend/node_modules/` is **not installed** here and no MySQL server is running.
3. **Standalone React Frontend (`frontend/`, port `5173`) — MIRRORED + LEGACY HYBRID COPY**
   - **Runtime:** React `19.3.1` (lockfile), Vite `6.4.6` (lockfile), `react-router-dom` `7.18.6`, `axios` `1.21.1`, Tailwind CSS v4 (`@tailwindcss/vite` `4.3.5`), `vite-plugin-pwa` `0.21.2`
   - **Status in Container:** `frontend/node_modules/` is **not installed** here; contains mixed `.jsx`/`.js` router/service wrappers alongside mirrored `.tsx`/`.ts` modules from `src/`.

> **Critical Clarification:** The **active** database running the JewelFlow ERP preview server (`server.ts` / `start-jewelflow.bat`) is **SQLite (`better-sqlite3` + `./jewelflow.db`)**, **NOT MySQL**. MySQL 8.4 (`mysql2/promise`) is implemented inside the separate `backend/` MVC application for external Windows/Hostinger VPS deployment and has not been verified live inside this Linux container.

---

## 1. Complete Frontend Technology Stack

### 1.1 Root Active Frontend (`src/`, served by Vite `8.3.8` via `server.ts`)

| Category | Technology / Package | Spec / Installed Version | Where Used | Status |
|---|---|---|---|---|
| **Languages** | TypeScript (`.ts`, `.tsx`), HTML5, CSS3 | TypeScript `7.0.2` (`target: ES2022`, `jsx: react-jsx`) | `src/` (`24` `.tsx`, `10` `.ts`, `1` `.css`) | **Actively Used** |
| **UI Framework** | `react` / `react-dom` | Spec `^19.0.1` / Installed `19.3.1` | All UI components & `src/main.tsx` | **Actively Used** |
| **Build Tool / Dev Server** | `vite` | Spec `^8.3.0` / Installed `8.3.8` | `vite.config.ts`, `server.ts` middleware mode | **Actively Used** |
| **React Vite Plugin** | `@vitejs/plugin-react` | Spec `^6.1.1` / Installed `6.3.0` | `vite.config.ts` | **Actively Used** |
| **CSS Framework** | `tailwindcss` + `@tailwindcss/vite` | Spec `^4.3.3` / Installed `4.3.5` | `src/index.css` (`@import "tailwindcss";`, `@custom-variant dark`) | **Actively Used** |
| **CSS Vendor Prefixing** | `autoprefixer` | Spec `^10.4.21` / Installed `10.6.2` | Declared in `devDependencies` (not required by Tailwind v4 Vite plugin) | **Unused directly** |
| **Typography (Web Fonts)** | Google Fonts: *Cormorant Garamond*, *Plus Jakarta Sans*, *JetBrains Mono* | CDN `<link>` | `index.html`, `src/index.css` | **Actively Used** |
| **Icons** | `lucide-react` | Spec `^0.546.0` / Installed `0.546.0` | `21` files across `src/` | **Actively Used** |
| **Animation** | `motion` | Spec `^12.23.24` / Installed `12.43.0` | Zero imports found in `src/`, `server/`, or `tests/` | **Unused** |
| **UI Component Library** | None (custom Tailwind CSS components) | — | `src/components/`, `src/modules/` | **Custom Built** |
| **Routing** | Custom React state + URL query parsing (`?verify=...`) | Built-in (`useState`, `useEffect`) | `src/App.tsx` (no `react-router-dom` in root) | **Actively Used** |
| **State Management** | React Context API (`AuthContext`, `ThemeContext`) + local hooks | Built-in React `19.3.1` | `src/context/AuthContext.tsx`, `src/context/ThemeContext.tsx` | **Actively Used** |
| **Forms & Validation** | Controlled React forms + HTML5 attributes + custom validators | Built-in (no Formik, React Hook Form, Zod, Yup) | `src/modules/*.tsx`, `src/components/LoginView.tsx` | **Custom Built** |
| **Data Fetching / HTTP** | Native Fetch API wrapper (`apiFetch`) | Browser built-in `fetch` | `src/lib/api.ts` | **Actively Used** |
| **Charts / Visualization** | `recharts` (`ResponsiveContainer`, `AreaChart`, `BarChart`, `PieChart`, etc.) | Spec `^3.11.0` / Installed `3.11.0` | `src/modules/DashboardView.tsx` | **Actively Used** |
| **Tables / Data Grids** | Custom HTML `<table>` + Tailwind styling (no TanStack Table / AG Grid) | Built-in | `src/modules/*.tsx` | **Custom Built** |
| **Date & Time** | Native `Date` + `Intl.DateTimeFormat` (`en-IN` / IST helpers) | Browser built-in (no Day.js / Moment / date-fns) | `src/lib/api.ts`, module views | **Custom Built** |
| **Offline Storage** | Native IndexedDB (`jewelflow_offline_db`, store `invoice_queue`, v2) | Browser built-in API | `src/lib/offlineQueue.ts` | **Actively Used** |
| **PWA / Service Worker** | `vite-plugin-pwa` (Workbox `autoUpdate`, manifest, Google Fonts `CacheFirst`) | Spec `^2.0.0` / Installed `2.0.0` | `vite.config.ts`, `src/components/PWAComponents.tsx`, `dev-dist/` | **Actively Used** |
| **Theme Persistence** | `localStorage` (`jewelflow_theme`) + `jewelflow_token` auth storage | Browser built-in API | `index.html`, `src/context/ThemeContext.tsx`, `src/lib/api.ts` | **Actively Used** |
| **Print Styling** | Native CSS `@media print` (A4 landscape/portrait, 80mm/58mm thermal, exact-mm labels) | CSS3 | `src/index.css`, `src/components/Printable*.tsx` | **Actively Used** |

### 1.2 Standalone Frontend Differences (`frontend/src/`, port `5173`)

| Category | Technology / Package | Spec / Lock Version | Where Used | Status |
|---|---|---|---|---|
| **Languages** | Mixed JavaScript (`.js`/`.jsx`: `26` files) + TypeScript (`.ts`/`.tsx`: `31` files) | No `typescript` package in `frontend/package.json` | `frontend/src/` (`63` files total) | **Mixed / Partial** |
| **Routing** | `react-router-dom` | Spec `^7.5.0` / Lock `7.18.6` | `frontend/src/App.jsx`, `frontend/src/routes/AppRoutes.jsx`, `PublicCertificatePage.jsx` | **Actively Used (in `frontend/`)** |
| **HTTP Client** | `axios` (`apiClient` with request/response interceptors) | Spec `^1.8.4` / Lock `1.21.1` | `frontend/src/services/apiClient.js` + `11` service wrappers + `frontend/src/lib/api.ts` | **Actively Used (in `frontend/`)** |
| **Material UI / Emotion** | `@mui/material` | Spec `^7.0.2` / Lock `7.3.11` | Only `frontend/src/theme/muiTheme.js` — **not imported by `App.jsx`!** | **Dead / Unused in UI** |
| **MUI Icons & Emotion** | `@mui/icons-material`, `@emotion/react`, `@emotion/styled` | Lock `7.3.11`, `11.14.0`, `11.14.1` | Zero imports anywhere in `frontend/src/` | **Unused** |
| **Vite & React Plugin** | `vite` / `@vitejs/plugin-react` | Lock `6.4.6` / `4.7.0` (older major than root Vite 8!) | `frontend/vite.config.js` | **Active (when installed)** |
| **PWA Plugin** | `vite-plugin-pwa` (adds `/api/(ornaments\|rates\|masters\|dashboard)` `NetworkFirst`) | Lock `0.21.2` (older than root v2!) | `frontend/vite.config.js`, `frontend/src/main.jsx` | **Active (when installed)** |
| **Charts** | `recharts` | Spec `^2.15.3` / Lock `2.15.4` (older major than root v3!) | `frontend/src/modules/DashboardView.tsx` | **Active (when installed)** |
| **PDF Capture** | `html2canvas-pro` / `jspdf` | Lock `1.6.7` / `3.0.4` (older majors than root!) | `frontend/src/lib/invoiceDomPdf.ts` | **Active (when installed)** |

---

## 2. Complete Backend Technology Stack

JewelFlow ERP contains **two parallel backends** implementing the same 12 ERP API domains:

| Aspect | Active Preview Backend (`server.ts` + `server/`) | Production/VPS Backend (`backend/`) |
|---|---|---|
| **Language** | TypeScript (`21` files in `server/` + `server.ts`, `19,829` lines) executed via `tsx` `4.23.15` | JavaScript ESM (`"type": "module"`, `57` `.js` files, `21,920` lines) |
| **Node.js Requirement** | Observed `v22.24.0` (`start-jewelflow.bat` checks `>=20`) | `"engines": { "node": ">=20.0.0" }` |
| **Framework** | `express` `^4.21.2` (installed `4.22.3`) | `express` `^4.21.2` (lockfile `4.22.3`) |
| **Architecture** | Modular Express Routers + Service helpers (`routes/`, `services/`, `middleware/`, `db/`) | **MVC** (`routes/` → `controllers/` → `models/`, plus `services/`, `middleware/`, `config/`, `utils/`, `scripts/`) |
| **Default Port** | `3000` (configurable via `APP_PORT` or `--port`) | `5000` (configurable via `PORT`, bound to `HOST` = `0.0.0.0` dev / `127.0.0.1` VPS) |
| **Database Driver** | `better-sqlite3` `13.2.0` (synchronous SQLite) | `mysql2/promise` `^3.14.1` / lock `3.24.6` (async pooled MySQL) |
| **Frontend Serving** | Embeds Vite middleware in dev; serves `dist/` static SPA in production | API-only server; Nginx serves `dist/` in production |
| **REST Route Handlers** | **192** router handlers + `/api/health` (**193** total) | **174** router handlers + `/api/health` (**175** total) |
| **Validation** | Manual inline checks inside route handlers | `backend/middleware/validate.js` (`requirePositiveInt`, `requirePositiveNumber`, `requireNonEmptyString`, `clampPagination`) |
| **Error Handling** | `attachErrorHandler()` in `server/app.ts` (`MulterError`, `UploadValidationError`, CORS, `500`) | `backend/middleware/errorHandler.js` + `asyncHandler.js` |
| **Logging** | Built-in `console.log` / `console.warn` / `console.error` (no Winston / Pino / Morgan) | Built-in `console.*` (PM2 logs to `/var/log/jewelflow/api-*.log`) |
| **Background Jobs / Cron** | **None** (`setInterval`, `node-cron`, BullMQ, Agenda not used) | **None** (DB backups run via external shell script `backup_mysql.sh` + cron) |
| **WebSockets / Realtime** | **None** (no Socket.io or `ws`; HMR disabled in AI Studio) | **None** |
| **File Uploads** | `multer` `2.5.0` disk storage into `./uploads/` (JPEG/PNG/WebP images ≤ 5 MB, docs + PDF ≤ 8 MB) | `multer` `^2.0.2` (lock `2.5.0`) disk storage into `backend/uploads/` (identical MIME/ext allowlists) |
| **Built-in Backup APIs** | `GET /api/masters/backup`, `/backup-sql`, `/project-zip` | Not matched 1:1 in `mastersRoutes.js` (`22` vs `31` routes) |

### REST API Route Groups (identical 12 mounts in both stacks)
`/api/auth`, `/api/dashboard`, `/api/masters`, `/api/ornaments`, `/api/inventory`, `/api/sales`, `/api/operations`, `/api/crm`, `/api/accounting`, `/api/portal`, `/api/savings`, `/api/exports`, plus `/api/health`.

---

## 3. Complete Database Technology Stack

### 3.1 Clear Distinction: Active vs Prepared vs Legacy Databases

| Classification | Engine / Driver | Location / Config | Verified State |
|---|---|---|---|
| **Active Runtime Database** | **SQLite `3.40.1`** via `better-sqlite3` `13.2.0` | `./jewelflow.db` (`DB_PATH` in `server/db/connection.ts`) | **ACTIVE** in AI Studio Preview (`:3000`) and `start-jewelflow.bat`. `1.43 MB`, `169` tables, `130` tables with FKs, `272` FK edges, `37` explicit indexes, `0` views, `0` triggers, `24` rows in `schema_migrations`, `326` master/config/auth rows (all business tables empty, `4` users preserved). |
| **Production / External Database Configuration** | **MySQL 8.4 LTS** via `mysql2/promise` (`^3.14.1` / lock `3.24.6`) | `backend/config/database.js` (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_CONNECTION_LIMIT=15`, `timezone: +05:30`, `charset: utf8mb4`) | **NOT ACTIVE in this container** (no MySQL daemon; `backend/node_modules` not installed). Configured for Windows (`newjewel`) and Hostinger VPS (`jewelflow_prod`). |
| **Installed-but-Unused DB Packages** | None inside root (`better-sqlite3` is actively used). In `backend/`, `better-sqlite3` is **imported** by `backend/scripts/migrate_sqlite_to_mysql.js` but **missing** from `backend/package.json`. | `backend/scripts/migrate_sqlite_to_mysql.js` | **Packaging gap** for standalone VPS migration. |
| **ORM / Query Builder** | **None** (no Prisma, Drizzle, Sequelize, TypeORM, Knex) | Parameterized raw SQL (`db.prepare(...).get/all/run` in SQLite; `executor.execute(sql, params)` in MySQL) | **Actively Used** |
| **SQL Dumps / Reference Files** | `database/exported.sql`, `database/newjewel_xampp_full.sql`, `database/PURGE_DEMO_DATA_MYSQL.sql` | `database/` (`23` `.sql` files total, `12,789` lines) | Reference / XAMPP export / purge scripts |

### 3.2 SQLite Runtime Settings (`server/db/connection.ts`)
- `PRAGMA journal_mode = TRUNCATE` (configured at runtime; file header reads `delete` before runtime open)
- `PRAGMA foreign_keys = ON` (default PRAGMA on a fresh read-only connection is `0`, enabled explicitly on every app connection)
- Automatic corruption sidecar recovery (`-wal`, `-shm`, `-journal`) and `wal_checkpoint(TRUNCATE)` on graceful shutdown.

### 3.3 Schema, Migrations, Seeds & Transactions
- **Schema files:** `server/db/schema.ts` (`160` `CREATE TABLE` statements + later migrations = `169` tables in `jewelflow.db`) and `database/schema.sql` (`174` `CREATE TABLE`, `174` `ENGINE=InnoDB`, `256` `FOREIGN KEY` constraints).
- **Versioned SQL migrations (`database/migrations/`):** **18 `.sql` files** numbered `001`–`019` (**note: migration `013` is missing from sequence**): `001_initial_136_tables.sql` through `012_part2b_updates.sql`, `014_chandi_bazar_and_ankitbhai_soni.sql` through `019_multitenant_saas_foundation.sql`.
- **SQLite migration runner:** `server/db/migrate.ts` (invoked on startup and via `npm run migrate`).
- **MySQL migration runner:** `backend/scripts/migrate.js` + `ensureDatabaseAndSchema()` inside `backend/config/database.js` (auto-runs on startup unless `DB_AUTO_INIT=false`; aborts process immediately on schema errors to prevent retry loops).
- **Seeding:** `server/db/seed.ts` (invoked with `{ includeDemoData: false }` in `server.ts`), `backend/scripts/seed.js`, `database/seed.sql` (auto-seed disabled in VPS template via `DB_AUTO_SEED=false`).
- **Transactions:** `better-sqlite3` synchronous transactions in `server/` and `withTransaction(callback)` using dedicated pooled connection (`beginTransaction` / `commit` / `rollback` / `release`) in `backend/config/database.js`.
- **Backup & Restore:**
  - SQLite: Built-in API exports (`GET /api/masters/backup`, `/backup-sql`) + original file backup preserved.
  - MySQL: `deploy/hostinger-vps/backup_mysql.sh` (compressed `mysqldump` script, `61` lines) + `backend/scripts/purge_demo_business_data.js` + `database/PURGE_DEMO_DATA_MYSQL.sql`.

---

## 4. Authentication & Security Stack

| Control | Implementation | Details (no secrets exposed) | Status |
|---|---|---|---|
| **Password Hashing** | `bcryptjs` `3.0.3` | `bcrypt.hashSync(password, 10)` and `bcrypt.compareSync(...)` (10 salt rounds) across `auth`, `crm`, `masters`, `seed` | **Actively Used** |
| **Session / Token Auth** | `jsonwebtoken` `9.0.3` | Bearer JWT tokens signed with `JWT_SECRET` (random 32-byte in-memory fallback in `server/middleware/auth.ts` if unset). Default TTL `12h` (`JWT_EXPIRES_IN`), `30d` for `rememberMe`. Server-side session revocation tracked via `jti` in `login_sessions` / `customer_sessions`. | **Actively Used** |
| **Token Storage (Client)** | `localStorage` (`jewelflow_token`) | Read/written by `src/lib/api.ts` and `frontend/src/services/apiClient.js` | **Actively Used** (note security recommendation below) |
| **Role-Based Access Control (RBAC)** | Custom middleware (`requireAuth`, `requireStaff`, `requirePermission`) | Roles stored in `roles` (`4` roles), `permissions` (`7`), `role_permissions` (`21`). `OWNER` bypasses granular checks. Separate `staff` and `customer` `accountType` guards. | **Actively Used** |
| **Auth Endpoints** | Express routers | Staff login, customer login, setup-status, setup-owner (`backend/` only), demo-login (**disabled** — returns error requiring password), register, forgot-password, reset-password, change-password, customer OTP send/verify, logout, `/me` | **Actively Used** |
| **HTTP Security Headers** | `helmet` (`8.3.0` root / `^8.1.0` backend) | Enabled with `contentSecurityPolicy: false`, `crossOriginEmbedderPolicy: false`. Uploads directory adds `X-Content-Type-Options: nosniff` + `Content-Security-Policy: default-src 'none'; sandbox`. Nginx config adds `X-Frame-Options`, `HSTS`, `X-Content-Type-Options`, `Referrer-Policy`. | **Actively Used** |
| **CORS** | `cors` `2.8.6` | Allowlist function checking `APP_URL`, `FRONTEND_URL`, `VITE_API_BASE_URL`, `CORS_ORIGINS`, `localhost`/`127.0.0.1`, `*.run.app`, and `*.aistudio.google.com` with `credentials: true` | **Actively Used** |
| **Rate Limiting** | Custom in-memory `Map` (`checkLoginRateLimit` / `clearLoginRateLimit`) | Max `25` login attempts per `15`-minute window per key (no `express-rate-limit` package; resets on restart and applies only to login, not all API routes) | **Partially Used** |
| **CSRF Protection** | **None** (`csurf` / Origin-check middleware not present) | Acceptable for pure Bearer-header APIs without auth cookies, though tokens are stored in `localStorage` | **Not Implemented** |
| **SQL Injection Defense** | Parameterized prepared statements everywhere | Zero raw string SQL concatenation detected in static scan; `sanitizeDbIdentifier` strips backticks on DB name; `sanitizeSqlParams` converts `undefined`/`NaN`/`Infinity` to `null` | **Actively Used** |
| **XSS / Unsafe DOM Sinks** | React JSX escaping | Zero `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval`, or `new Function` hits in `src/`, `frontend/src/`, `server/`, `backend/` | **Verified Clean** |
| **File Upload Validation** | `multer` `fileFilter` + size caps + random filenames | Blocks SVG/HTML/scripts; allows only JPEG/PNG/WebP (`5 MB` images) and +PDF (`8 MB` docs). | **Actively Used** |
| **Secret Management** | `dotenv` `17.4.2` + `.env` / `.env.example` | `backend/.env` exists locally (contents NOT read/exposed); excluded from clean ZIP packaging. `server.ts` loads root `.env` via `import 'dotenv/config'`. | **Actively Used** |

---

## 5. UI & Design Libraries

- **Primary Styling System:** Tailwind CSS v4 (`@tailwindcss/vite` `4.3.5`) with custom CSS design tokens in `src/index.css` (`--jf-canvas`, `--jf-surface`, `--jf-sidebar`, `--jf-gold`, light/dark mode via `.dark` class).
- **Icons:** `lucide-react` (`0.546.0` root / `^0.511.0` frontend).
- **Charts:** `recharts` (`3.11.0` root / `^2.15.3` frontend) — exclusively in `DashboardView.tsx`.
- **Fonts:** Google Fonts (*Cormorant Garamond* serif display, *Plus Jakarta Sans* sans body, *JetBrains Mono* monospace tabular codes).
- **Unused / Dead UI Libraries:** `motion` (`12.43.0`) in root; `@mui/material`, `@mui/icons-material`, `@emotion/react`, `@emotion/styled` in `frontend/` (`muiTheme.js` is never imported by `App.jsx`).
- **Image Handling:** Static bundled JPEGs in `src/assets/images/` (`5` files), uploaded images served from `/uploads/` via Multer disk storage, native browser `<img>` and `<video>` preview (no Sharp, Cropper.js, or Cloudinary/S3 SDK).

---

## 6. PDF, Excel, CSV, QR & Barcode Technologies

| Capability | Technology Used | File(s) | External Package? |
|---|---|---|---|
| **Server & Client Vector PDFs** (invoices, receipts, statements, certificates, reports, labels) | Custom pure TypeScript/JS `%PDF-1.4` binary generator (Type 1 Helvetica / Helvetica-Bold, Flate-compressed BJ logo asset, multi-page pagination, Page X of Y) | `src/lib/pdfGenerator.ts` (`2,555` lines), `backend/utils/pdfGenerator.js` (`909` lines), `src/lib/bjLogoPdfAsset.ts` | **No (zero-dependency custom)** |
| **DOM-to-PDF Invoice Capture** (A4 landscape/portrait & 80mm/58mm thermal) | `html2canvas-pro` (`2.6.6` root / lock `1.6.7` frontend) + `jspdf` (`4.2.1` root / lock `3.0.4` frontend) | `src/lib/invoiceDomPdf.ts` (`241` lines), `frontend/src/lib/invoiceDomPdf.ts` | **Yes** |
| **Browser Print** | Native `window.print()` + `@media print` CSS rules | `src/index.css`, `src/components/Printable*.tsx` | **No (native CSS/browser)** |
| **Excel (`.xlsx`) & CSV Export** | Custom pure TypeScript OpenXML SpreadsheetML ZIP generator (CRC-32 checksums, styled headers, numeric cells, auto-fit widths, totals rows) + UTF-8 BOM CSV | `src/lib/excelGenerator.ts` (`404` lines), `frontend/src/lib/excelGenerator.ts` | **No (no SheetJS / `xlsx` / ExcelJS)** |
| **QR Code Generation** | `qrcode` (`1.5.4`) + custom pure TS QR matrix builder inside `barcodeGenerator.ts` | `server/routes/{ornaments,portal,sales}.ts`, `backend/controllers/{ornaments,portal}Controller.js`, `backend/models/salesModel.js`, `src/lib/barcodeGenerator.ts` | **Hybrid (`qrcode` + custom)** |
| **Barcode Generation (Code-128)** | Custom pure TypeScript Code-128 encoder & loop-tag geometry layout | `src/lib/barcodeGenerator.ts` (`759` lines) | **No (no JsBarcode)** |
| **QR / Barcode Camera Scanning** | Native browser `BarcodeDetector` API with `@zxing/browser` (`0.2.1`, `BrowserMultiFormatReader`) fallback | `src/components/BarcodeScannerModal.tsx` (`327` lines), `frontend/src/components/BarcodeScannerModal.tsx` | **Hybrid (native + ZXing)** |
| **Indian Currency Words** | Custom pure TypeScript converter (`Crore`, `Lakh`, `Thousand`, `Rupees`, `Paise`) | `src/lib/indianNumberWords.ts` | **No** |

---

## 7. API & External Integrations

| Integration | Package / Mechanism | Actual Usage Status |
|---|---|---|
| **Google Gemini AI** (Accounting Analyst) | `@google/genai` (`2.32.0` root / lock `1.52.0` backend) | **Actively Wired** in `server/routes/accounting.ts` & `backend/controllers/accountingController.js`. Calls models `gemini-4-hydrogen` and `gemini-3.5-flash-lite` using server-side `GEMINI_API_KEY`. Gracefully inactive if key is empty. |
| **WhatsApp API** | Env flag check only (`WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`) | **Config stub only** (no SDK or outbound HTTP call found) |
| **Email / SMTP** | Env flag check only (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`) | **Config stub only** (no `nodemailer` installed or outbound SMTP logic found) |
| **SMS / Twilio** | Env flag check only (`SMS_API_KEY`, `SMS_SENDER_ID`, `TWILIO_ACCOUNT_SID`) | **Config stub only** (no `twilio` SDK or outbound HTTP call found) |
| **Razorpay Payments** | Env var placeholder only (`RAZORPAY_KEY_ID` in `backend/.env.example` & VPS template) | **Placeholder only** (no SDK or checkout integration found) |
| **Live Gold/Silver Metal Price API** | `METALPRICE_API_KEY` mentioned in `backend/.env` & `backend/tests/erp.test.js` | **No active outbound `fetch()` call found** in `server/routes/` or `backend/controllers/`; rate endpoints referenced in legacy tests are not mounted in `server/routes/` or `backend/routes/`. |
| **Google Fonts CDN** | `<link>` + Workbox `CacheFirst` runtime cache | **Actively Used** (`fonts.googleapis.com`, `fonts.gstatic.com`) |

---

## 8. Development, Build & Testing Tools

- **Package Manager:** `npm` `10.9.9` (Node.js `v22.24.0`). **Dual lockfile warning:** root contains **both** `package-lock.json` AND `bun.lock` (`lockfileVersion: 2`). `backend/` and `frontend/` each have their own `package-lock.json`.
- **Build & Execution:**
  - Root scripts: `dev` (`tsx server.ts`), `start` (`tsx server.ts`), `build` (`vite build`), `preview` (`vite preview`), `lint` (`tsc --noEmit`), `migrate` (`tsx server/db/migrate.ts`), `test` (`tsx --test tests/*.test.ts`), `clean` (`rm -rf dist server.js`).
  - `backend/` scripts: `dev` (`node --watch server.js`), `start` (`node server.js`), `migrate` (`node scripts/migrate.js`), `seed` (`node scripts/seed.js`), `test` (`node --test tests/*.test.js`).
  - `frontend/` scripts: `dev` (`vite --port 5173`), `build` (`vite build`), `preview` (`vite preview --port 5173`).
- **Transpilers / Bundlers:** `vite` `8.3.8`, `esbuild` `0.28.2`, `tsx` `4.23.15`, `typescript` `7.0.2`.
- **Linters / Formatters:** **No ESLint, Prettier, or Biome config** found (`npm run lint` only runs `tsc --noEmit`).
- **Automated Testing:** Built-in **Node.js Test Runner (`node:test` + `node:assert/strict`)** — **NO Jest, Vitest, Mocha, Playwright, or Cypress**.
  - Root `tests/`: **`12` `.test.ts` files** (`6,940` lines): `crm-vault-e2e`, `erp-audit`, `exports-print`, `part1_secure_login_and_clean_data`, `part1_updates`, `part2a`, `part2_barcode_label_dropdowns`, `part2b`, `part2_invoice_print`, `part2_two_section_label_and_live_rates`, `part3_ornament_delete_and_archive`, `part4_qr_code_loop_tag`.
  - Backend `backend/tests/`: **`4` `.test.js` files**: `audit_fixes`, `database`, `erp`, `exports`.
  - Browser E2E tests: **None** (no Playwright/Cypress).
- **CI / Containers:** No `Dockerfile`, `docker-compose.yml`, or `.github/workflows/` found.

---

## 9. Hosting & Deployment Stack

- **AI Studio Preview / Single-Server SQLite Deployment:**
  - Single Node.js `>=20` process on port `3000` (`server.ts` serves both Express `/api/*` and Vite/static `dist/`).
  - Windows desktop launcher: `start-jewelflow.bat` (checks Node `>=20`, copies `.env.example` → `.env`, runs `npm install --legacy-peer-deps`, runs `npm run migrate`, launches Chrome + `npm run dev` on `http://localhost:3000`).
- **Hostinger VPS (Ubuntu) Production Stack (`deploy/hostinger-vps/`):**
  - **Reverse Proxy / TLS:** Nginx (`nginx-jewelflow.conf.example`) serving `/var/www/jewelflow/dist`, HTTPS via Let's Encrypt Certbot (`TLSv1.2`/`TLSv1.3`), proxying `/api/` and `/uploads/` to `http://127.0.0.1:5000`, `client_max_body_size 15M`, blocking `.env`/`.db`/`.sql`/`.sh`/`.mjs`/`.cjs`.
  - **Process Manager:** PM2 (`ecosystem.config.cjs`, `instances: 1`, `exec_mode: 'fork'`, `max_memory_restart: '512M'`, logs in `/var/log/jewelflow/`).
  - **Database:** MySQL 8.4 LTS on `127.0.0.1:3306` (`DB_NAME=jewelflow_prod`, `DB_USER=jewelflow_app`).
  - **Operational Scripts:** `backup_mysql.sh`, `verify_mysql_live.mjs`, `HOSTINGER_VPS_DEPLOYMENT_GUIDE.md`.
- **Required Ports:** `3000` (all-in-one dev/preview), `5000` (`backend/` API behind Nginx), `5173` (`frontend/` dev server), `3306` (MySQL local only), `80`/`443` (Nginx HTTP→HTTPS).
- **Environment Variable Names Found (values never read/exposed):**
  `ALLOW_DEMO_LOGIN`, `APP_PORT`, `APP_URL`, `CORS_ORIGINS`, `DB_AUTO_INIT`, `DB_CONNECTION_LIMIT`, `DB_HOST`, `DB_NAME`, `DB_PASSWORD`, `DB_PATH`, `DB_PORT`, `DB_USER`, `DISABLE_HMR`, `FRONTEND_URL`, `GEMINI_API_KEY`, `HOST`, `JWT_EXPIRES_IN`, `JWT_SECRET`, `METALPRICE_API_KEY`, `NODE_ENV`, `PORT`, `RAZORPAY_KEY_ID`, `SMS_API_KEY`, `SMTP_HOST`, `SMTP_USER`, `SQLITE_SOURCE_PATH`, `TWILIO_ACCOUNT_SID`, `VITE_API_BASE_URL`, `WHATSAPP_API_TOKEN`.
- **Production Commands:**
  - Build frontend: `npm run build` (outputs `dist/`)
  - Initialize MySQL schema: `cd backend && npm run migrate` (optional master seed: `npm run seed`)
  - Start VPS API: `pm2 start deploy/hostinger-vps/ecosystem.config.cjs`
  - Start all-in-one preview: `npm start` (`tsx server.ts`)

---

## 10. Complete Package Dependency Inventory

### 10.1 Root `package.json` (`29` dependencies + `10` devDependencies)

| Package Name | Declared Spec | Lock / Installed | Section | Scope | Actually Used? |
|---|---|---|---|---|---|
| `@google/genai` | `^2.4.0` | `2.32.0` | dependencies | Backend | **Yes** (`server/routes/accounting.ts`) |
| `@tailwindcss/vite` | `^4.3.3` | `4.3.5` | dependencies* | Build/Frontend | **Yes** (`vite.config.ts`) — *should be devDep* |
| `@types/bcryptjs` | `^2.4.6` | `2.4.6` | dependencies* | Types | Type-only — *misplaced in dependencies* |
| `@types/better-sqlite3` | `^9.6.0` | `9.6.0` | dependencies* | Types | Type-only — *misplaced in dependencies* |
| `@types/cors` | `^2.8.19` | `2.8.19` | dependencies* | Types | Type-only — *misplaced in dependencies* |
| `@types/jsonwebtoken` | `^9.0.10` | `9.0.10` | dependencies* | Types | Type-only — *misplaced in dependencies* |
| `@types/multer` | `^2.3.0` | `2.3.0` | dependencies* | Types | Type-only — *misplaced in dependencies* |
| `@types/qrcode` | `^1.5.6` | `1.5.6` | dependencies* | Types | Type-only — *misplaced in dependencies* |
| `@vitejs/plugin-react` | `^6.1.1` | `6.3.0` | dependencies* | Build | **Yes** (`vite.config.ts`) — *should be devDep* |
| `@zxing/browser` | `^0.2.1` | `0.2.1` (**missing from lock!**) | dependencies | Frontend | **Yes** (`BarcodeScannerModal.tsx`) |
| `@zxing/library` | `^0.23.0` | `0.23.0` (**missing from lock!**) | dependencies | Tests / Peer | **Yes** (`tests/part4_qr_code_loop_tag.test.ts` & peer of `@zxing/browser`) |
| `bcryptjs` | `^3.0.3` | `3.0.3` | dependencies | Backend | **Yes** (`5` files) |
| `better-sqlite3` | `^13.2.0` | `13.2.0` | dependencies | Backend | **Yes** (`server/db/connection.ts`, tests) |
| `cors` | `^2.8.6` | `2.8.6` | dependencies | Backend | **Yes** (`server/app.ts`) |
| `dotenv` | `^17.2.3` | `17.4.2` | dependencies | Backend | **Yes** (`server.ts`) |
| `express` | `^4.21.2` | `4.22.3` | dependencies | Backend | **Yes** (`15` files) |
| `helmet` | `^8.3.0` | `8.3.0` | dependencies | Backend | **Yes** (`server/app.ts`) |
| `html2canvas-pro` | `^2.6.6` | `2.6.6` (**missing from lock!**) | dependencies | Frontend | **Yes** (`src/lib/invoiceDomPdf.ts`) |
| `jsonwebtoken` | `^9.0.3` | `9.0.3` | dependencies | Backend | **Yes** (`server/middleware/auth.ts`) |
| `jspdf` | `^4.2.1` | `4.2.1` (**missing from lock!**) | dependencies | Frontend | **Yes** (`src/lib/invoiceDomPdf.ts`) |
| `lucide-react` | `^0.546.0` | `0.546.0` | dependencies | Frontend | **Yes** (`21` files) |
| `motion` | `^12.23.24` | `12.43.0` | dependencies | Frontend | **Unused** (0 imports) |
| `multer` | `^2.5.0` | `2.5.0` | dependencies | Backend | **Yes** (`server/app.ts`, `upload.ts`) |
| `qrcode` | `^1.5.4` | `1.5.4` (**missing from lock!**) | dependencies | Both | **Yes** (`4` files) |
| `react` | `^19.0.1` | `19.3.1` | dependencies | Frontend | **Yes** (`23` files) |
| `react-dom` | `^19.0.1` | `19.3.1` | dependencies | Frontend | **Yes** (`5` files) |
| `react-is` | `^19.3.1` | `19.3.1` | dependencies | Frontend | **Indirect / Peer** (0 direct imports; used by `recharts`) |
| `recharts` | `^3.11.0` | `3.11.0` | dependencies | Frontend | **Yes** (`DashboardView.tsx`) |
| `vite` | `^8.3.0` | `8.3.8` | dependencies* | Build/Server | **Yes** (`server.ts`, `vite.config.ts`) |
| `@types/express` | `^4.17.21` | `4.17.25` | devDependencies | Types | Type-only (TS compile) |
| `@types/node` | `^22.14.0` | `22.20.5` | devDependencies | Types | Type-only (TS compile) |
| `@types/react` | `^19.3.0` | `19.3.0` | devDependencies | Types | Type-only (TS compile) |
| `@types/react-dom` | `^19.3.0` | `19.3.0` | devDependencies | Types | Type-only (TS compile) |
| `autoprefixer` | `^10.4.21` | `10.6.2` | devDependencies | CSS | **Unused** (Tailwind v4 handles prefixing) |
| `esbuild` | `^0.28.0` | `0.28.2` | devDependencies | Build | Transitive build tool (Vite/tsx) |
| `tailwindcss` | `^4.3.3` | `4.3.5` | devDependencies | Frontend CSS | **Yes** (`src/index.css`) |
| `tsx` | `^4.21.0` | `4.23.15` | devDependencies | Runtime | **Yes** (`npm run dev/start/migrate/test`) |
| `typescript` | `^7.0.2` | `7.0.2` | devDependencies | Build/Lint | **Yes** (`npm run lint`) |
| `vite-plugin-pwa` | `^2.0.0` | `2.0.0` | devDependencies | Frontend PWA | **Yes** (`vite.config.ts`) |

### 10.2 `backend/package.json` (`10` dependencies, `0` devDependencies)

| Package Name | Declared Spec | Lockfile Version | Actually Used? |
|---|---|---|---|
| `@google/genai` | `^1.0.0` | `1.52.0` | **Yes** (`backend/controllers/accountingController.js`) |
| `bcryptjs` | `^3.0.3` | `3.0.3` | **Yes** (`3` files) |
| `cors` | `^2.8.6` | `2.8.6` | **Yes** (`backend/app.js`) |
| `dotenv` | `^17.2.3` | `17.4.2` | **Yes** (`database.js`, `server.js`) |
| `express` | `^4.21.2` | `4.22.3` | **Yes** (`14` files) |
| `helmet` | `^8.1.0` | `8.3.0` | **Yes** (`backend/app.js`) |
| `jsonwebtoken` | `^9.0.3` | `9.0.3` | **Yes** (`backend/middleware/auth.js`) |
| `multer` | `^2.0.2` | `2.5.0` | **Yes** (`errorHandler.js`, `upload.js`) |
| `mysql2` | `^3.14.1` | `3.24.6` | **Yes** (`database.js`, `tests/database.test.js`) |
| `qrcode` | `^1.5.4` | `1.5.4` | **Yes** (`3` files) |
| **`better-sqlite3` (MISSING!)** | **Undeclared** | — | **Imported by** `backend/scripts/migrate_sqlite_to_mysql.js` |

### 10.3 `frontend/package.json` (`15` dependencies + `4` devDependencies)

| Package Name | Declared Spec | Lockfile Version | Actually Used? |
|---|---|---|---|
| `@emotion/react` | `^11.14.0` | `11.14.0` | **Unused** (0 imports) |
| `@emotion/styled` | `^11.14.0` | `11.14.1` | **Unused** (0 imports) |
| `@mui/icons-material` | `^7.0.2` | `7.3.11` | **Unused** (0 imports) |
| `@mui/material` | `^7.0.2` | `7.3.11` | **Dead/Unused** (only in unimported `muiTheme.js`) |
| `@zxing/browser` | `^0.2.1` | **not-in-lock** | **Yes** (`BarcodeScannerModal.tsx`) |
| `@zxing/library` | `^0.23.0` | **not-in-lock** | Peer of `@zxing/browser` (0 direct imports) |
| `axios` | `^1.8.4` | `1.21.1` | **Yes** (`services/apiClient.js`) |
| `html2canvas-pro` | `^1.5.8` | `1.6.7` | **Yes** (`lib/invoiceDomPdf.ts`) |
| `jspdf` | `^3.0.1` | `3.0.4` | **Yes** (`lib/invoiceDomPdf.ts`) |
| `lucide-react` | `^0.511.0` | `0.511.0` | **Yes** (`24` files) |
| `qrcode` | `^1.5.4` | **not-in-lock** | **Yes** (`lib/barcodeGenerator.ts`) |
| `react` | `^19.0.0` | `19.3.1` | **Yes** (`28` files) |
| `react-dom` | `^19.0.0` | `19.3.1` | **Yes** (`5` files) |
| `react-router-dom` | `^7.5.0` | `7.18.6` | **Yes** (`3` files) |
| `recharts` | `^2.15.3` | `2.15.4` | **Yes** (`DashboardView.tsx`) |
| `@tailwindcss/vite` | `^4.1.4` | `4.3.5` (dev) | **Yes** (`frontend/vite.config.js`) |
| `@vitejs/plugin-react` | `^4.4.1` | `4.7.0` (dev) | **Yes** (`frontend/vite.config.js`) |
| `vite` | `^6.2.6` | `6.4.6` (dev) | **Yes** (`frontend/vite.config.js`) |
| `vite-plugin-pwa` | `^0.21.2` | `0.21.2` (dev) | **Yes** (`frontend/vite.config.js`) |

### 10.4 Cross-Stack Version Drift (`13` Mismatched Packages)
`@google/genai` (`^2.4.0` vs `^1.0.0`), `vite` (`^8.3.0` vs `^6.2.6`), `vite-plugin-pwa` (`^2.0.0` vs `^0.21.2`), `@vitejs/plugin-react` (`^6.1.1` vs `^4.4.1`), `@tailwindcss/vite` (`^4.3.3` vs `^4.1.4`), `recharts` (`^3.11.0` vs `^2.15.3`), `jspdf` (`^4.2.1` vs `^3.0.1`), `html2canvas-pro` (`^2.6.6` vs `^1.5.8`), `lucide-react` (`^0.546.0` vs `^0.511.0`), `helmet` (`^8.3.0` vs `^8.1.0`), `multer` (`^2.5.0` vs `^2.0.2`), `react` (`^19.0.1` vs `^19.0.0`), `react-dom` (`^19.0.1` vs `^19.0.0`).

---

## 11. Project Architecture & Folder Structure

```text
/ (JewelFlow ERP workspace)
├── package.json / package-lock.json / bun.lock   # Root preview stack (React + Express + SQLite)
├── tsconfig.json / vite.config.ts / index.html   # Root TS + Vite 8 + PWA config
├── server.ts                                     # Root Express + Vite middleware entry (:3000)
├── jewelflow.db                                  # Active SQLite database (169 tables, 326 rows)
├── start-jewelflow.bat                           # Windows launcher (runs SQLite stack on :3000)
├── metadata.json / .env.example                  # Platform metadata & env template
├── src/                                          # Active React 19 TS frontend (40 files, 35,573 lines)
│   ├── components/                               # Layout, Login, Barcode Scanner, Print Modals, PWA
│   ├── context/                                  # AuthContext, ThemeContext
│   ├── lib/                                      # api, pdfGenerator, excelGenerator, barcodeGenerator, invoiceDomPdf, offlineQueue
│   ├── modules/                                  # 10 ERP feature modules (Dashboard, POS, Ornaments, Inventory, Operations, CRM, Savings, Accounting, Masters, CustomerPortal)
│   ├── types/                                    # erp.ts shared TypeScript types
│   └── assets/images/                            # 5 bundled product/hero JPGs
├── server/                                       # Active Express + SQLite TS backend (21 files, 19,829 lines)
│   ├── app.ts                                    # Express factory, Helmet, CORS, routes, error handler
│   ├── db/                                       # connection.ts, schema.ts, migrate.ts, seed.ts
│   ├── middleware/                               # auth.ts (JWT/RBAC/rate-limit), upload.ts (Multer)
│   ├── routes/                                   # 12 REST domain routers (192 handlers)
│   └── services/                                 # accountingService.ts, customerPrivacy.ts
├── backend/                                      # Standalone Express + MySQL2 MVC backend (61 files, 23,871 lines)
│   ├── package.json / package-lock.json          # Node >=20 ESM deps (mysql2, no devDeps)
│   ├── server.js / app.js                        # Entry (:5000) & Express app factory
│   ├── config/database.js                        # mysql2/promise pool, schema auto-init & migrations
│   ├── routes/ / controllers/ / models/          # 12 MVC domains (174 handlers)
│   ├── middleware/ / services/ / utils/          # auth, upload, validate, errorHandler, pdfGenerator, math, istTime
│   ├── scripts/                                  # migrate.js, migrate_sqlite_to_mysql.js, purge_demo_business_data.js, seed.js
│   └── tests/                                    # 4 node:test files
├── frontend/                                     # Standalone React JS+TS frontend (63 files in src/, 38,864 lines)
│   ├── package.json / package-lock.json / vite.config.js
│   └── src/                                      # Mirrored .tsx modules + .jsx router, Axios services, unused muiTheme.js
├── database/                                     # 23 SQL files (12,789 lines) + docs
│   ├── schema.sql (174 InnoDB tables) / seed.sql / PURGE_DEMO_DATA_MYSQL.sql
│   ├── exported.sql / newjewel_xampp_full.sql
│   └── migrations/                               # 18 SQL files (001–019, missing 013)
├── tests/                                        # 12 root node:test .test.ts files (6,940 lines)
├── deploy/hostinger-vps/                         # Nginx, PM2, env template, backup_mysql.sh, verify_mysql_live.mjs, guide
├── public/                                       # PWA icons, public/assets/aistudio/, public/downloads/
├── uploads/                                      # customer-docs, orders, ornaments, repairs, vault
└── dev-dist/                                     # Generated Workbox dev service worker artifacts
```

**Maintainability Assessment:** Feature modularity inside each ERP domain is clear, and the custom PDF/Excel/Code-128 engines keep runtime dependencies light. However, maintaining **two duplicated backends** (`server/` TS/SQLite vs `backend/` JS/MySQL) and **two duplicated frontends** (`src/` vs `frontend/src/`) creates significant drift risk — already visible in route-count divergence (`192` vs `174` handlers) and `13` mismatched package versions.

---

## 12. Key Technical Issues, Unverifiable Items & Recommendations

### Verified Technical Issues
1. **Split Backend & Frontend Duplication:** `server/` (`192` routes, SQLite/TS) and `backend/` (`174` routes, MySQL/JS) must be manually kept in sync; `ornaments` (`20` vs `16`) and `masters` (`31` vs `22`) already differ.
2. **Missing Declared Dependency in `backend/`:** `backend/scripts/migrate_sqlite_to_mysql.js` imports `better-sqlite3`, which is absent from `backend/package.json`.
3. **Lockfile Drift & Dual Lockfiles:** Root has both `package-lock.json` and `bun.lock`. Five packages (`@zxing/browser`, `@zxing/library`, `html2canvas-pro`, `jspdf`, `qrcode`) are missing from root `package-lock.json`; three (`@zxing/browser`, `@zxing/library`, `qrcode`) are missing from `frontend/package-lock.json`.
4. **Misplaced Dependencies:** `@types/*` packages and Vite build plugins sit in root `dependencies` rather than `devDependencies`.
5. **Unused Dependencies:** `motion`, `autoprefixer` (root); `@mui/material`, `@mui/icons-material`, `@emotion/react`, `@emotion/styled` (`frontend/`).
6. **Migration Numbering Gap:** `database/migrations/` jumps from `012` to `014` (`013` does not exist).
7. **Security Hardening Opportunities:**
   - Auth tokens are stored in `localStorage` (`jewelflow_token`), which exposes tokens to any future XSS vector.
   - Login rate limiting uses an in-memory `Map` (resets on restart, single-process only) and does not rate-limit non-auth endpoints.
   - No `npm audit` or ESLint/Prettier check runs automatically; `npm run lint` only runs `tsc --noEmit`.
   - `helmet` disables CSP (`contentSecurityPolicy: false`).
   - `server.ts` creates a per-process random fallback `JWT_SECRET` if unset (invalidating sessions on every restart).
8. **Stubbed External Integrations:** WhatsApp, SMS/Twilio, SMTP, Razorpay, and live Metal Price API keys exist as env variables/checks only, with no active outbound integration code.

### Items That Cannot Be Verified in This Container
- **Live MySQL 8.4 LTS runtime, connection pooling, transactions, and migrations** (`backend/` has no `node_modules/` here and no MySQL server is running).
- **Standalone `frontend/` build** (`frontend/node_modules/` is not installed here).
- **Upstream npm registry outdated/CVE status** (offline/read-only container audit without registry mutations).
- **Interactive Chrome rendering & hardware camera barcode scanning.**

### Prioritized Recommendations (no changes applied)
1. Standardize on a single backend entry point (MySQL + optional SQLite test driver or single codebase) and a single `src/` frontend to eliminate drift.
2. Regenerate lockfiles with a single package manager (remove `bun.lock` if using npm) and declare `better-sqlite3` as an optional/script dependency in `backend/package.json`.
3. Move `@types/*` and build plugins to `devDependencies`; remove unused `motion` and unused `@mui/*`/`@emotion/*` packages if not planned.
4. Add ESLint + Prettier and `express-rate-limit` (or Redis-backed rate limiting) for multi-instance production deployments.
5. Configure a persistent `JWT_SECRET` in production `.env`, enable tailored CSP headers, and consider `HttpOnly; Secure` cookies if browser sessions move off Bearer `localStorage`.
