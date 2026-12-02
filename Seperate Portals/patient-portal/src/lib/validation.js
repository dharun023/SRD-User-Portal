import { z } from 'zod';
import { normalizeMobileNumber } from './reference.js';

export const GENDERS = ['Male', 'Female', 'Other'];

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

export function getUploadLimits() {
  const maxMb = Number(process.env.MAX_SLIP_FILE_SIZE_MB || 8);
  const maxWidth = Number(process.env.MAX_SLIP_IMAGE_WIDTH || 6000);
  const maxHeight = Number(process.env.MAX_SLIP_IMAGE_HEIGHT || 6000);
  const maxFiles = Number(process.env.MAX_SLIP_FILES_PER_SUBMISSION || 5);
  return {
    maxFileSizeBytes: Math.max(1, maxMb) * 1024 * 1024,
    maxFileSizeMb: Math.max(1, maxMb),
    maxWidth,
    maxHeight,
    maxFilesPerSubmission: Math.max(1, Math.min(20, maxFiles)),
  };
}

export const uploadSignSchema = z.object({
  filename: z
    .string()
    .trim()
    .min(1, 'Filename is required')
    .max(200, 'Filename is too long'),
  mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES, {
    error: 'Only JPG, PNG, or WebP images are allowed.',
  }),
  fileSizeBytes: z
    .number()
    .int()
    .positive('File size must be greater than 0')
    .refine((size) => size <= getUploadLimits().maxFileSizeBytes, {
      message: `Image exceeds the maximum allowed size of ${getUploadLimits().maxFileSizeMb} MB.`,
    }),
  width: z.number().int().positive().optional().nullable(),
  height: z.number().int().positive().optional().nullable(),
});

const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth must be in YYYY-MM-DD format')
  .refine((val) => {
    const parsed = new Date(`${val}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return false;
    const minDate = new Date('1900-01-01T00:00:00Z');
    const now = new Date();
    return parsed >= minDate && parsed <= now;
  }, 'Date of birth must be a valid past date');

const slipFileItemSchema = z.object({
  slipAssetId: z
    .string()
    .trim()
    .min(4, 'Invalid slip image reference.')
    .max(300),
  uploadToken: z
    .string()
    .trim()
    .min(16, 'Upload authorization token is missing.')
    .max(128),
});

export const publicSubmissionSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Please enter your full name (at least 2 characters).')
      .max(120, 'Full name must be 120 characters or fewer.'),
    age: z
      .union([
        z.number().int().min(0, 'Age cannot be negative').max(120, 'Please enter a valid age'),
        z.null(),
      ])
      .optional()
      .default(null),
    dateOfBirth: z
      .union([dateStringSchema, z.null()])
      .optional()
      .default(null),
    gender: z.enum(GENDERS, {
      error: 'Please select Male, Female, or Other.',
    }),
    mobileNumber: z
      .string()
      .trim()
      .min(7, 'Please enter a valid mobile number.')
      .max(24, 'Mobile number is too long.')
      .refine((val) => {
        const normalized = normalizeMobileNumber(val);
        return normalized.length >= 7 && normalized.length <= 15;
      }, 'Mobile number must contain between 7 and 15 digits.'),
    notes: z
      .string()
      .trim()
      .max(1000, 'Notes must be 1000 characters or fewer.')
      .optional()
      .default(''),
    slipFiles: z.array(slipFileItemSchema).optional(),
    slipAssetId: z.string().trim().min(4).max(300).optional(),
    uploadToken: z.string().trim().min(16).max(128).optional(),
    consentAccepted: z.literal(true, {
      error: 'Please confirm consent so office staff can process your request.',
    }),
  })
  .superRefine((data, ctx) => {
    const hasAge = data.age !== null && data.age !== undefined;
    const hasDob = Boolean(data.dateOfBirth);
    if (!hasAge && !hasDob) {
      ctx.addIssue({
        code: 'custom',
        path: ['age'],
        message: 'Please enter either your age or your date of birth.',
      });
    }

    const files =
      Array.isArray(data.slipFiles) && data.slipFiles.length > 0
        ? data.slipFiles
        : data.slipAssetId && data.uploadToken
          ? [{ slipAssetId: data.slipAssetId, uploadToken: data.uploadToken }]
          : [];

    if (files.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['slipFiles'],
        message: 'Please upload at least one photo of your service slip.',
      });
      return;
    }

    const { maxFilesPerSubmission } = getUploadLimits();
    if (files.length > maxFilesPerSubmission) {
      ctx.addIssue({
        code: 'custom',
        path: ['slipFiles'],
        message: `You can upload at most ${maxFilesPerSubmission} slip images per submission.`,
      });
      return;
    }

    const seenAssets = new Set();
    const seenTokens = new Set();
    for (const item of files) {
      if (seenAssets.has(item.slipAssetId) || seenTokens.has(item.uploadToken)) {
        ctx.addIssue({
          code: 'custom',
          path: ['slipFiles'],
          message: 'Duplicate slip upload entries detected.',
        });
        break;
      }
      seenAssets.add(item.slipAssetId);
      seenTokens.add(item.uploadToken);
    }
  })
  .transform((data) => {
    const slipFiles =
      Array.isArray(data.slipFiles) && data.slipFiles.length > 0
        ? data.slipFiles
        : [{ slipAssetId: data.slipAssetId, uploadToken: data.uploadToken }];
    const { slipAssetId: _a, uploadToken: _b, ...rest } = data;
    return {
      ...rest,
      slipFiles,
    };
  });
