#!/usr/bin/env node
/**
 * Copy the SQLite database to backups/ without stopping the server.
 * VACUUM INTO writes a clean, consistent snapshot, including the WAL.
 *
 *   pnpm backup
 *   DATABASE_PATH=data/tessera.db pnpm backup
 */
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const source = resolve(process.env.DATABASE_PATH?.trim() || "apps/server/data/tessera.db");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const target = resolve("backups", `tessera-${stamp}.db`);

mkdirSync(dirname(target), { recursive: true });

const db = new DatabaseSync(source, { readOnly: true });
try {
  db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
  console.log(`Backup written to ${target}`);
} finally {
  db.close();
}
