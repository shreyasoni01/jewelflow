import {
  ensureBootstrapReferenceData,
  ensureDatabaseAndSchema,
  ensureVaultTablesReady,
  getPoolConfig,
} from '../config/database.js';

async function runSeed() {
  await ensureDatabaseAndSchema({ runMigrations: true, logger: console });
  const cfg = getPoolConfig();
  console.log(`[JewelFlow Setup] Bootstrapping clean master reference data in "${cfg.database}" (demo business data disabled)...`);
  await ensureBootstrapReferenceData(undefined, console);
  await ensureVaultTablesReady(undefined, console);
  console.log('[JewelFlow Setup] Clean master reference setup completed with zero demo records.');
}

runSeed().catch((err) => {
  console.error('[JewelFlow Setup] Failed:', err.message || err);
  process.exit(1);
});
