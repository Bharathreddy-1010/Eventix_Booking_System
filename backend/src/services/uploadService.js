import crypto from 'node:crypto';
import { BadRequestError, NotFoundError } from '../utils/errors.js';

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);
const DATA_URL_REGEX = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/;

function parseImageDataUrl(rawDataUrl) {
  if (typeof rawDataUrl !== 'string' || !rawDataUrl.trim()) {
    throw new BadRequestError('Image dataUrl is required');
  }

  const match = rawDataUrl.trim().match(DATA_URL_REGEX);
  if (!match) {
    throw new BadRequestError('Invalid image format; expected a base64 PNG, JPEG, WebP, or GIF');
  }

  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new BadRequestError('Only PNG, JPEG, WebP, and GIF images are supported');
  }

  const normalizedBase64 = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(normalizedBase64, 'base64');
  if (!buffer.length) {
    throw new BadRequestError('Uploaded image file is empty');
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new BadRequestError('Uploaded image must be 2 MB or smaller');
  }

  return {
    mimeType,
    dataBase64: buffer.toString('base64'),
  };
}

export function createUploadService({ uploadRepository }) {
  return {
    async uploadImage({ dataUrl, userId = null }) {
      const { mimeType, dataBase64 } = parseImageDataUrl(dataUrl);
      const id = crypto.randomUUID();
      const uploadedBy = userId !== null && userId !== undefined ? Number(userId) : null;

      await uploadRepository.create({
        id,
        uploadedBy,
        mimeType,
        dataBase64,
      });

      return {
        id,
        url: `/api/uploads/${id}`,
        mime_type: mimeType,
      };
    },

    async getImageById(rawId) {
      const id = typeof rawId === 'string' ? rawId.trim() : '';
      if (!id || !/^[a-zA-Z0-9-]+$/.test(id)) {
        throw new NotFoundError('Image not found');
      }

      const record = await uploadRepository.findById(id);
      if (!record) {
        throw new NotFoundError('Image not found');
      }

      return {
        id: record.id,
        mimeType: record.mime_type,
        buffer: Buffer.from(record.data_base64, 'base64'),
      };
    },
  };
}
