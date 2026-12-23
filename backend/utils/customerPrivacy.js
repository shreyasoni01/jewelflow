export class AadhaarValidationError extends Error {
  constructor(message = 'Aadhaar number must be exactly 12 numeric digits') {
    super(message);
    this.name = 'AadhaarValidationError';
    this.status = 400;
  }
}

export class PanValidationError extends Error {
  constructor(message = 'PAN Card Number must be 10 characters: 5 letters, 4 digits, 1 letter (e.g., ABCDE1234F)') {
    super(message);
    this.name = 'PanValidationError';
    this.status = 400;
  }
}

export function stripAadhaarFormatting(raw) {
  if (raw === undefined || raw === null) return '';
  return String(raw).replace(/[\s-]+/g, '').trim();
}

export function stripPanFormatting(raw) {
  if (raw === undefined || raw === null) return '';
  return String(raw).replace(/\s+/g, '').trim().toUpperCase();
}

export function normalizeAadhaar(raw) {
  if (raw === undefined || raw === null) return null;
  const digits = stripAadhaarFormatting(raw);
  if (digits === '') return null;
  if (!/^\d{12}$/.test(digits)) {
    throw new AadhaarValidationError('Aadhaar number must be exactly 12 numeric digits');
  }
  return digits;
}

export function normalizePan(raw) {
  if (raw === undefined || raw === null) return null;
  const cleaned = stripPanFormatting(raw);
  if (cleaned === '') return null;
  if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleaned)) {
    throw new PanValidationError('Invalid PAN Card Number format. Expected 10 characters: 5 uppercase letters, 4 digits, 1 letter (e.g., ABCDE1234F).');
  }
  return cleaned;
}

export function maskAadhaar(raw) {
  const digits = stripAadhaarFormatting(raw);
  if (digits.length < 4) return null;
  return `XXXX-XXXX-${digits.slice(-4)}`;
}

export function maskPan(raw) {
  const cleaned = stripPanFormatting(raw);
  if (cleaned.length < 4) return null;
  if (cleaned.length === 10) {
    return `${cleaned.slice(0, 2)}XXXX${cleaned.slice(6)}`;
  }
  return `XXXXXX${cleaned.slice(-4)}`;
}

export function canRevealCustomerPan(user) {
  if (!user) return false;
  if (user.accountType === 'customer') return true;
  if (user.accountType !== 'staff') return false;
  if (user.roleCode === 'OWNER' || user.roleCode === 'BRANCH_MGR' || user.roleCode === 'ACCOUNTANT') return true;
  return Array.isArray(user.permissions) && user.permissions.includes('update');
}

export function sanitizeCustomerRow(row, options) {
  if (!row || typeof row !== 'object') return row;
  const { password_hash: _ph, aadhaar, pan, ...rest } = row;
  const maskedAadhaar = maskAadhaar(aadhaar);
  const cleanedPan = stripPanFormatting(pan) || null;
  const maskedPan = maskPan(cleanedPan);
  const out = {
    ...rest,
    aadhaar_masked: maskedAadhaar,
    has_aadhaar: Boolean(maskedAadhaar),
    pan_masked: maskedPan,
    has_pan: Boolean(maskedPan),
  };
  if (options?.revealPan && cleanedPan) {
    out.pan = cleanedPan;
  }
  return out;
}
