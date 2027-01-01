import { reply, requireStaff } from 'src/server/operations/access';
import { feed } from 'src/server/operations/notification-feed';
import { supabaseAdmin } from 'src/server/supabase/admin-client';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  const staff = await requireStaff(request);
  if (staff.response) return staff.response;
  try { return reply({...await feed(staff),windowDays:30}); }
  catch (error) { const source = /^Notification source unavailable: [a-z_]+\.[a-z_]+$/.test(error?.message) ? error.message : 'Notifications temporarily unavailable. Check source access and connectivity.'; return reply({error:source},503); }
}

export async function PATCH(request) {
  const staff = await requireStaff(request);
  if (staff.response) return staff.response;
  try {
    const body = await request.text();
    if (body.length > 26000) return reply({error:'Request too large.'},413);
    const {action,ids} = JSON.parse(body);
    if (!['read','archive','restore'].includes(action)||!Array.isArray(ids)||!ids.length||ids.length>100||ids.some(id=>typeof id!=='string'||!id.length||id.length>240)) return reply({error:'Invalid notification action.'},400);
    const allowed = new Set((await feed(staff)).items.map(i=>i.id));
    if (ids.some(id=>!allowed.has(id))) return reply({error:'Notification list changed. Refresh and try again.'},409);
    const now = new Date().toISOString();
    const values = [...new Set(ids)].map(event_id=>({
      user_id:staff.userId,event_id,
      ...(action==='read'?{read_at:now}:action==='archive'?{read_at:now,archived_at:now}:{archived_at:null})
    }));
    const {error} = await supabaseAdmin.from('auto_admin_notification_state').upsert(values,{onConflict:'user_id,event_id',defaultToNull:false});
    if (error) throw error;
    return reply({ok:true});
  } catch { return reply({error:'Unable to update notifications.'},503); }
}
