# JewelFlow Smart Jewellery ERP — MySQL 8.4 Database Guide

## Overview
JewelFlow ERP uses **MySQL 8.4 LTS** (`InnoDB`, `utf8mb4`, `utf8mb4_unicode_ci`, IST `+05:30`) via `mysql2/promise` connection pooling as its sole database engine.

- **`database/schema.sql`** — Full MySQL 8.4 schema (175 InnoDB tables with primary keys, foreign keys, unique constraints, and indexes).
- **`database/migrations/`** — Ordered, idempotent SQL migrations (`001` through `020`, including `013_company_logo_branding.sql`, `018_sqlite_parity_mysql84.sql`, `019_*`, and `020_auth_rate_limit_mysql.sql`).
- **`database/seed.sql`** — Clean master reference data only (company, branch, vault, roles, permissions, metals, purities, categories, tax/HSN/payment masters, chart of accounts with `0` opening balances, numbering sequences starting at `1`). Zero demo business records.
- **`database/PURGE_DEMO_DATA_MYSQL.sql`** — Safe purge script for legacy databases.

---

## Setting Up a Fresh MySQL 8.4 Database

```bash
cd backend
cp .env.example .env   # Set DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME
npm install
npm run migrate
npm run seed
```

### Upgrading an Existing `newjewel` Database (Windows / VPS)
Keep your existing `newjewel` database intact — **do not drop or wipe it**:
1. Take a backup first (`mysqldump`).
2. Configure `backend/.env` to point to `DB_NAME=newjewel`.
3. Run `npm run migrate` inside `backend/`.
   - Migrations are tracked in `schema_migrations` and skip versions already applied.
   - All existing auth accounts, password hashes, roles, permissions, and master settings are preserved.

### Manual Import via MySQL CLI
```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS newjewel CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -p newjewel < database/schema.sql
mysql -u root -p newjewel < database/seed.sql
```
