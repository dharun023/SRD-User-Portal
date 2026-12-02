import test from 'node:test';
import assert from 'node:assert/strict';

import { adminSubmissionPatchSchema } from '../src/lib/validation.js';
import { escapeCsvCell, buildCsvBuffer, buildExcelBuffer } from '../src/lib/export.js';
import {
  hashPassword,
  verifyPassword,
  createSessionToken,
  verifySessionToken,
} from '../src/lib/auth-core.js';

test('adminSubmissionPatchSchema rejects empty payloads and invalid statuses', () => {
  assert.equal(adminSubmissionPatchSchema.safeParse({}).success, false);
  assert.equal(
    adminSubmissionPatchSchema.safeParse({ status: 'ArbitraryStatus' }).success,
    false
  );
  assert.equal(
    adminSubmissionPatchSchema.safeParse({
      status: 'Verified',
      serviceName: 'Diagnostic Lab',
      slipNumber: 'SLP-402',
    }).success,
    true
  );
});

test('CSV and Excel exporters prevent formula injection and generate valid outputs', async () => {
  assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(escapeCsvCell('Normal, Note'), '"Normal, Note"');

  const sampleRows = [
    {
      reference_number: 'SRD-7K4M9P2X',
      created_at: '2026-11-30T10:00:00Z',
      full_name: 'Example Customer',
      age: 25,
      date_of_birth: null,
      gender: 'Male',
      mobile_number: '9876543210',
      service_name: 'Consultation',
      slip_number: '104',
      status: 'Verified',
      notes: '=HYPERLINK("bad")',
      staff_remarks: 'Slip clear',
      assigned_staff_username: 'admin',
    },
  ];

  const csv = buildCsvBuffer(sampleRows).toString('utf8');
  assert.match(csv, /SRD-7K4M9P2X/);
  assert.match(csv, /'=HYPERLINK/);

  const xlsxBuf = await buildExcelBuffer(sampleRows);
  assert.ok(Buffer.isBuffer(xlsxBuf));
  assert.ok(xlsxBuf.length > 500);
  assert.equal(xlsxBuf.subarray(0, 2).toString('ascii'), 'PK');
});

test('Password hashing and JWT session tokens round-trip securely', async () => {
  const hash = await hashPassword('StrongStaffPass!2026');
  assert.notEqual(hash, 'StrongStaffPass!2026');
  assert.equal(await verifyPassword('StrongStaffPass!2026', hash), true);
  assert.equal(await verifyPassword('WrongPassword', hash), false);

  const token = await createSessionToken({
    id: '11111111-1111-4111-8111-111111111111',
    username: 'staff1',
    role: 'Staff',
    full_name: 'Desk Staff',
  });

  const decoded = await verifySessionToken(token);
  assert.equal(decoded.id, '11111111-1111-4111-8111-111111111111');
  assert.equal(decoded.username, 'staff1');
  assert.equal(decoded.role, 'Staff');

  const tampered = `${token.slice(0, -4)}xxxx`;
  assert.equal(await verifySessionToken(tampered), null);
});
