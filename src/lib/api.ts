import { FunctionsHttpError } from '@supabase/supabase-js';

import { supabase } from './supabase';

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string; code: string };

/** Call a Supabase Edge Function and turn its error body into a message the app can show. */
export async function callFunction<T>(name: string, body: Record<string, unknown>): Promise<ApiResult<T>> {
  const { data, error } = await supabase.functions.invoke<T>(name, { body });
  if (!error) return { ok: true, data: data as T };
  if (error instanceof FunctionsHttpError) {
    const payload = await error.context.json().catch(() => null);
    return { ok: false, error: payload?.error ?? 'Something went wrong. Please try again.', code: payload?.code ?? 'http_error' };
  }
  return { ok: false, error: 'Couldn\u2019t reach Origin Marketplace. Check your connection and try again.', code: 'network' };
}
