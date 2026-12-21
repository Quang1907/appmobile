import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { env } from '../config/env.js';
import { enrichVocabularyTopics } from './classifyTopics.js';
import { seedAdminManagedDefaults } from './seedDefaults.js';
import { seedReasoningDefaults } from './seedReasoning.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function runMigrations() {
  const schemaPath = path.resolve(__dirname, './schema.sql');
  const sql = await fs.readFile(schemaPath, 'utf-8');

  const conn = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    multipleStatements: true,
    charset: 'utf8mb4',
  });

  try {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${env.DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    await conn.query(`USE \`${env.DB_NAME}\`;`);
    await conn.query(sql);
    await seedAdminManagedDefaults(conn);
    await seedReasoningDefaults(conn);
    const topicRes = await enrichVocabularyTopics(conn);
    console.log(
      `✅ MySQL schema & admin-managed defaults migrated cleanly into database "${env.DB_NAME}"${
        topicRes.updated > 0 ? ` (re-classified ${topicRes.updated} vocabulary topics)` : ''
      }`
    );
  } finally {
    await conn.end();
  }
}

runMigrations().catch((err) => {
  console.error('❌ Migration failed:', err);
  process.exit(1);
});
