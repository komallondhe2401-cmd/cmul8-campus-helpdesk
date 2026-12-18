import { getDatabase, ticketFromRow } from '../lib/db.js';
import { isJsonObject, methodNotAllowed, readJsonBody, serverError } from '../lib/http.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return methodNotAllowed(res, ['POST']);
  }

  try {
    let input;
    try {
      input = await readJsonBody(req);
    } catch {
      return res.status(400).json({ error: 'Request body must be valid JSON and no larger than 8 KB' });
    }
    if (!isJsonObject(input)) {
      return res.status(400).json({ error: 'Request body must be a JSON object with id and resolution_note' });
    }
    if (!Number.isSafeInteger(input.id) || input.id < 1) {
      return res.status(400).json({ error: 'id must be a positive integer' });
    }
    if (typeof input.resolution_note !== 'string' || input.resolution_note.trim() === '') {
      return res.status(400).json({ error: 'resolution_note is required and cannot be blank' });
    }

    const db = await getDatabase();
    const existing = await db.execute({
      sql: 'SELECT id FROM tickets WHERE id = ?',
      args: [input.id]
    });
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const update = await db.execute({
      sql: `
        UPDATE tickets
        SET status = 'Resolved', resolution_note = ?
        WHERE id = ? AND status = 'In progress'
      `,
      args: [input.resolution_note.trim(), input.id]
    });
    if (update.rowsAffected === 0) {
      return res.status(409).json({ error: 'Ticket is no longer in progress and cannot be resolved' });
    }

    const resolved = await db.execute({
      sql: 'SELECT * FROM tickets WHERE id = ?',
      args: [input.id]
    });
    return res.status(200).json(ticketFromRow(resolved.rows[0]));
  } catch (error) {
    return serverError(res, error);
  }
}
