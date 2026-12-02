/**
 * Optional OCR extraction service with manual staff review.
 * Never overrides customer-submitted fields automatically; stores candidate extractions in ocr_results.
 */

function parseCandidateFieldsFromText(rawText) {
  const text = String(rawText || '').trim();
  if (!text) {
    return {
      rawText: '',
      possibleName: null,
      possibleAge: null,
      possibleGender: null,
      possibleMobile: null,
      possibleSlipNumber: null,
      possibleServiceName: null,
    };
  }

  const nameMatch = text.match(/(?:name|patient|customer)\s*[:\-]\s*([^\r\n]{2,80})/i);
  const ageMatch = text.match(/(?:age)\s*[:\-]?\s*(\d{1,3})\b/i);
  const genderMatch = text.match(/\b(male|female|other)\b/i);
  const mobileMatch = text.match(/\b(?:\+?\d[\d\s\-]{7,15}\d)\b/);
  const slipMatch = text.match(/(?:slip|token|opd|reg(?:istration)?)\s*(?:no\.?|number|#)?\s*[:\-]?\s*([A-Z0-9\-\/]{3,24})/i);
  const serviceMatch = text.match(/(?:service|dept|department|clinic)\s*[:\-]\s*([^\r\n]{2,80})/i);

  return {
    rawText: text.slice(0, 4000),
    possibleName: nameMatch ? nameMatch[1].trim() : null,
    possibleAge: ageMatch ? Number(ageMatch[1]) : null,
    possibleGender: genderMatch
      ? genderMatch[1].charAt(0).toUpperCase() + genderMatch[1].slice(1).toLowerCase()
      : null,
    possibleMobile: mobileMatch ? mobileMatch[0].replace(/\s+/g, '') : null,
    possibleSlipNumber: slipMatch ? slipMatch[1].trim() : null,
    possibleServiceName: serviceMatch ? serviceMatch[1].trim() : null,
  };
}

/**
 * Runs OCR on a protected image buffer if OCR_API_URL is configured (e.g. OCR.space compatible endpoint),
 * or returns a structured manual-review result when no external OCR engine is configured.
 */
export async function extractSlipOcr({ imageBuffer, mimeType, filename }) {
  const ocrApiUrl = process.env.OCR_API_URL;
  const ocrApiKey = process.env.OCR_API_KEY;

  if (!ocrApiUrl) {
    return {
      configured: false,
      confidenceScore: 0,
      reviewStatus: 'pending',
      extractedData: {
        note: 'External OCR engine is not configured (OCR_API_URL is empty). Staff should verify details manually from the slip image.',
        ...parseCandidateFieldsFromText(''),
      },
    };
  }

  const form = new FormData();
  const blob = new Blob([imageBuffer], { type: mimeType || 'image/jpeg' });
  form.append('file', blob, filename || 'slip.jpg');
  form.append('isOverlayRequired', 'false');
  form.append('detectOrientation', 'true');
  form.append('scale', 'true');

  const headers = {};
  if (ocrApiKey) {
    headers.apikey = ocrApiKey;
  }

  const response = await fetch(ocrApiUrl, {
    method: 'POST',
    headers,
    body: form,
  });

  if (!response.ok) {
    throw new Error(`OCR provider returned HTTP ${response.status}`);
  }

  const payload = await response.json();
  const parsedText =
    payload?.ParsedResults?.map((r) => r.ParsedText).join('\n') ||
    payload?.text ||
    '';

  const candidates = parseCandidateFieldsFromText(parsedText);
  const foundCount = [
    candidates.possibleName,
    candidates.possibleAge,
    candidates.possibleGender,
    candidates.possibleMobile,
    candidates.possibleSlipNumber,
    candidates.possibleServiceName,
  ].filter(Boolean).length;

  const confidenceScore = Number(
    (payload?.confidence ?? Math.min(95, foundCount * 16)).toFixed(2)
  );

  return {
    configured: true,
    confidenceScore,
    reviewStatus: confidenceScore < 50 ? 'pending' : 'reviewed',
    extractedData: candidates,
  };
}
