import 'server-only';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from 'src/server/supabase/admin-client';

export function reply(body, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Authorization' } });
}

export async function requireStaff(request) {
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return { response: reply({ error: 'Sign in required.' }, 401) };
  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error) {
      const status = Number(error.status);
      if ([400,401,403,422].includes(status)) return { response: reply({ error: 'Sign in required.' }, 401) };
      return { response: reply({ error: 'Authentication service temporarily unavailable.' }, 503) };
    }
    if (!data?.user) return { response: reply({ error: 'Sign in required.' }, 401) };
    const { data: profile, error: profileError } = await supabaseAdmin.from('admin_profiles')
      .select('role,is_active').eq('user_id', data.user.id).maybeSingle();
    if (profileError) return { response: reply({ error: 'Staff authorization temporarily unavailable.' }, 503) };
    if (!profile?.is_active || !['owner','admin','moderator'].includes(profile.role)) return { response: reply({ error: 'Access denied.' }, 403) };
    return { role: profile.role, userId: data.user.id, finance: ['owner','admin'].includes(profile.role) };
  } catch {
    return { response: reply({ error: 'Authentication service temporarily unavailable.' }, 503) };
  }
}
