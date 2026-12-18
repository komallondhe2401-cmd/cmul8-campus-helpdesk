import { getDatabase, ticketFromRow } from '../lib/db.js';
import { isJsonObject, methodNotAllowed, readJsonBody, serverError } from '../lib/http.js';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const db = await getDatabase();
      const result = await db.execute('SELECT * FROM tickets ORDER BY id');
      return res.status(200).json(result.rows.map(ticketFromRow));
    }

    if (req.method === 'POST') {
      let input;
      try {
        input = await readJsonBody(req);
      } catch {
        return res.status(400).json({ error: 'Request body must be valid JSON and no larger than 8 KB' });
      }
      if (!isJsonObject(input)) {
        return res.status(400).json({ error: 'Request body must be a JSON object with title and room' });
      }
      if (typeof input.title !== 'string' || input.title.trim() === '') {
        return res.status(400).json({ error: 'Title is required and cannot be blank' });
      }
      if (typeof input.room !== 'string' || input.room.trim() === '') {
        return res.status(400).json({ error: 'Room is required and cannot be blank' });
      }

      const db = await getDatabase();
      const result = await db.execute({
        sql: `
          INSERT INTO tickets (title, owner, room, status, resolution_note)
          VALUES (?, NULL, ?, 'Open', NULL)
        `,
        args: [input.title.trim(), input.room.trim()]
      });
      const created = await db.execute({
        sql: 'SELECT * FROM tickets WHERE id = ?',
        args: [result.lastInsertRowid]
      });
      return res.status(201).json(ticketFromRow(created.rows[0]));
    }

    return methodNotAllowed(res, ['GET', 'POST']);
  } catch (error) {
    return serverError(res, error);
  }
}
