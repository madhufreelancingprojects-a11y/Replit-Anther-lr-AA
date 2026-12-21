import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

/**
 * Normalizes a Supabase Project URL to its clean base origin so accidental
 * suffixes like `/rest/v1`, `/rest/v1/`, `/auth/v1`, or trailing slashes
 * never produce doubled paths such as `/rest/v1/rest/v1/rpc/...`.
 */
function normalizeSupabaseUrl(url: string): string {
  if (!url || url.includes('your-project-ref')) return '';
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

export const supabaseUrl = normalizeSupabaseUrl(rawUrl);

export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  rawAnonKey.length > 20 &&
  !rawAnonKey.includes('your-supabase-anon-key');

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Please add VITE_SUPABASE_URL (e.g. https://your-project-ref.supabase.co) and VITE_SUPABASE_ANON_KEY to your environment variables.'
    );
  }
  return supabase;
}
