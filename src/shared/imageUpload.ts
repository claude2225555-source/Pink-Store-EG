import { doc, serverTimestamp, setDoc, type Firestore } from 'firebase/firestore';
import type { StoreSettings } from './types';

/**
 * Zero-setup direct image upload:
 * - Default (NO external account, NO Visa card): compresses the photo right on the
 *   phone/computer to a crisp WebP (JPEG fallback) and stores it in Firestore
 *   `productMedia/{id}`, served at `/api/media/{id}` with immutable edge caching.
 * - Optional power-user mode: if Cloudinary Cloud Name & Unsigned Preset are configured
 *   in Banners & Storefront, uploads directly to Cloudinary instead.
 */

const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const TARGET_MAX_BINARY_BYTES = 520 * 1024; // ~693 KB base64 (safely under 1 MiB Firestore limit)
const HARD_MAX_BINARY_BYTES = 660 * 1024; // ~880 KB base64

export function optimizeCloudinaryUrl(rawUrl: string): string {
  if (!rawUrl || !rawUrl.startsWith('https://res.cloudinary.com/')) {
    return rawUrl;
  }
  const marker = '/image/upload/';
  const idx = rawUrl.indexOf(marker);
  if (idx === -1) return rawUrl;
  const after = rawUrl.slice(idx + marker.length);
  if (after.startsWith('f_auto,q_auto/')) return rawUrl;
  return `${rawUrl.slice(0, idx + marker.length)}f_auto,q_auto/${after}`;
}

export async function uploadImageToCloudinary(params: {
  file: File;
  cloudName: string;
  uploadPreset: string;
  folder?: string;
}): Promise<string> {
  const { file, cloudName, uploadPreset, folder = 'pink-store-eg' } = params;
  const cleanCloud = cloudName.trim();
  const cleanPreset = uploadPreset.trim();

  if (!cleanCloud || !cleanPreset) {
    throw new Error('CLOUDINARY_NOT_CONFIGURED');
  }
  if (!file.type.startsWith('image/')) {
    throw new Error('INVALID_IMAGE_TYPE');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('IMAGE_TOO_LARGE');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', cleanPreset);
  formData.append('folder', folder);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cleanCloud)}/image/upload`,
    {
      method: 'POST',
      body: formData,
    },
  );

  const data = (await res.json()) as { secure_url?: string; error?: { message?: string } };
  if (!res.ok || !data.secure_url) {
    throw new Error(data.error?.message || `Cloudinary upload failed (${res.status})`);
  }

  return optimizeCloudinaryUrl(data.secure_url);
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image file.'));
    };
    img.src = objectUrl;
  });
}

function canvasToDataUrl(
  canvas: HTMLCanvasElement,
  mimeType: 'image/webp' | 'image/jpeg',
  quality: number,
): { contentType: 'image/webp' | 'image/jpeg'; dataUrl: string } {
  const webpUrl = canvas.toDataURL(mimeType, quality);
  if (mimeType === 'image/webp' && webpUrl.startsWith('data:image/webp;base64,')) {
    return { contentType: 'image/webp', dataUrl: webpUrl };
  }
  return {
    contentType: 'image/jpeg',
    dataUrl: canvas.toDataURL('image/jpeg', quality),
  };
}

function estimateBase64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export interface CompressedImage {
  contentType: 'image/webp' | 'image/jpeg';
  dataBase64: string;
  sizeBytes: number;
}

export async function compressImageToBase64(file: File): Promise<CompressedImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('INVALID_IMAGE_TYPE');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('IMAGE_TOO_LARGE');
  }

  const img = await loadImageElement(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  if (!srcWidth || !srcHeight) {
    throw new Error('Invalid image dimensions.');
  }

  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 1200, quality: 0.82 },
    { maxDim: 1200, quality: 0.7 },
    { maxDim: 1000, quality: 0.68 },
    { maxDim: 900, quality: 0.58 },
    { maxDim: 760, quality: 0.52 },
  ];

  let best: CompressedImage | null = null;

  for (const { maxDim, quality } of attempts) {
    const scale = Math.min(1, maxDim / Math.max(srcWidth, srcHeight));
    const width = Math.max(1, Math.round(srcWidth * scale));
    const height = Math.max(1, Math.round(srcHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas is unavailable in this browser.');
    }

    // Fill soft white backing so transparent PNGs convert cleanly to JPEG if needed
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const { contentType, dataUrl } = canvasToDataUrl(canvas, 'image/webp', quality);
    const commaIdx = dataUrl.indexOf(',');
    const dataBase64 = commaIdx === -1 ? '' : dataUrl.slice(commaIdx + 1);
    const sizeBytes = estimateBase64Bytes(dataBase64);

    if (dataBase64.length >= 16) {
      const candidate: CompressedImage = { contentType, dataBase64, sizeBytes };
      best = candidate;
      if (sizeBytes <= TARGET_MAX_BINARY_BYTES) {
        return candidate;
      }
    }
  }

  if (best && best.sizeBytes <= HARD_MAX_BINARY_BYTES) {
    return best;
  }
  throw new Error('IMAGE_TOO_COMPLEX');
}

function generateMediaId(): string {
  const bytes = new Uint8Array(6);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `med_${Date.now()}_${hex}`;
}

export async function uploadStoreImage(params: {
  file: File;
  db: Firestore;
  uploadedBy: string;
  storeSettings?: Partial<Pick<StoreSettings, 'cloudinaryCloudName' | 'cloudinaryUploadPreset'>> | null;
  folder?: string;
}): Promise<string> {
  const { file, db, uploadedBy, storeSettings, folder = 'pink-store-eg' } = params;
  const cloudName = storeSettings?.cloudinaryCloudName?.trim() || '';
  const uploadPreset = storeSettings?.cloudinaryUploadPreset?.trim() || '';

  // Optional Cloudinary mode if explicitly configured by the store owner
  if (cloudName && uploadPreset) {
    try {
      return await uploadImageToCloudinary({ file, cloudName, uploadPreset, folder });
    } catch {
      // Fall through to built-in direct upload if Cloudinary keys are mistyped/unavailable
    }
  }

  // Built-in zero-setup direct upload (compresses on device and saves straight to Firestore)
  const compressed = await compressImageToBase64(file);
  const mediaId = generateMediaId();
  await setDoc(doc(db, 'productMedia', mediaId), {
    contentType: compressed.contentType,
    dataBase64: compressed.dataBase64,
    sizeBytes: compressed.sizeBytes,
    uploadedBy,
    createdAt: serverTimestamp(),
  });
  return `/api/media/${mediaId}`;
}

export function formatUploadError(err: unknown, lang: 'en' | 'ar'): string {
  const msg = err instanceof Error ? err.message : String(err || '');
  if (msg === 'INVALID_IMAGE_TYPE') {
    return lang === 'ar' ? 'اختاري ملف صورة صحيح (JPG / PNG / WebP).' : 'Please select a valid image file (JPG / PNG / WebP).';
  }
  if (msg === 'IMAGE_TOO_LARGE') {
    return lang === 'ar' ? 'حجم الصورة كبير جداً (الحد الأقصى 15 ميجا).' : 'Image file is too large (max 15MB).';
  }
  if (msg === 'IMAGE_TOO_COMPLEX') {
    return lang === 'ar' ? 'الصورة كبيرة جداً بعد الضغط، جربي صورة أوضح/أصغر.' : 'Image remained too large after compression. Try a smaller image.';
  }
  if (msg.toLowerCase().includes('permission')) {
    return lang === 'ar'
      ? 'لا توجد صلاحية لرفع الصور بهذا الحساب.'
      : 'This account does not have permission to upload images.';
  }
  return lang === 'ar'
    ? `حصل خطأ أثناء رفع الصورة: ${msg || 'جربي مرة تانية.'}`
    : `Upload failed: ${msg || 'Please try again.'}`;
}
