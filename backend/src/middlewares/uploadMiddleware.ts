import multer from 'multer';
import { storage } from '../utils/cloudinary';
import { AppError } from '../utils/errors';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB per image
    files: 5,
    fields: 10,
    fieldSize: 16 * 1024,
  },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      return callback(
        new AppError('Image must be a JPG, PNG or WEBP file', 400)
      );
    }
    callback(null, true);
  },
});

export default upload;
