import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const UPLOADS_ROOT = path.resolve(__dirname, '..', 'uploads');

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const ALLOWED_DOC_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const ALLOWED_DOC_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf']);

export class UploadValidationError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'UploadValidationError';
    this.statusCode = statusCode;
  }
}

export function createImageUploader(subDir, prefix, maxMb = 5) {
  const dir = path.resolve(UPLOADS_ROOT, subDir);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, dir),
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        const safeExt = ALLOWED_IMAGE_EXT.has(ext) ? ext : '.jpg';
        cb(null, `${prefix}-${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`);
      },
    }),
    limits: { fileSize: maxMb * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (!ALLOWED_IMAGE_MIME.has(file.mimetype) || !ALLOWED_IMAGE_EXT.has(ext)) {
        cb(new UploadValidationError('Only JPEG, PNG, and WebP images are allowed (SVG/scripts are blocked)', 400));
        return;
      }
      cb(null, true);
    },
  });
}

export function createDocumentUploader(subDir, prefix, maxMb = 8) {
  const dir = path.resolve(UPLOADS_ROOT, subDir);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, dir),
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        const safeExt = ALLOWED_DOC_EXT.has(ext) ? ext : '.pdf';
        cb(null, `${prefix}-${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`);
      },
    }),
    limits: { fileSize: maxMb * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (!ALLOWED_DOC_MIME.has(file.mimetype) || !ALLOWED_DOC_EXT.has(ext)) {
        cb(new UploadValidationError('Only PDF, JPEG, PNG, and WebP files are allowed', 400));
        return;
      }
      cb(null, true);
    },
  });
}
