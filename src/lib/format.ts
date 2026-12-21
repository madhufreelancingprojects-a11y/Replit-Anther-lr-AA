export function todayISO(): string {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

export function formatCurrency(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatCurrencyPlain(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '0.00';
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDateDisplay(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parts = iso.slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function safeNumber(raw: string | number | null | undefined): number {
  const n = typeof raw === 'number' ? raw : parseFloat(String(raw ?? '').trim());
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function safeImageSrc(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  return null;
}

export function extractErrorMessage(err: unknown, fallback = 'Operation failed. Please try again.'): string {
  if (!err) return fallback;
  const formatMsg = (msg: string): string => {
    if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
      return 'Unable to reach Supabase. Check your internet connection and Supabase Project URL.';
    }
    if (msg.includes('duplicate key value')) {
      return 'A record with this document number already exists. No duplicate was created.';
    }
    if (msg.includes('Invalid path specified in request URL')) {
      return 'Invalid Supabase URL path detected. Set VITE_SUPABASE_URL to just https://<project-ref>.supabase.co (without /rest/v1).';
    }
    if (
      msg.includes('Could not find the function') ||
      (msg.includes('schema cache') && msg.includes('function'))
    ) {
      return 'Database function create_lr_atomic / billing functions are not installed yet. Please run supabase/schema.sql inside your Supabase SQL Editor.';
    }
    return msg;
  };
  if (typeof err === 'string') return formatMsg(err);
  if (err instanceof Error) {
    return formatMsg(err.message || fallback);
  }
  if (typeof err === 'object' && 'message' in err && typeof (err as { message: unknown }).message === 'string') {
    return formatMsg((err as { message: string }).message);
  }
  return fallback;
}
