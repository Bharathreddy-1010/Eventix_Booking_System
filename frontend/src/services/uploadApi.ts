import { apiClient } from './api';

export interface UploadedCoverImage {
  id: string;
  url: string;
  mime_type: string;
}

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const DIRECT_UPLOAD_LIMIT_BYTES = 750 * 1024;
const MAX_DIMENSION = 1400;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read image file'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.readAsDataURL(file);
  });
}

function compressImageDataUrl(rawDataUrl: string, mimeType: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width || 1, img.height || 1));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      const outputMime = mimeType === 'image/png' || mimeType === 'image/webp' ? mimeType : 'image/jpeg';
      let result = canvas.toDataURL(outputMime, 0.85);
      if (result.length > 2_000_000 && outputMime !== 'image/jpeg') {
        result = canvas.toDataURL('image/jpeg', 0.82);
      }
      resolve(result);
    };
    img.onerror = () => reject(new Error('Selected file is not a readable image'));
    img.src = rawDataUrl;
  });
}

export const uploadApi = {
  async uploadCoverImage(file: File): Promise<UploadedCoverImage> {
    const rawType = file.type === 'image/jpg' ? 'image/jpeg' : file.type;
    if (!ALLOWED_TYPES.has(rawType)) {
      throw new Error('Please choose a PNG, JPEG, WebP, or GIF image.');
    }

    const rawDataUrl = await readFileAsDataUrl(file);
    const shouldOptimize =
      file.size > DIRECT_UPLOAD_LIMIT_BYTES && rawType !== 'image/gif';
    const dataUrl = shouldOptimize ? await compressImageDataUrl(rawDataUrl, rawType) : rawDataUrl;

    const res = await apiClient.post<{ image: UploadedCoverImage }>('/uploads/image', {
      dataUrl,
      filename: file.name,
    });
    return res.data.image;
  },
};
