import { HttpError } from './errorHandler.js';

export function requirePositiveInt(value, fieldName = 'id') {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new HttpError(400, `${fieldName} must be a positive integer`);
  }
  return num;
}

export function requirePositiveNumber(value, fieldName = 'amount') {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    throw new HttpError(400, `${fieldName} must be a positive number`);
  }
  return num;
}

export function requireNonEmptyString(value, fieldName = 'field') {
  const str = typeof value === 'string' ? value.trim() : '';
  if (!str) {
    throw new HttpError(400, `${fieldName} is required`);
  }
  return str;
}

export function optionalPositiveInt(value) {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export function clampPagination(limitParam, pageParam, defaultLimit = 50, maxLimit = 200) {
  const limit = Math.min(maxLimit, Math.max(1, Number(limitParam) || defaultLimit));
  const page = Math.max(1, Number(pageParam) || 1);
  const offset = (page - 1) * limit;
  return { limit, page, offset };
}
