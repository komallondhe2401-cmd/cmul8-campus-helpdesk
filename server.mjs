import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const page = new URL('./index.html', import.meta.url);
const databasePath = process.env.DATABASE_PATH || fileURLToPath(new URL('./desk.sqlite', import.meta.url));
const db = new DatabaseSync(databasePath);
db.exec('BEGIN IMMEDIATE');
try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      owner TEXT,
      room TEXT NOT NULL DEFAULT 'Not specified',
      status TEXT NOT NULL DEFAULT 'Open',
      resolution_note TEXT
    );
  `);

  const ticketColumns = new Set(
    db.prepare('PRAGMA table_info(tickets)').all().map(column => column.name)
  );
  const addedRoomColumn = !ticketColumns.has('room');
  const addedStatusColumn = !ticketColumns.has('status');
  if (addedRoomColumn) {
    db.exec("ALTER TABLE tickets ADD COLUMN room TEXT NOT NULL DEFAULT 'Not specified'");
  }
  if (addedStatusColumn) {
    db.exec("ALTER TABLE tickets ADD COLUMN status TEXT NOT NULL DEFAULT 'Open'");
  }
  if (!ticketColumns.has('resolution_note')) {
    db.exec('ALTER TABLE tickets ADD COLUMN resolution_note TEXT');
  }

  db.exec(`
    INSERT OR IGNORE INTO tickets (id, title, owner, room, status) VALUES
      (1, 'Printer offline', NULL, 'Not specified', 'Open'),
      (2, 'Projector flickers', 'Mira', 'Not specified', 'In progress'),
      (3, 'Printer offline', NULL, 'Not specified', 'Open'),
      (4, 'Wi-Fi drops in Room 6', NULL, 'Room 6', 'Open');
  `);
  if (addedRoomColumn) {
    db.exec(`
      UPDATE tickets
      SET room = 'Room 6'
      WHERE id = 4 AND (room IS NULL OR trim(room) = '' OR room = 'Not specified');
      UPDATE tickets
      SET room = 'Not specified'
      WHERE room IS NULL OR trim(room) = '';
    `);
  }
  if (addedStatusColumn) {
    db.exec(`
      UPDATE tickets
      SET status = CASE id WHEN 2 THEN 'In progress' ELSE 'Open' END
      WHERE id IN (1, 2, 3, 4);
    `);
  }
  db.exec('COMMIT');
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
}

function json(res, status, data) {
  res.writeHead(status, {'Content-Type': 'application/json'});
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  let body = '';
  req.setEncoding('utf8');
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 8192) throw new Error('Body too large');
  }
  return JSON.parse(body);
}

const port = Number(process.env.PORT || 3030);

createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  try {
    if (req.method === 'GET' && path === '/') {
      res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'});
      return res.end(readFileSync(page));
    }
    if (req.method === 'GET' && path === '/tickets') {
      return json(res, 200, db.prepare('SELECT * FROM tickets ORDER BY id').all());
    }
    if (req.method === 'POST' && path === '/tickets') {
      let input;
      try {
        input = await readBody(req);
      } catch {
        return json(res, 400, {error: 'Request body must be valid JSON and no larger than 8 KB'});
      }
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return json(res, 400, {error: 'Request body must be a JSON object with title and room'});
      }
      if (typeof input.title !== 'string' || input.title.trim() === '') {
        return json(res, 400, {error: 'Title is required and cannot be blank'});
      }
      if (typeof input.room !== 'string' || input.room.trim() === '') {
        return json(res, 400, {error: 'Room is required and cannot be blank'});
      }

      const title = input.title.trim();
      const room = input.room.trim();
      const result = db.prepare(`
        INSERT INTO tickets (title, owner, room, status, resolution_note)
        VALUES (?, NULL, ?, 'Open', NULL)
      `).run(title, room);
      const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(result.lastInsertRowid);
      return json(res, 201, ticket);
    }
    if (req.method === 'POST' && path === '/claim') {
      let input;
      try {
        input = await readBody(req);
      } catch {
        return json(res, 400, {error: 'Request body must be valid JSON and no larger than 8 KB'});
      }
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return json(res, 400, {error: 'Request body must be a JSON object with ticketId and volunteerName'});
      }
      if (!Number.isSafeInteger(input.ticketId) || input.ticketId < 1) {
        return json(res, 400, {error: 'ticketId must be a positive integer'});
      }
      if (typeof input.volunteerName !== 'string' || input.volunteerName.trim() === '') {
        return json(res, 400, {error: 'volunteerName is required and cannot be blank'});
      }

      const ticket = db.prepare('SELECT id FROM tickets WHERE id = ?').get(input.ticketId);
      if (!ticket) {
        return json(res, 404, {error: 'Ticket not found'});
      }

      const result = db.prepare(`
        UPDATE tickets
        SET status = 'In progress', owner = ?
        WHERE id = ? AND status = 'Open'
      `).run(input.volunteerName.trim(), input.ticketId);
      if (result.changes === 0) {
        return json(res, 409, {error: 'Ticket is no longer available to claim'});
      }

      const claimedTicket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(input.ticketId);
      return json(res, 200, claimedTicket);
    }
    if (req.method === 'POST' && path === '/resolve') {
      let input;
      try {
        input = await readBody(req);
      } catch {
        return json(res, 400, {error: 'Request body must be valid JSON and no larger than 8 KB'});
      }
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return json(res, 400, {error: 'Request body must be a JSON object with id and resolution_note'});
      }
      if (!Number.isSafeInteger(input.id) || input.id < 1) {
        return json(res, 400, {error: 'id must be a positive integer'});
      }
      if (typeof input.resolution_note !== 'string' || input.resolution_note.trim() === '') {
        return json(res, 400, {error: 'resolution_note is required and cannot be blank'});
      }

      const ticket = db.prepare('SELECT id FROM tickets WHERE id = ?').get(input.id);
      if (!ticket) {
        return json(res, 404, {error: 'Ticket not found'});
      }

      const result = db.prepare(`
        UPDATE tickets
        SET status = 'Resolved', resolution_note = ?
        WHERE id = ? AND status = 'In progress'
      `).run(input.resolution_note.trim(), input.id);
      if (result.changes === 0) {
        return json(res, 409, {error: 'Ticket is no longer in progress and cannot be resolved'});
      }

      const resolvedTicket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(input.id);
      return json(res, 200, resolvedTicket);
    }
    json(res, 404, {error: 'Unknown route'});
  } catch (error) {
    console.error(error);
    json(res, 500, {error: 'Server error'});
  }
}).listen(port, '0.0.0.0', () => {
  console.log(`Campus Help Desk listening on 0.0.0.0:${port}`);
});
