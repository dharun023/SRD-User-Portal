import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { getUploadLimits } from './validation.js';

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

export function resolveStorageProvider() {
  const driver = (process.env.STORAGE_DRIVER || 'auto').toLowerCase();
  if (driver === 'cloudinary') {
    if (!isCloudinaryConfigured()) {
      throw new Error(
        'STORAGE_DRIVER is set to cloudinary, but CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, or CLOUDINARY_API_SECRET is missing.'
      );
    }
    return 'cloudinary';
  }
  if (driver === 'local') {
    return 'local';
  }
  if (isCloudinaryConfigured()) {
    return 'cloudinary';
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Cloudinary credentials must be configured in production so customer slips are stored in private authenticated storage.'
    );
  }
  return 'local';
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

export function detectImageMimeFromBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export function createSignedUploadAuthorization({ uploadToken }) {
  const provider = resolveStorageProvider();
  const folder = process.env.CLOUDINARY_UPLOAD_FOLDER || 'srd-slips';
  const uniqueSuffix = crypto.randomBytes(12).toString('hex');
  const publicId = `${folder}/slip_${Date.now()}_${uniqueSuffix}`;

  if (provider === 'cloudinary') {
    const cld = getConfiguredCloudinary();
    const timestamp = Math.floor(Date.now() / 1000);
    const paramsToSign = {
      allowed_formats: 'jpg,png,webp',
      public_id: publicId,
      timestamp,
      type: 'authenticated',
    };

    const signature = cld.utils.api_sign_request(
      paramsToSign,
      process.env.CLOUDINARY_API_SECRET
    );

    return {
      provider: 'cloudinary',
      storageAssetId: publicId,
      uploadUrl: `https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload`,
      formFields: {
        api_key: process.env.CLOUDINARY_API_KEY,
        timestamp: String(timestamp),
        signature,
        public_id: publicId,
        type: 'authenticated',
        allowed_formats: 'jpg,png,webp',
      },
    };
  }

  const localAssetId = `local_${Date.now()}_${uniqueSuffix}`;
  return {
    provider: 'local',
    storageAssetId: localAssetId,
    uploadUrl: '/api/public/uploads/local',
    formFields: {
      uploadToken,
      storageAssetId: localAssetId,
    },
  };
}

function resolveLocalFilePath(storageAssetId) {
  const safeName = path.basename(storageAssetId).replace(/[^a-zA-Z0-9._-]/g, '');
  if (!safeName || safeName !== storageAssetId) {
    throw new Error('Invalid local storage asset identifier');
  }
  return path.join(getLocalStorageRoot(), safeName);
}

export async function saveLocalProtectedFile(storageAssetId, buffer) {
  const detectedMime = detectImageMimeFromBuffer(buffer);
  if (!detectedMime) {
    throw new Error('Uploaded file failed binary image signature verification (JPG, PNG, or WebP required).');
  }

  const limits = getUploadLimits();
  if (buffer.length > limits.maxFileSizeBytes) {
    throw new Error(`Uploaded file exceeds ${limits.maxFileSizeMb} MB limit.`);
  }

  await fs.mkdir(getLocalStorageRoot(), { recursive: true });
  const targetPath = resolveLocalFilePath(storageAssetId);
  await fs.writeFile(targetPath, buffer);
  return {
    detectedMime,
    fileSizeBytes: buffer.length,
  };
}

export async function verifyStoredAsset(storageAssetId, provider) {
  const limits = getUploadLimits();

  if (provider === 'cloudinary') {
    const cld = getConfiguredCloudinary();
    let resource;
    try {
      resource = await cld.api.resource(storageAssetId, {
        type: 'authenticated',
        resource_type: 'image',
      });
    } catch {
      throw new Error('Slip image was not found in authenticated storage. Please re-upload.');
    }

    const format = String(resource.format || '').toLowerCase();
    const mimeMap = {
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
    };

    const mimeType = mimeMap[format];
    if (!mimeType) {
      await destroyStoredAsset(storageAssetId, 'cloudinary').catch(() => {});
      throw new Error('Uploaded file format is not permitted. Only JPG, PNG, or WebP allowed.');
    }

    if (resource.bytes > limits.maxFileSizeBytes) {
      await destroyStoredAsset(storageAssetId, 'cloudinary').catch(() => {});
      throw new Error(`Uploaded image exceeds ${limits.maxFileSizeMb} MB limit.`);
    }

    if (
      (resource.width && resource.width > limits.maxWidth) ||
      (resource.height && resource.height > limits.maxHeight)
    ) {
      await destroyStoredAsset(storageAssetId, 'cloudinary').catch(() => {});
      throw new Error(`Image dimensions exceed ${limits.maxWidth}x${limits.maxHeight}px.`);
    }

    return {
      mimeType,
      fileSizeBytes: resource.bytes,
      width: resource.width || null,
      height: resource.height || null,
    };
  }

  const filePath = resolveLocalFilePath(storageAssetId);
  let buffer;
  try {
    buffer = await fs.readFile(filePath);
  } catch {
    throw new Error('Uploaded slip image not found. Please capture or upload your slip again.');
  }

  const detectedMime = detectImageMimeFromBuffer(buffer);
  if (!detectedMime) {
    await fs.unlink(filePath).catch(() => {});
    throw new Error('Invalid image file signature.');
  }

  if (buffer.length > limits.maxFileSizeBytes) {
    await fs.unlink(filePath).catch(() => {});
    throw new Error(`Uploaded image exceeds ${limits.maxFileSizeMb} MB limit.`);
  }

  return {
    mimeType: detectedMime,
    fileSizeBytes: buffer.length,
    width: null,
    height: null,
  };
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
