import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

export type PushMessage = { title: string; body: string; url?: string };

/** Send an Expo push notification to every device a user is signed in on. Failures never block the caller. */
export async function pushToUser(admin: SupabaseClient, userId: string, msg: PushMessage): Promise<void> {
  try {
    const { data: tokens } = await admin.from('push_tokens').select('token').eq('user_id', userId);
    if (!tokens?.length) return;
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
    const accessToken = Deno.env.get('EXPO_ACCESS_TOKEN');
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers,
      body: JSON.stringify(
        tokens.map((t) => ({ to: t.token, title: msg.title, body: msg.body, sound: 'default', data: { url: msg.url } })),
      ),
    });
    const out = await res.json().catch(() => null);
    // Forget tokens for uninstalled apps so we stop sending to them.
    const tickets: { status: string; details?: { error?: string } }[] = out?.data ?? [];
    const dead = tokens.filter((_, i) => tickets[i]?.details?.error === 'DeviceNotRegistered').map((t) => t.token);
    if (dead.length) await admin.from('push_tokens').delete().in('token', dead);
  } catch (e) {
    console.error('push failed', e);
  }
}

export function preview(text: string, max = 120): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
