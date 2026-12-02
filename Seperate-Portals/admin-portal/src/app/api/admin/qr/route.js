import { NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { requireStaff } from '@/lib/auth.js';

export async function GET(request) {
  const { errorResponse } = await requireStaff(request);
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const defaultPatientUrl =
      process.env.NEXT_PUBLIC_PATIENT_PORTAL_URL || 'http://localhost:3000/submit';
    const targetUrl = (searchParams.get('url') || defaultPatientUrl).trim();
    const format = (searchParams.get('format') || 'json').toLowerCase();

    if (format === 'png') {
      const pngBuffer = await QRCode.toBuffer(targetUrl, {
        width: 600,
        margin: 2,
        color: { dark: '#0F172A', light: '#FFFFFF' },
      });
      return new NextResponse(pngBuffer, {
        status: 200,
        headers: {
          'Content-Type': 'image/png',
          'Content-Disposition': 'attachment; filename="srd-registration-qr.png"',
          'Cache-Control': 'no-store',
        },
      });
    }

    if (format === 'svg') {
      const svg = await QRCode.toString(targetUrl, {
        type: 'svg',
        width: 400,
        margin: 2,
        color: { dark: '#0F172A', light: '#FFFFFF' },
      });
      return new NextResponse(svg, {
        status: 200,
        headers: {
          'Content-Type': 'image/svg+xml',
          'Content-Disposition': 'attachment; filename="srd-registration-qr.svg"',
          'Cache-Control': 'no-store',
        },
      });
    }

    const dataUrl = await QRCode.toDataURL(targetUrl, {
      width: 480,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    });

    return NextResponse.json({
      targetUrl,
      dataUrl,
    });
  } catch (err) {
    console.error('QR generation error:', err);
    return NextResponse.json({ error: 'Failed to generate QR code.' }, { status: 500 });
  }
}
