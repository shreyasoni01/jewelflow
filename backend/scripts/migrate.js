import { ensureDatabaseAndSchema } from '../config/database.js';

async function runMigrations() {
  const result = await ensureDatabaseAndSchema({ runMigrations: true, logger: console });
  console.log(
    `[JewelFlow Migrate] Database "${result.database}" ready (createdDatabase=${result.createdDatabase}, schemaApplied=${result.schemaApplied}, appliedMigrations=${result.appliedMigrations.length}).`
  );
}

runMigrations().catch((err) => {
  console.error('[JewelFlow Migrate] Failed:', err.message || err);
  process.exit(1);
});
