import { requireStaff, reply } from 'src/server/operations/access';
import { profileChanges } from 'src/server/operations/profile-settings';
import { supabaseAdmin } from 'src/server/supabase/admin-client';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function PATCH(request) {
  try {
    const staff = await requireStaff(request);
    if (staff.response) return staff.response;
    if (Number(request.headers.get('content-length')) > 145000) return reply({error:'Image too large.'},413);
    const text = await request.text();
    if (text.length > 145000) return reply({error:'Image too large.'},413);
    let input;
    try { input = JSON.parse(text); } catch { return reply({error:'Invalid profile update.'},400); }
    const changes = profileChanges(input);
    if (!changes) return reply({error:'Invalid profile update. Use an international phone number or a small JPEG avatar.'},400);
    const {data,error} = await supabaseAdmin.from('admin_profiles').update(changes)
      .eq('user_id',staff.userId).eq('is_active',true).select('user_id,phone,avatar_url').maybeSingle();
    if (error||!data) return reply({error:'Unable to save your profile.'},503);
    return reply({profile:data});
  } catch {return reply({error:'Unable to save your profile.'},503);}
}
