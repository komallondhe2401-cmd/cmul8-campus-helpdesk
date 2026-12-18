import 'dotenv/config';
import { createDatabaseClient } from '../lib/db.js';

let client;

try {
  client = createDatabaseClient();
  await client.execute('SELECT 1 AS connected');
  console.log('Turso connection successful.');
} catch {
  console.error('Turso connection failed. Check TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, and network access.');
  process.exitCode = 1;
} finally {
  if (client) {
    await client.close();
  }
}
