import multer from 'multer';
import { AppError } from '../utils/errors';

export const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

/**
 * Screenshot uploads for payment proof: kept in memory briefly so we can both
 * store our own Cloudinary copy and forward the image to Verify.ET (when the
 * image add-on is enabled). 8 MB max, JPG/PNG/WEBP only.
 */
const paymentUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024,
    files: 1,
    fields: 10,
    fieldSize: 4096,
  },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return callback(
        new AppError('Screenshot must be a JPG, PNG or WEBP image', 400)
      );
    }
    callback(null, true);
  },
});

export default paymentUpload;
