import multer from 'multer';
import { UploadValidationError } from './upload.js';

export class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
  }
}

export function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'API endpoint not found' });
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    res.status(status).json({ error: err.message });
    return;
  }
  if (err instanceof UploadValidationError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  if (err instanceof HttpError || (err && typeof err.statusCode === 'number')) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  if (err?.message && err.message.startsWith('Origin not allowed by CORS')) {
    res.status(403).json({ error: err.message });
    return;
  }
  if (err?.code === 'ER_DUP_ENTRY') {
    res.status(409).json({ error: 'Duplicate record violates a unique constraint' });
    return;
  }
  if (err?.code === 'ER_NO_REFERENCED_ROW_2' || err?.code === 'ER_ROW_IS_REFERENCED_2') {
    res.status(422).json({ error: 'Foreign key constraint failed for referenced entity' });
    return;
  }
  if (
    err?.code === 'ER_TRUNCATED_WRONG_VALUE_FOR_FIELD' ||
    err?.code === 'ER_TRUNCATED_WRONG_VALUE' ||
    err?.code === 'ER_BAD_NULL_ERROR' ||
    err?.code === 'ER_DATA_TOO_LONG'
  ) {
    res.status(400).json({ error: 'Invalid or incomplete field value submitted' });
    return;
  }
  if (err?.code === 'ER_BAD_DB_ERROR' || err?.code === 'ER_NO_SUCH_TABLE') {
    res.status(503).json({
      error: 'Database schema is not initialized yet. Run `npm run migrate` inside backend/ and retry.',
    });
    return;
  }
  console.error('[JewelFlow API Error]', err?.message || err);
  const message =
    process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err?.message || 'Internal server error';
  res.status(500).json({ error: message });
}
