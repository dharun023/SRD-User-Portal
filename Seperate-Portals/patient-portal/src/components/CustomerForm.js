'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ClipboardCheck,
} from 'lucide-react';
import SlipUploader from './SlipUploader.js';

const GENDERS = ['Male', 'Female', 'Other'];

export default function CustomerForm() {
  const router = useRouter();

  const [fullName, setFullName] = useState('');
  const [ageOrDobMode, setAgeOrDobMode] = useState('age'); // 'age' | 'dob'
  const [age, setAge] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [slipUploads, setSlipUploads] = useState([]);
  const [isUploadingSlips, setIsUploadingSlips] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [reviewMode, setReviewMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [duplicateRef, setDuplicateRef] = useState('');

  function validateClientFields() {
    if (fullName.trim().length < 2) {
      return 'Please enter your full name.';
    }
    if (ageOrDobMode === 'age') {
      const num = Number(age);
      if (age === '' || Number.isNaN(num) || !Number.isInteger(num) || num < 0 || num > 120) {
        return 'Please enter a valid age between 0 and 120.';
      }
    } else if (!dateOfBirth) {
      return 'Please enter your date of birth.';
    }
    if (!GENDERS.includes(gender)) {
      return 'Please select your gender.';
    }
    const digits = mobileNumber.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) {
      return 'Please enter a valid mobile number (7 to 15 digits).';
    }
    if (isUploadingSlips) {
      return 'Please wait for your slip image upload to finish.';
    }
    if (slipUploads.length === 0) {
      return 'Please capture or upload at least one clear photo of your service slip.';
    }
    if (!consentAccepted) {
      return 'Please accept the consent checkbox to continue.';
    }
    return '';
  }

  function handleReviewClick(e) {
    e.preventDefault();
    setError('');
    setDuplicateRef('');
    const validationError = validateClientFields();
    if (validationError) {
      setError(validationError);
      return;
    }
    setReviewMode(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleFinalSubmit() {
    if (submitting) return;
    setError('');
    setDuplicateRef('');
    setSubmitting(true);

    try {
      const payload = {
        fullName: fullName.trim(),
        age: ageOrDobMode === 'age' ? Number(age) : null,
        dateOfBirth: ageOrDobMode === 'dob' ? dateOfBirth : null,
        gender,
        mobileNumber: mobileNumber.trim(),
        notes: notes.trim(),
        slipFiles: slipUploads.map((item) => ({
          slipAssetId: item.slipAssetId,
          uploadToken: item.uploadToken,
        })),
        consentAccepted: true,
      };

      const res = await fetch('/api/public/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && data.referenceNumber) {
          setDuplicateRef(data.referenceNumber);
        }
        throw new Error(data.error || 'Could not submit your details.');
      }

      const params = new URLSearchParams({
        ref: data.referenceNumber,
        name: fullName.trim(),
      });
      router.push(`/confirmation?${params.toString()}`);
    } catch (err) {
      setError(err.message || 'Submission failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-6 sm:py-10">
      <div>
        
      </div>
      <header className="mb-6 text-center">
        <div className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3.5 py-1 text-xs font-semibold text-teal-800">
          
          <ShieldCheck className="h-4 w-4 text-teal-700" />
          SRD Service Desk · Secure Registration
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          SRD Customer Registration
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Please enter your details and upload a clear photo of your slip.
        </p>
      </header>

      <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-7">
        {!reviewMode ? (
          <form onSubmit={handleReviewClick} className="space-y-5" noValidate>
            <div>
              <label
                htmlFor="fullName"
                className="mb-1.5 block text-sm font-semibold text-slate-800"
              >
                Full name <span className="text-rose-600">*</span>
              </label>
              <input
                id="fullName"
                name="fullName"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
                className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor={ageOrDobMode === 'age' ? 'age' : 'dateOfBirth'}
                  className="text-sm font-semibold text-slate-800"
                >
                  Age or date of birth <span className="text-rose-600">*</span>
                </label>
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setAgeOrDobMode('age')}
                    className={`rounded-md px-2.5 py-1 transition ${
                      ageOrDobMode === 'age'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Age
                  </button>
                  <button
                    type="button"
                    onClick={() => setAgeOrDobMode('dob')}
                    className={`rounded-md px-2.5 py-1 transition ${
                      ageOrDobMode === 'dob'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Date of birth
                  </button>
                </div>
              </div>

              {ageOrDobMode === 'age' ? (
                <input
                  id="age"
                  name="age"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="Enter age in years"
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              ) : (
                <input
                  id="dateOfBirth"
                  name="dateOfBirth"
                  type="date"
                  max={new Date().toISOString().slice(0, 10)}
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              )}
            </div>

            <div>
              <span className="mb-1.5 block text-sm font-semibold text-slate-800">
                Gender <span className="text-rose-600">*</span>
              </span>
              <div className="grid grid-cols-3 gap-2.5">
                {GENDERS.map((option) => {
                  const selected = gender === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setGender(option)}
                      aria-pressed={selected}
                      className={`min-h-[48px] rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                        selected
                          ? 'border-teal-700 bg-teal-50 text-teal-900 ring-2 ring-teal-600/20'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="mobileNumber"
                className="mb-1.5 block text-sm font-semibold text-slate-800"
              >
                Mobile number <span className="text-rose-600">*</span>
              </label>
              <input
                id="mobileNumber"
                name="mobileNumber"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                placeholder="e.g. 9876543210"
                className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <SlipUploader
              value={slipUploads}
              onChange={setSlipUploads}
              onUploadingChange={setIsUploadingSlips}
            />

            <div>
              <label
                htmlFor="notes"
                className="mb-1.5 block text-sm font-semibold text-slate-800"
              >
                Additional notes <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <textarea
                id="notes"
                name="notes"
                rows={3}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Anything helpful for the office staff..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                className="mt-0.5 h-5 w-5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span className="text-xs leading-relaxed text-slate-700 sm:text-sm">
                I agree that my details and slip image may be used to process my service request.
              </span>
            </label>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.99]"
            >
              <span>Review submission</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
              <ClipboardCheck className="h-5 w-5 text-teal-700" />
              <div>
                <h2 className="text-lg font-bold text-slate-900">Review your details</h2>
                <p className="text-xs text-slate-500">
                  Please check that everything is correct before submitting.
                </p>
              </div>
            </div>

            <dl className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-slate-50/50 px-4">
              <div className="flex justify-between gap-4 py-3 text-sm">
                <dt className="text-slate-500">Full name</dt>
                <dd className="text-right font-semibold text-slate-900">{fullName}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3 text-sm">
                <dt className="text-slate-500">
                  {ageOrDobMode === 'age' ? 'Age' : 'Date of birth'}
                </dt>
                <dd className="text-right font-semibold text-slate-900">
                  {ageOrDobMode === 'age' ? `${age} years` : dateOfBirth}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3 text-sm">
                <dt className="text-slate-500">Gender</dt>
                <dd className="text-right font-semibold text-slate-900">{gender}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3 text-sm">
                <dt className="text-slate-500">Mobile number</dt>
                <dd className="text-right font-semibold text-slate-900">{mobileNumber}</dd>
              </div>
              {notes.trim() && (
                <div className="py-3 text-sm">
                  <dt className="mb-1 text-slate-500">Additional notes</dt>
                  <dd className="text-slate-800">{notes.trim()}</dd>
                </div>
              )}
            </dl>

            {slipUploads.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-slate-200 p-3">
                <p className="text-xs font-semibold text-slate-800">
                  {slipUploads.length} slip photo{slipUploads.length > 1 ? 's' : ''} attached
                </p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {slipUploads.map((item, idx) => (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      key={item.slipAssetId}
                      src={item.previewUrl}
                      alt={`Slip preview ${idx + 1}`}
                      className="h-16 w-full rounded-xl border border-slate-200 object-cover"
                    />
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
                {duplicateRef && (
                  <Link
                    href={`/confirmation?ref=${encodeURIComponent(duplicateRef)}&name=${encodeURIComponent(fullName)}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-teal-800 underline"
                  >
                    View confirmation {duplicateRef} →
                  </Link>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setError('');
                  setReviewMode(false);
                }}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
              >
                <ArrowLeft className="h-4 w-4" />
                Edit details
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleFinalSubmit}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Confirm & submit
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      <footer className="mt-6 text-center text-xs text-slate-500">
        No account or login needed · Your slip is uploaded securely
      </footer>
    </div>
  );
}
