jest.mock('../utils/cloudinary', () => {
  const multer = require('multer');
  return {
    __esModule: true,
    storage: multer.memoryStorage(),
    default: { uploader: { destroy: jest.fn() } },
  };
});

import express from 'express';
import request from 'supertest';
import upload from '../middlewares/uploadMiddleware';
import paymentUpload from '../middlewares/paymentUpload';
import { errorHandler } from '../middlewares/errorHandler';

const FOOD_ID = '64b7c9a1f2a3b4c5d6e7f801';

const buildApp = () => {
  const app = express();
  app.post(
    `/api/admin/foods/${FOOD_ID}/image`,
    upload.array('images', 5),
    (req, res) => {
      const files = (req.files as Express.Multer.File[]) || [];
      res.status(200).json({ success: true, files: files.length, body: req.body });
    }
  );
  app.post('/api/admin/settings/logo', upload.single('logo'), (_req, res) => {
    res.status(200).json({ success: true });
  });
  app.post(
    '/api/public/orders/abc123456/payment',
    paymentUpload.single('screenshot'),
    (req, res) => {
      res.status(200).json({ success: true, body: req.body });
    }
  );
  app.use(errorHandler);
  return app;
};

describe('upload hardening', () => {
  const app = buildApp();

  it('rejects unsupported image MIME types on food images', async () => {
    const res = await request(app)
      .post(`/api/admin/foods/${FOOD_ID}/image`)
      .attach('images', Buffer.from('not an image'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({
      success: false,
      message: 'Image must be a JPG, PNG or WEBP file',
    });
  });

  it('accepts JPG/PNG/WEBP food images and repeated existingImageUrls fields', async () => {
    const res = await request(app)
      .post(`/api/admin/foods/${FOOD_ID}/image`)
      .field('existingImageUrls', 'https://res.cloudinary.com/demo/one.jpg')
      .field('existingImageUrls', 'https://res.cloudinary.com/demo/two.jpg')
      .attach('images', Buffer.from([0xff, 0xd8, 0xff]), {
        filename: 'dish.jpg',
        contentType: 'image/jpeg',
      });
    expect(res.statusCode).toBe(200);
    expect(res.body.files).toBe(1);
    expect(res.body.body.existingImageUrls).toEqual([
      'https://res.cloudinary.com/demo/one.jpg',
      'https://res.cloudinary.com/demo/two.jpg',
    ]);
  });

  it('rejects food images over 5 MB with 413', async () => {
    const res = await request(app)
      .post(`/api/admin/foods/${FOOD_ID}/image`)
      .attach('images', Buffer.alloc(5 * 1024 * 1024 + 1), {
        filename: 'big.png',
        contentType: 'image/png',
      });
    expect(res.statusCode).toBe(413);
    expect(res.body.message).toBe('Image must be 5 MB or smaller');
  });

  it('rejects too many uploaded files', async () => {
    let req = request(app).post(`/api/admin/foods/${FOOD_ID}/image`);
    for (let i = 0; i < 6; i++) {
      req = req.attach('images', Buffer.from([0xff, 0xd8, 0xff]), {
        filename: `dish-${i}.jpg`,
        contentType: 'image/jpeg',
      });
    }
    const res = await req;
    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Too many files|Unexpected file/);
  });

  it('rejects logo/banner uploads with non-image MIME types and oversized files', async () => {
    const wrongType = await request(app)
      .post('/api/admin/settings/logo')
      .attach('logo', Buffer.from('hello'), {
        filename: 'logo.svg',
        contentType: 'image/svg+xml',
      });
    expect(wrongType.statusCode).toBe(400);

    const tooBig = await request(app)
      .post('/api/admin/settings/logo')
      .attach('logo', Buffer.alloc(5 * 1024 * 1024 + 1), {
        filename: 'logo.png',
        contentType: 'image/png',
      });
    expect(tooBig.statusCode).toBe(413);
    expect(tooBig.body.message).toBe('Image must be 5 MB or smaller');
  });

  it('validates payment screenshot MIME type and 8 MB limit', async () => {
    const wrongType = await request(app)
      .post('/api/public/orders/abc123456/payment')
      .field('bank', 'cbe')
      .field('reference', 'FT24ABC123')
      .attach('screenshot', Buffer.from('pdf-ish'), {
        filename: 'receipt.pdf',
        contentType: 'application/pdf',
      });
    expect(wrongType.statusCode).toBe(400);
    expect(wrongType.body.message).toBe(
      'Screenshot must be a JPG, PNG or WEBP image'
    );

    const tooBig = await request(app)
      .post('/api/public/orders/abc123456/payment')
      .field('bank', 'cbe')
      .field('reference', 'FT24ABC123')
      .attach('screenshot', Buffer.alloc(8 * 1024 * 1024 + 1), {
        filename: 'receipt.png',
        contentType: 'image/png',
      });
    expect(tooBig.statusCode).toBe(413);
    expect(tooBig.body.message).toBe('Screenshot must be 8 MB or smaller');

    const ok = await request(app)
      .post('/api/public/orders/abc123456/payment')
      .field('bank', 'cbe')
      .field('reference', 'FT24ABC123')
      .attach('screenshot', Buffer.from([0x89, 0x50, 0x4e, 0x47]), {
        filename: 'receipt.png',
        contentType: 'image/png',
      });
    expect(ok.statusCode).toBe(200);
    expect(ok.body.body).toMatchObject({ bank: 'cbe', reference: 'FT24ABC123' });
  });
});
