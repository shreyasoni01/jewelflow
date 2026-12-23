# Database Setup — MySQL 8.4 LTS

JewelFlow ERP uses **MySQL 8.4 LTS** exclusively (`InnoDB`, `utf8mb4`, `utf8mb4_unicode_ci`, IST `+05:30`).

## Fresh Database Setup

```bash
cd backend
cp .env.example .env
# Edit DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, JWT_SECRET
npm install
npm run migrate
npm run seed
```

## Existing Windows `newjewel` Database

1. Back up first:
   ```bat
   mysqldump -u root -p --single-transaction newjewel > newjewel_backup.sql
   ```
2. Set `DB_NAME=newjewel` and `DB_AUTO_SEED=false` in `backend\.env`.
3. Run:
   ```bat
   cd backend
   npm run migrate
   ```
   This applies any pending migrations (including `013_company_logo_branding.sql` and `020_auth_rate_limit_mysql.sql`) idempotently while preserving all existing authentication accounts, password hashes, roles, permissions, and master settings.

## Key Migrations
- `001`–`012`: Core ERP, accounting, CRM, inventory, and operations tables.
- `013_company_logo_branding.sql`: Adds `companies.logo_url` and defaults blank values to the Bansi Jewellers logo path.
- `014`–`017`: Label, vault, order, and audit enhancements.
- `018_sqlite_parity_mysql84.sql`: Schema parity alignment ensuring `master_dropdown_options`, `ornament_label_settings`, and all required columns exist (filename preserved for existing `schema_migrations` history).
- `019_*`: Post-parity updates.
- `020_auth_rate_limit_mysql.sql`: Adds shared InnoDB `login_attempts` table for persistent login rate limiting.
