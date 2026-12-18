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
      return res.status(400).json({ error: 'Request body must be a JSON object with ticketId and volunteerName' });
    }
    if (!Number.isSafeInteger(input.ticketId) || input.ticketId < 1) {
      return res.status(400).json({ error: 'ticketId must be a positive integer' });
    }
    if (typeof input.volunteerName !== 'string' || input.volunteerName.trim() === '') {
      return res.status(400).json({ error: 'volunteerName is required and cannot be blank' });
    }

    const db = await getDatabase();
    const existing = await db.execute({
      sql: 'SELECT id FROM tickets WHERE id = ?',
      args: [input.ticketId]
    });
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const update = await db.execute({
      sql: `
        UPDATE tickets
        SET status = 'In progress', owner = ?
        WHERE id = ? AND status = 'Open'
      `,
      args: [input.volunteerName.trim(), input.ticketId]
    });
    if (update.rowsAffected === 0) {
      return res.status(409).json({ error: 'Ticket is no longer available to claim' });
    }

    const claimed = await db.execute({
      sql: 'SELECT * FROM tickets WHERE id = ?',
      args: [input.ticketId]
    });
    return res.status(200).json(ticketFromRow(claimed.rows[0]));
  } catch (error) {
    return serverError(res, error);
  }
}
