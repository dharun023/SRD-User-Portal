import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs/promises';
import path from 'path';

function getLocalStorageRoot() {
  return process.env.LOCAL_STORAGE_DIR
    ? path.resolve(process.env.LOCAL_STORAGE_DIR)
    : path.resolve(process.cwd(), '..', '.local-storage', 'slips');
}

export function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function getConfiguredCloudinary() {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  return cloudinary;
}

function resolveLocalFilePath(storageAssetId) {
  const safeName = path.basename(storageAssetId).replace(/[^a-zA-Z0-9._-]/g, '');
  if (!safeName || safeName !== storageAssetId) {
    throw new Error('Invalid local storage asset identifier');
  }
  return path.join(getLocalStorageRoot(), safeName);
}

export function generateShortLivedSignedUrl(storageAssetId, mimeType) {
  const cld = getConfiguredCloudinary();
  const ttl = Math.max(30, Number(process.env.SIGNED_IMAGE_URL_TTL_SECONDS || 120));
  const expiresAt = Math.floor(Date.now() / 1000) + ttl;
  const format = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';

  const signedUrl = cld.utils.private_download_url(storageAssetId, format, {
    type: 'authenticated',
    resource_type: 'image',
    expires_at: expiresAt,
  });

  return { signedUrl, expiresAt: new Date(expiresAt * 1000).toISOString(), ttlSeconds: ttl };
}

export async function fetchProtectedImageBuffer(storageAssetId, provider, mimeType) {
  if (provider === 'cloudinary') {
    const { signedUrl } = generateShortLivedSignedUrl(storageAssetId, mimeType);
    const res = await fetch(signedUrl, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Failed to fetch protected slip image from storage (${res.status}).`);
    }
    const arrayBuffer = await res.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  const filePath = resolveLocalFilePath(storageAssetId);
  return fs.readFile(filePath);
}

export async function destroyStoredAsset(storageAssetId, provider) {
  if (!storageAssetId) return;
  if (provider === 'cloudinary') {
    const cld = getConfiguredCloudinary();
    await cld.uploader.destroy(storageAssetId, {
      type: 'authenticated',
      resource_type: 'image',
      invalidate: true,
    });
    return;
  }

  const filePath = resolveLocalFilePath(storageAssetId);
  await fs.unlink(filePath).catch(() => {});
}
