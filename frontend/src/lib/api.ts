import axios, { AxiosError, AxiosInstance } from 'axios';

const TOKEN_KEY = 'jewelflow_token';
const API_BASE_URL = String(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted browsing modes
  }
}

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data: unknown = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  if (config.data instanceof FormData) {
    config.headers.delete('Content-Type');
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ error?: string; message?: string }>) => {
    const status = error.response?.status || (error.code === 'ECONNABORTED' ? 408 : 0);
    const data = error.response?.data ?? null;
    const reqUrl = String(error.config?.url || '');
    const hadToken = Boolean(getStoredToken());
    const isCredentialCheck =
      reqUrl.includes('/api/auth/login') ||
      reqUrl.includes('/api/auth/customer-login') ||
      reqUrl.includes('/api/auth/change-password');

    if (status === 401 && hadToken && !isCredentialCheck) {
      setStoredToken(null);
      window.dispatchEvent(new CustomEvent('jewelflow:unauthorized'));
    }

    const message =
      data?.error ||
      data?.message ||
      (status === 408
        ? 'Request timed out. Please verify server connectivity.'
        : status === 0
        ? 'Network error while connecting to JewelFlow ERP server.'
        : error.message || `Request failed (${status})`);

    return Promise.reject(new ApiError(message, status, data));
  }
);

function normalizeHeaders(headers?: HeadersInit): Record<string, string> {
  const out: Record<string, string> = {};
  if (!headers) return out;
  if (headers instanceof Headers) {
    headers.forEach((value, key) => {
      out[key] = value;
    });
    return out;
  }
  if (Array.isArray(headers)) {
    for (const [key, value] of headers) {
      out[key] = value;
    }
    return out;
  }
  return { ...headers };
}

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = normalizeHeaders(options.headers);
  let data: unknown = options.body;

  if (typeof data === 'string') {
    const ct = headers['Content-Type'] || headers['content-type'] || 'application/json';
    if (ct.includes('application/json')) {
      try {
        data = JSON.parse(data);
      } catch {
        // Leave raw string body if non-JSON
      }
    }
  }

  try {
    const response = await apiClient.request<T>({
      url,
      method,
      headers,
      data: method === 'GET' || method === 'HEAD' ? undefined : data,
      signal: options.signal ?? undefined,
    });
    return response.data;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    const e = err as { code?: string; name?: string; message?: string; status?: number };
    if (e?.name === 'AbortError' || e?.name === 'CanceledError' || e?.code === 'ECONNABORTED') {
      throw new ApiError('Request timed out. Please verify server connectivity.', 408);
    }
    throw new ApiError(
      e?.message || 'Network error while connecting to JewelFlow ERP server.',
      typeof e?.status === 'number' ? e.status : 0
    );
  }
}

export function formatINR(value: number | null | undefined): string {
  const num = Number(value || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatINRDecimal(value: number | null | undefined): string {
  const num = Number(value || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatGm(value: number | null | undefined): string {
  return `${Number(value || 0).toFixed(3)} g`;
}

export function parseServerTimestampMs(ts: string | null | undefined): number | null {
  if (!ts) return null;
  const trimmed = ts.trim();
  if (!trimmed) return null;
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)
    ? trimmed.replace(' ', 'T') + 'Z'
    : trimmed;
  const ms = Date.parse(normalized);
  return Number.isFinite(ms) ? ms : null;
}

export function formatISTDate(ts: string | null | undefined): string {
  const ms = parseServerTimestampMs(ts);
  if (ms === null) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ms));
}

export function formatISTTime(ts: string | null | undefined): string {
  const ms = parseServerTimestampMs(ts);
  if (ms === null) return '—';
  const raw = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(new Date(ms));
  return `${raw.replace(/\bam\b/i, 'AM').replace(/\bpm\b/i, 'PM')} IST`;
}

export function formatISTDateTime(ts: string | null | undefined): string {
  const ms = parseServerTimestampMs(ts);
  if (ms === null) return '—';
  return `${formatISTDate(ts)} · ${formatISTTime(ts)}`;
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const ms = parseServerTimestampMs(dateStr);
  if (ms === null) return dateStr;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ms));
}

export function calculateWeightBreakdown(ratePerGram: number) {
  const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
  return {
    per1g: r2(ratePerGram * 1),
    per8g: r2(ratePerGram * 8),
    per10g: r2(ratePerGram * 10),
    per1Tola11_6638g: r2(ratePerGram * 11.6638),
    per12g: r2(ratePerGram * 12),
    per100g: r2(ratePerGram * 100),
  };
}
