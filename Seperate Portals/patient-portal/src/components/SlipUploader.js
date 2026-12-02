'use client';

import { useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  CheckCircle2,
  Trash2,
  AlertCircle,
  Loader2,
} from 'lucide-react';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_MB = 8;
const DEFAULT_MAX_FILES = 5;

function readImageDimensions(file) {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      resolve({
        previewUrl: objectUrl,
        width: img.naturalWidth || null,
        height: img.naturalHeight || null,
      });
    };
    img.onerror = () => {
      resolve({ previewUrl: objectUrl, width: null, height: null });
    };
    img.src = objectUrl;
  });
}

export default function SlipUploader({
  value = [],
  onChange,
  onUploadingChange,
  maxFiles = DEFAULT_MAX_FILES,
  disabled = false,
}) {
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [error, setError] = useState('');

  const items = Array.isArray(value) ? value : [];
  const uploading = uploadingCount > 0;
  const remainingSlots = Math.max(0, maxFiles - items.length);

  function setBusy(delta) {
    setUploadingCount((prev) => {
      const next = Math.max(0, prev + delta);
      onUploadingChange?.(next > 0);
      return next;
    });
  }

  async function uploadSingleFile(file) {
    if (!ALLOWED_TYPES.includes(file.type)) {
      throw new Error(`"${file.name || 'File'}" is not JPG, PNG, or WebP.`);
    }

    if (file.size > MAX_MB * 1024 * 1024) {
      throw new Error(`"${file.name || 'Image'}" exceeds ${MAX_MB} MB.`);
    }

    const { previewUrl, width, height } = await readImageDimensions(file);

    try {
      const signRes = await fetch('/api/public/uploads/sign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: file.name || 'slip.jpg',
          mimeType: file.type,
          fileSizeBytes: file.size,
          width,
          height,
        }),
      });

      const signData = await signRes.json();
      if (!signRes.ok) {
        throw new Error(signData.error || 'Could not authorize slip upload.');
      }

      const formData = new FormData();
      for (const [fieldKey, fieldVal] of Object.entries(signData.formFields || {})) {
        formData.append(fieldKey, fieldVal);
      }
      formData.append('file', file);

      const uploadRes = await fetch(signData.uploadUrl, {
        method: 'POST',
        body: formData,
      });

      const uploadJson = await uploadRes.json().catch(() => ({}));
      if (!uploadRes.ok) {
        throw new Error(
          uploadJson?.error?.message ||
            uploadJson?.error ||
            'Upload failed. Please check your connection and try again.'
        );
      }

      return {
        slipAssetId: signData.slipAssetId,
        uploadToken: signData.uploadToken,
        filename: file.name || 'slip-photo',
        fileSizeBytes: file.size,
        previewUrl,
      };
    } catch (err) {
      URL.revokeObjectURL(previewUrl);
      throw err;
    }
  }

  async function handleFilesSelected(event) {
    const selectedFiles = Array.from(event.target.files || []);
    event.target.value = '';
    if (selectedFiles.length === 0) return;

    setError('');

    if (remainingSlots <= 0) {
      setError(`You can upload up to ${maxFiles} slip images per submission.`);
      return;
    }

    let filesToProcess = selectedFiles;
    if (selectedFiles.length > remainingSlots) {
      filesToProcess = selectedFiles.slice(0, remainingSlots);
      setError(
        `Only ${remainingSlots} more image(s) allowed (maximum ${maxFiles} per submission).`
      );
    }

    setBusy(filesToProcess.length);
    const newlyUploaded = [];
    const errors = [];

    try {
      for (const file of filesToProcess) {
        try {
          const uploaded = await uploadSingleFile(file);
          newlyUploaded.push(uploaded);
        } catch (err) {
          errors.push(err.message || 'Failed to upload slip photo.');
        } finally {
          setBusy(-1);
        }
      }

      if (newlyUploaded.length > 0) {
        onChange([...items, ...newlyUploaded]);
      }
      if (errors.length > 0) {
        setError(errors[0]);
      }
    } catch (err) {
      setError(err.message || 'Failed to upload slip photo.');
    }
  }

  function handleRemove(index) {
    const target = items[index];
    if (target?.previewUrl) {
      URL.revokeObjectURL(target.previewUrl);
    }
    setError('');
    onChange(items.filter((_, idx) => idx !== index));
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-sm font-semibold text-slate-800">
          Photos of your service slip <span className="text-rose-600">*</span>
        </label>
        <span className="text-xs text-slate-500">
          {items.length}/{maxFiles} · JPG, PNG, WebP · Max {MAX_MB} MB each
        </span>
      </div>

      {/* Hidden native inputs: camera capture (single shot per tap) + multi-select gallery */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={handleFilesSelected}
        disabled={disabled || uploading || remainingSlots === 0}
        className="hidden"
        aria-label="Capture slip photo with camera"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        onChange={handleFilesSelected}
        disabled={disabled || uploading || remainingSlots === 0}
        className="hidden"
        aria-label="Upload slip images from gallery"
      />

      {/* Uploaded thumbnails list */}
      {items.length > 0 && (
        <div className="space-y-2">
          {items.map((item, index) => (
            <div
              key={item.slipAssetId}
              className="flex items-center gap-3 overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50/40 p-2.5"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.previewUrl}
                alt={`Uploaded service slip ${index + 1}`}
                className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 bg-white object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800 sm:text-sm">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Slip photo {index + 1}</span>
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-600">{item.filename}</p>
                <p className="text-[11px] text-slate-500">
                  {(item.fileSizeBytes / 1024).toFixed(0)} KB · Stored securely
                </p>
              </div>
              <button
                type="button"
                disabled={disabled || uploading}
                onClick={() => handleRemove(index)}
                aria-label={`Remove slip photo ${index + 1}`}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Capture / Add controls */}
      {remainingSlots > 0 && (
        <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-4 transition-colors">
          <p className="mb-3 text-center text-xs text-slate-600">
            {items.length === 0
              ? 'Take or upload clear photos of your paper slip (front/back or multiple pages).'
              : `You can add up to ${remainingSlots} more photo${remainingSlots > 1 ? 's' : ''}.`}
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => cameraInputRef.current?.click()}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 active:scale-[0.99] disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Camera className="h-4 w-4" />
              )}
              {items.length === 0 ? 'Capture photo' : 'Capture another'}
            </button>
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => galleryInputRef.current?.click()}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-100 active:scale-[0.99] disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ImagePlus className="h-4 w-4" />
              )}
              {items.length === 0 ? 'Upload image(s)' : 'Add from gallery'}
            </button>
          </div>
          {uploading && (
            <p className="mt-3 text-center text-xs font-medium text-teal-700">
              Encrypting and uploading {uploadingCount} slip image{uploadingCount > 1 ? 's' : ''}...
            </p>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
