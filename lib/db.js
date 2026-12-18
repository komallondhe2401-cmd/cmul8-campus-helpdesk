import { createClient } from '@libsql/client';

let databasePromise;

const sampleTickets = [
  { id: 1, title: 'Printer offline', owner: null, room: 'Not specified', status: 'Open' },
  { id: 2, title: 'Projector flickers', owner: 'Mira', room: 'Not specified', status: 'In progress' },
  { id: 3, title: 'Printer offline', owner: null, room: 'Not specified', status: 'Open' },
  { id: 4, title: 'Wi-Fi drops in Room 6', owner: null, room: 'Room 6', status: 'Open' }
];

export function createDatabaseClient() {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url) {
    throw new Error('TURSO_DATABASE_URL is not configured');
  }

  return createClient({ url, authToken });
}

async function initializeDatabase(client) {
  const transaction = await client.transaction('write');
  try {
    await transaction.execute(`
      CREATE TABLE IF NOT EXISTS tickets (
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL,
        owner TEXT,
        room TEXT NOT NULL DEFAULT 'Not specified',
        status TEXT NOT NULL DEFAULT 'Open',
        resolution_note TEXT
      )
    `);

    const columnResult = await transaction.execute('PRAGMA table_info(tickets)');
    const columns = new Set(columnResult.rows.map(column => String(column.name)));
    const addedRoomColumn = !columns.has('room');
    const addedStatusColumn = !columns.has('status');

    if (addedRoomColumn) {
      await transaction.execute("ALTER TABLE tickets ADD COLUMN room TEXT NOT NULL DEFAULT 'Not specified'");
    }
    if (addedStatusColumn) {
      await transaction.execute("ALTER TABLE tickets ADD COLUMN status TEXT NOT NULL DEFAULT 'Open'");
    }
    if (!columns.has('resolution_note')) {
      await transaction.execute('ALTER TABLE tickets ADD COLUMN resolution_note TEXT');
    }

    for (const ticket of sampleTickets) {
      await transaction.execute({
        sql: `
          INSERT OR IGNORE INTO tickets (id, title, owner, room, status, resolution_note)
          VALUES (?, ?, ?, ?, ?, NULL)
        `,
        args: [ticket.id, ticket.title, ticket.owner, ticket.room, ticket.status]
      });
    }

    if (addedRoomColumn) {
      await transaction.execute(`
        UPDATE tickets
        SET room = 'Room 6'
        WHERE id = 4 AND (room IS NULL OR trim(room) = '' OR room = 'Not specified')
      `);
      await transaction.execute(`
        UPDATE tickets
        SET room = 'Not specified'
        WHERE room IS NULL OR trim(room) = ''
      `);
    }
    if (addedStatusColumn) {
      await transaction.execute(`
        UPDATE tickets
        SET status = CASE id WHEN 2 THEN 'In progress' ELSE 'Open' END
        WHERE id IN (1, 2, 3, 4)
      `);
    }

    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

export async function getDatabase() {
  if (!databasePromise) {
    databasePromise = (async () => {
      const client = createDatabaseClient();
      try {
        await initializeDatabase(client);
        return client;
      } catch (error) {
        client.close();
        throw error;
      }
    })();
  }

  try {
    return await databasePromise;
  } catch (error) {
    databasePromise = undefined;
    throw error;
  }
}

export function ticketFromRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    title: row.title,
    owner: row.owner,
    room: row.room,
    status: row.status,
    resolution_note: row.resolution_note
  };
}
