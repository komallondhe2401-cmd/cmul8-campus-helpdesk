export async function readJsonBody(req) {
  const contentLength = Number(req.headers['content-length']);
  if (Number.isFinite(contentLength) && contentLength > 8192) {
    throw new Error('Request body is too large');
  }

  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > 8192) {
        throw new Error('Request body is too large');
      }
      return JSON.parse(req.body);
    }
    if (Buffer.isBuffer(req.body)) {
      if (req.body.length > 8192) {
        throw new Error('Request body is too large');
      }
      return JSON.parse(req.body.toString('utf8'));
    }
    return req.body;
  }

  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (Buffer.byteLength(body, 'utf8') > 8192) {
      throw new Error('Request body is too large');
    }
  }
  return JSON.parse(body);
}

export function isJsonObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function methodNotAllowed(res, allowed) {
  res.setHeader('Allow', allowed.join(', '));
  return res.status(405).json({ error: 'Method not allowed' });
}

export function serverError(res, error) {
  console.error(error);
  return res.status(500).json({ error: 'Server error' });
}
