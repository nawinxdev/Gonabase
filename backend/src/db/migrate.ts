import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDatabase } from "../config/database.js";
import { logger } from "../utils/logger.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runMigrations(): Promise<void> {
  const db = createDatabase();
  const migrationsDir = path.resolve(__dirname, "../../migrations");

  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename   TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const files = (await fs.readdir(migrationsDir))
      .filter((f) => f.endsWith(".sql"))
      .sort();

    const { rows } = await db.query<{ filename: string }>(
      "SELECT filename FROM schema_migrations",
    );
    const applied = new Set(rows.map((r) => r.filename));

    for (const file of files) {
      if (applied.has(file)) {
        logger.info({ file }, "Migration already applied, skipping");
        continue;
      }

      const sql = await fs.readFile(path.join(migrationsDir, file), "utf8");
      await db.withTransaction(async (client) => {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
      });

      logger.info({ file }, "Migration applied successfully");
    }

    logger.info("All migrations up to date");
  } finally {
    await db.close();
  }
}

runMigrations().catch((err) => {
  logger.error({ err }, "Migration failed");
  process.exit(1);
});
