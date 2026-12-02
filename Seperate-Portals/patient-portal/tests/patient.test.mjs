import test from 'node:test';
import assert from 'node:assert/strict';

import { generateReferenceNumber, normalizeMobileNumber } from '../src/lib/reference.js';
import { publicSubmissionSchema, uploadSignSchema } from '../src/lib/validation.js';
import { detectImageMimeFromBuffer } from '../src/lib/cloudinary.js';
import { checkRateLimit } from '../src/lib/rate-limit.js';

test('generateReferenceNumber produces SRD-XXXXXXXX with unambiguous characters', () => {
  const seen = new Set();
  for (let i = 0; i < 50; i += 1) {
    const ref = generateReferenceNumber();
    assert.match(ref, /^SRD-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/);
    seen.add(ref);
  }
  assert.equal(seen.size, 50);
});

test('normalizeMobileNumber strips formatting and trunk zero cleanly', () => {
  assert.equal(normalizeMobileNumber('+91 98765-43210'), '919876543210');
  assert.equal(normalizeMobileNumber('09876543210'), '9876543210');
});

test('publicSubmissionSchema enforces age/DOB, consent, multi-file rules, and strips staff fields', () => {
  const multiFiles = publicSubmissionSchema.safeParse({
    fullName: 'Example Customer',
    age: 29,
    gender: 'Female',
    mobileNumber: '9876543210',
    slipFiles: [
      { slipAssetId: 'srd-slips/slip_1', uploadToken: 'a'.repeat(32) },
      { slipAssetId: 'srd-slips/slip_2', uploadToken: 'b'.repeat(32) },
    ],
    consentAccepted: true,
    status: 'Completed',
  });
  assert.equal(multiFiles.success, true);
  assert.equal(multiFiles.data.slipFiles.length, 2);
  assert.equal('status' in multiFiles.data, false);

  const missingConsent = publicSubmissionSchema.safeParse({
    fullName: 'Example Customer',
    age: 32,
    gender: 'Other',
    mobileNumber: '9876543210',
    slipFiles: [{ slipAssetId: 'srd-slips/slip_1', uploadToken: 'a'.repeat(32) }],
    consentAccepted: false,
  });
  assert.equal(missingConsent.success, false);
});

test('uploadSignSchema enforces image MIME types and size limits', () => {
  assert.equal(
    uploadSignSchema.safeParse({
      filename: 'slip.jpg',
      mimeType: 'image/jpeg',
      fileSizeBytes: 512_000,
    }).success,
    true
  );
  assert.equal(
    uploadSignSchema.safeParse({
      filename: 'payload.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 1024,
    }).success,
    false
  );
});

test('detectImageMimeFromBuffer validates magic bytes for JPEG, PNG, WebP', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const webp = Buffer.from('RIFF1234WEBP', 'ascii');
  assert.equal(detectImageMimeFromBuffer(jpeg), 'image/jpeg');
  assert.equal(detectImageMimeFromBuffer(png), 'image/png');
  assert.equal(detectImageMimeFromBuffer(webp), 'image/webp');
  assert.equal(detectImageMimeFromBuffer(Buffer.from('plain text')), null);
});

test('checkRateLimit enforces max requests per window', () => {
  const ip = `patient-ip-${Date.now()}`;
  assert.equal(checkRateLimit('unit', ip, 2, 60_000).allowed, true);
  assert.equal(checkRateLimit('unit', ip, 2, 60_000).allowed, true);
  assert.equal(checkRateLimit('unit', ip, 2, 60_000).allowed, false);
});
