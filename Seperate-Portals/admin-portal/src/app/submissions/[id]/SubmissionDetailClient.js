'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Maximize2,
  X,
  Save,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Trash2,
  ShieldCheck,
  Loader2,
  Clock,
} from 'lucide-react';
import StatusBadge from '@/components/StatusBadge.js';

const STATUSES = [
  'New',
  'Verified',
  'In Progress',
  'Completed',
  'Issue / Needs Attention',
];

const GENDERS = ['Male', 'Female', 'Other'];

export default function SubmissionDetailClient({ submissionId, currentUser }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [submission, setSubmission] = useState(null);
  const [files, setFiles] = useState([]);
  const [ocrResults, setOcrResults] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [staffOptions, setStaffOptions] = useState([]);

  // Editable form state
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('Male');
  const [mobileNumber, setMobileNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [slipNumber, setSlipNumber] = useState('');
  const [status, setStatus] = useState('New');
  const [staffRemarks, setStaffRemarks] = useState('');
  const [assignedStaffId, setAssignedStaffId] = useState('');

  // Viewer controls
  const [selectedFileIdx, setSelectedFileIdx] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  // Action states
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState('');
  const [runningOcr, setRunningOcr] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/submissions/${submissionId}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load submission.');
      }

      const sub = data.submission;
      setSubmission(sub);
      setFiles(data.files || []);
      setOcrResults(data.ocrResults || []);
      setAuditLogs(data.auditLogs || []);
      setStaffOptions(data.staffOptions || []);

      setFullName(sub.full_name || '');
      setAge(sub.age !== null && sub.age !== undefined ? String(sub.age) : '');
      setDateOfBirth(
        sub.date_of_birth
          ? new Date(sub.date_of_birth).toISOString().slice(0, 10)
          : ''
      );
      setGender(sub.gender || 'Male');
      setMobileNumber(sub.mobile_number || '');
      setNotes(sub.notes || '');
      setServiceName(sub.service_name || '');
      setSlipNumber(sub.slip_number || '');
      setStatus(sub.status || 'New');
      setStaffRemarks(sub.staff_remarks || '');
      setAssignedStaffId(sub.assigned_staff_id || '');
    } catch (err) {
      setError(err.message || 'Unable to load submission.');
    } finally {
      setLoading(false);
    }
  }, [submissionId]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/submissions/${submissionId}`, { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to load submission.');
        }
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        const sub = data.submission;
        setSubmission(sub);
        setFiles(data.files || []);
        setOcrResults(data.ocrResults || []);
        setAuditLogs(data.auditLogs || []);
        setStaffOptions(data.staffOptions || []);

        setFullName(sub.full_name || '');
        setAge(sub.age !== null && sub.age !== undefined ? String(sub.age) : '');
        setDateOfBirth(
          sub.date_of_birth
            ? new Date(sub.date_of_birth).toISOString().slice(0, 10)
            : ''
        );
        setGender(sub.gender || 'Male');
        setMobileNumber(sub.mobile_number || '');
        setNotes(sub.notes || '');
        setServiceName(sub.service_name || '');
        setSlipNumber(sub.slip_number || '');
        setStatus(sub.status || 'New');
        setStaffRemarks(sub.staff_remarks || '');
        setAssignedStaffId(sub.assigned_staff_id || '');
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Unable to load submission.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [submissionId]);

  async function saveChanges(overrideStatus = null) {
    setSaving(true);
    setSaveSuccess('');
    setError('');
    try {
      const payload = {
        fullName: fullName.trim(),
        age: age === '' ? null : Number(age),
        dateOfBirth: dateOfBirth || null,
        gender,
        mobileNumber: mobileNumber.trim(),
        notes: notes.trim(),
        serviceName: serviceName.trim(),
        slipNumber: slipNumber.trim(),
        status: overrideStatus || status,
        staffRemarks: staffRemarks.trim(),
        assignedStaffId: assignedStaffId || null,
      };

      const res = await fetch(`/api/admin/submissions/${submissionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save changes.');
      }

      if (overrideStatus) {
        setStatus(overrideStatus);
      }
      setSaveSuccess('Changes saved and logged.');
      await loadDetail();
    } catch (err) {
      setError(err.message || 'Could not update submission.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRunOcr() {
    setRunningOcr(true);
    setError('');
    try {
      const currentFile = files[selectedFileIdx] || files[0];
      const res = await fetch(`/api/admin/submissions/${submissionId}/ocr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileId: currentFile?.id || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'OCR extraction failed.');
      }
      await loadDetail();
    } catch (err) {
      setError(err.message || 'OCR extraction failed.');
    } finally {
      setRunningOcr(false);
    }
  }

  async function handleApplyOcr(ocr) {
    const ext = ocr.extracted_data || {};
    if (ext.possibleName && !fullName) setFullName(ext.possibleName);
    if (ext.possibleSlipNumber && !slipNumber) setSlipNumber(ext.possibleSlipNumber);
    if (ext.possibleServiceName && !serviceName) setServiceName(ext.possibleServiceName);

    await fetch(`/api/admin/submissions/${submissionId}/ocr`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ocrResultId: ocr.id, reviewStatus: 'applied' }),
    });
    await loadDetail();
  }

  async function handleArchive() {
    if (
      !window.confirm(
        `Archive submission ${submission?.reference_number}? Archived records are hidden from active queues.`
      )
    ) {
      return;
    }

    setArchiving(true);
    try {
      const res = await fetch(`/api/admin/submissions/${submissionId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to archive submission.');
      }
      router.push('/dashboard');
      router.refresh();
    } catch (err) {
      setError(err.message || 'Could not archive submission.');
      setArchiving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Loading submission record...
      </div>
    );
  }

  if (!submission) {
    return (
      <div className="space-y-4">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back to dashboard
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-medium text-rose-800">
          {error || 'Submission not found.'}
        </div>
      </div>
    );
  }

  const safeFileIdx =
    selectedFileIdx >= 0 && selectedFileIdx < files.length ? selectedFileIdx : 0;
  const activeFile = files[safeFileIdx];
  const imageViewerSrc =
    activeFile?.viewerUrl || `/api/admin/submissions/${submissionId}/image`;

  return (
    <div className="space-y-6">
      {/* Top breadcrumb & quick status header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/dashboard"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to submissions
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-bold tracking-tight text-slate-900">
              {submission.reference_number}
            </h1>
            <StatusBadge status={submission.status} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Submitted {new Date(submission.created_at).toLocaleString()} · Consent accepted
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => saveChanges('Verified')}
            className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
          >
            Mark Verified
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => saveChanges('In Progress')}
            className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
          >
            In Progress
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => saveChanges('Completed')}
            className="rounded-xl border border-teal-300 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
          >
            Completed
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => saveChanges('Issue / Needs Attention')}
            className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
          >
            Flag Issue
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {saveSuccess && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{saveSuccess}</span>
        </div>
      )}

      {/* Main 2-column workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Protected Slip Image Viewer + OCR */}
        <div className="space-y-5 lg:col-span-6">
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Protected Slip Viewer
                  {files.length > 1 ? ` (${safeFileIdx + 1} of ${files.length})` : ''}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Original slips preserved · Authenticated staff access only
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
                  title="Zoom out"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="min-w-[42px] text-center text-xs font-semibold text-slate-700">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
                  title="Zoom in"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
                  title="Rotate 90°"
                >
                  <RotateCw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreenOpen(true)}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
                  title="Full size view"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex max-h-[520px] min-h-[320px] items-center justify-center overflow-auto bg-slate-900/95 p-4">
              {activeFile ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={imageViewerSrc}
                  alt={`Service slip ${safeFileIdx + 1} for ${submission.reference_number}`}
                  style={{
                    transform: `scale(${zoom}) rotate(${rotation}deg)`,
                    transformOrigin: 'center center',
                  }}
                  className="max-h-[460px] rounded-lg object-contain transition-transform duration-150"
                />
              ) : (
                <p className="text-sm text-slate-400">No slip image uploaded.</p>
              )}
            </div>

            {files.length > 1 && (
              <div className="flex gap-2 overflow-x-auto border-t border-slate-200 bg-slate-100/80 px-4 py-2.5">
                {files.map((file, idx) => {
                  const isSelected = idx === safeFileIdx;
                  return (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => {
                        setSelectedFileIdx(idx);
                        setZoom(1);
                        setRotation(0);
                      }}
                      className={`group relative shrink-0 overflow-hidden rounded-xl border-2 transition ${
                        isSelected
                          ? 'border-teal-600 ring-2 ring-teal-600/20'
                          : 'border-slate-300 opacity-80 hover:opacity-100'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={file.viewerUrl}
                        alt={`Slip thumbnail ${idx + 1}`}
                        className="h-14 w-14 object-cover"
                      />
                      <span className="absolute bottom-0.5 right-0.5 rounded bg-slate-900/80 px-1 text-[10px] font-bold text-white">
                        {idx + 1}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {activeFile && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
                <span className="truncate font-medium">{activeFile.original_filename}</span>
                <span>
                  {activeFile.mime_type} · {(activeFile.file_size_bytes / 1024).toFixed(0)} KB
                </span>
              </div>
            )}
          </section>

          {/* Optional OCR Assistant */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Sparkles className="h-4 w-4 text-teal-700" />
                  OCR Assistant (Optional)
                </h3>
                <p className="text-xs text-slate-500">
                  Extracts candidate text from the selected slip image for manual review.
                </p>
              </div>
              <button
                type="button"
                disabled={runningOcr || !activeFile}
                onClick={handleRunOcr}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                {runningOcr ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-teal-700" />
                )}
                Run OCR Assist
              </button>
            </div>

            {ocrResults.length > 0 && (
              <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                {ocrResults.slice(0, 2).map((ocr) => (
                  <div
                    key={ocr.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="font-semibold text-slate-800">
                        Confidence: {ocr.confidence_score}% · Status: {ocr.review_status}
                      </span>
                      {ocr.review_status !== 'applied' && (
                        <button
                          type="button"
                          onClick={() => handleApplyOcr(ocr)}
                          className="font-semibold text-teal-700 hover:underline"
                        >
                          Apply empty fields
                        </button>
                      )}
                    </div>
                    {ocr.extracted_data?.note && (
                      <p className="text-slate-600">{ocr.extracted_data.note}</p>
                    )}
                    {ocr.extracted_data?.rawText && (
                      <pre className="mt-1.5 max-h-28 overflow-auto rounded-lg bg-white p-2 font-mono text-[11px] text-slate-700">
                        {ocr.extracted_data.rawText}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right: Verification & Edit Form */}
        <div className="space-y-5 lg:col-span-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveChanges();
            }}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Customer & Service Verification
              </h2>
              <ShieldCheck className="h-5 w-5 text-teal-700" />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Full name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Age
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="Optional if DOB set"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Date of birth
                </label>
                <input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Gender
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                >
                  {GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Mobile number
                </label>
                <input
                  type="tel"
                  required
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Customer notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2 border-t border-slate-100 pt-3">
                <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Office Processing
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Service name
                </label>
                <input
                  type="text"
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  placeholder="e.g. Lab Test / OPD Consultation"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Slip number
                </label>
                <input
                  type="text"
                  value={slipNumber}
                  onChange={(e) => setSlipNumber(e.target.value)}
                  placeholder="Printed slip ID"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Workflow status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold focus:border-teal-600 focus:outline-none"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Assigned staff
                </label>
                <select
                  value={assignedStaffId}
                  onChange={(e) => setAssignedStaffId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                >
                  <option value="">Unassigned</option>
                  {staffOptions.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.full_name || st.username} ({st.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Staff remarks
                </label>
                <textarea
                  rows={3}
                  value={staffRemarks}
                  onChange={(e) => setStaffRemarks(e.target.value)}
                  placeholder="Verification observations, missing slip info, call status..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              {currentUser?.role === 'Admin' ? (
                <button
                  type="button"
                  disabled={archiving}
                  onClick={handleArchive}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Archive record
                </button>
              ) : (
                <span />
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-2xs hover:bg-slate-800 disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save changes
              </button>
            </div>
          </form>

          {/* Audit Timeline for this record */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Clock className="h-4 w-4 text-slate-500" />
              Record Audit History
            </h3>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-slate-500">No audit events recorded yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {auditLogs.map((log) => (
                  <li
                    key={log.id}
                    className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2 text-xs last:border-0 last:pb-0"
                  >
                    <div>
                      <p className="font-semibold text-slate-800">{log.action}</p>
                      <p className="text-slate-500">
                        {log.staff_username ? `@${log.staff_username}` : 'Public customer'}
                      </p>
                    </div>
                    <span className="shrink-0 text-slate-400">
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Fullscreen Slip Lightbox */}
      {fullscreenOpen && activeFile && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 p-4">
          <div className="flex items-center justify-between text-white">
            <span className="font-mono text-sm font-bold">
              {submission.reference_number} — Slip {safeFileIdx + 1} of {files.length}
            </span>
            <div className="flex items-center gap-2">
              {files.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedFileIdx((idx) => (idx - 1 + files.length) % files.length)
                    }
                    className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-700"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedFileIdx((idx) => (idx + 1) % files.length)}
                    className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-700"
                  >
                    Next
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold hover:bg-slate-700"
              >
                Rotate
              </button>
              <button
                type="button"
                onClick={() => setFullscreenOpen(false)}
                className="rounded-lg bg-slate-800 p-2 hover:bg-slate-700"
                aria-label="Close fullscreen"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
          <div className="flex flex-1 items-center justify-center overflow-auto p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageViewerSrc}
              alt="Full size slip"
              style={{ transform: `rotate(${rotation}deg)` }}
              className="max-h-full max-w-full object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
