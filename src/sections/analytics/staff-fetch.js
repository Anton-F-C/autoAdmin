import { supabase } from 'src/lib/supabase';

export async function staffFetcher([url, userId]) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session || session.user.id !== userId) throw new Error('Sign in again to continue.');
  const response = await fetch(url, { headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store' });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Unable to load metrics.');
  return body;
}
