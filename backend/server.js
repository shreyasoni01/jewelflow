import dotenv from 'dotenv';
import { createApp } from './app.js';
import pool, {
  ensureBootstrapReferenceData,
  ensureDatabaseAndSchema,
  ensureVaultTablesReady,
  getPoolConfig,
  markSchemaInitPending,
  setSchemaFatalError,
  testConnection,
} from './config/database.js';

dotenv.config();

const PORT = Number(process.env.PORT || 5000);
const HOST = process.env.HOST || '0.0.0.0';

async function startServer() {
  try {
    if (process.env.DB_AUTO_INIT !== 'false') {
      const init = await ensureDatabaseAndSchema({ runMigrations: true, logger: console });
      if (init.createdDatabase) {
        console.log(`[JewelFlow Backend] Created MySQL database "${init.database}" and initialized schema.`);
      }
      await ensureBootstrapReferenceData(pool, console);
      await ensureVaultTablesReady(pool, console);
    }
    const dbOk = await testConnection();
    console.log(
      `[JewelFlow Backend] MySQL2 pool connection check (${getPoolConfig().database}): ${dbOk ? 'CONNECTED' : 'UNCONFIRMED'}`
    );
  } catch (err) {
    const code = err && typeof err === 'object' ? err.code : '';
    const isConnErr = ['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'ECONNRESET', 'EHOSTUNREACH', 'PROTOCOL_CONNECTION_LOST'].includes(code);
    if (isConnErr) {
      markSchemaInitPending(true);
      console.warn(
        `[JewelFlow Backend] Warning: MySQL not reachable yet (${err instanceof Error ? err.message : String(err)}). ` +
          'Auto-initialization will retry once MySQL starts, or run `npm run migrate` inside backend/.'
      );
    } else {
      // Stop startup immediately on migration/schema errors instead of retrying in an endless loop
      setSchemaFatalError(err);
      console.error(
        `[JewelFlow Backend] FATAL database migration/schema error: ${err instanceof Error ? err.message : String(err)}`
      );
      console.error('[JewelFlow Backend] Server startup aborted to prevent repeated migration retries.');
      await pool.end().catch(() => {});
      process.exit(1);
    }
  }

  const app = createApp();
  const server = app.listen(PORT, HOST, () => {
    console.log(`[JewelFlow Backend] Express MVC server listening on http://${HOST}:${PORT}`);
  });

  const shutdown = async (signal) => {
    console.log(`[JewelFlow Backend] Received ${signal}. Shutting down cleanly...`);
    server.close(async () => {
      try {
        await pool.end();
      } catch {
        // ignore pool shutdown error
      }
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer();
