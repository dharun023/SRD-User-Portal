'use client';

import { useCallback, useEffect, useState } from 'react';
import { QrCode, Download, Printer, ExternalLink } from 'lucide-react';

export default function QrGeneratorClient() {
  const [targetUrl, setTargetUrl] = useState('');
  const [dataUrl, setDataUrl] = useState('');
  const [loading, setLoading] = useState(true);

  const loadQr = useCallback(async (customUrl = '') => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (customUrl) params.set('url', customUrl);
      const res = await fetch(`/api/admin/qr?${params.toString()}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok) {
        setTargetUrl(data.targetUrl);
        setDataUrl(data.dataUrl);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/qr', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          setTargetUrl(data.targetUrl);
          setDataUrl(data.dataUrl);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <QrCode className="h-6 w-6 text-teal-700" />
            Patient Slip Upload QR Code
          </h1>
          <p className="text-sm text-slate-600">
            Points customers to the separate Patient Slip Upload website.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/admin/qr?format=png&url=${encodeURIComponent(targetUrl)}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Download PNG
          </a>
          <a
            href={`/api/admin/qr?format=svg&url=${encodeURIComponent(targetUrl)}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Download SVG
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" /> Print Slip Card
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs print:hidden">
        <label className="mb-1.5 block text-xs font-semibold text-slate-700">
          Patient Slip Upload URL encoded in QR
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="url"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            placeholder="https://patient.yourdomain.com/submit"
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => loadQr(targetUrl)}
            className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
          >
            Update QR
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-md rounded-3xl border-2 border-slate-900 bg-white p-8 text-center shadow-sm">
        <p className="text-xs font-bold uppercase tracking-widest text-teal-700">
          SRD Service Registration
        </p>
        <h2 className="mt-2 text-xl font-bold text-slate-900">
          Scan this QR code to submit your details.
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          No app or account needed. Fill in your details and take a photo of your slip.
        </p>

        <div className="mx-auto my-6 flex h-64 w-64 items-center justify-center rounded-2xl border border-slate-200 bg-white p-3">
          {loading ? (
            <span className="text-xs text-slate-400">Generating QR...</span>
          ) : dataUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={dataUrl} alt="SRD Patient Registration QR Code" className="h-full w-full" />
          ) : null}
        </div>

        <p className="break-all font-mono text-[11px] text-slate-500">{targetUrl}</p>

        {targetUrl && (
          <a
            href={targetUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline print:hidden"
          >
            Open patient portal <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    </div>
  );
}
