import 'server-only';
import { supabaseAdmin } from 'src/server/supabase/admin-client';
import { requireStaff,reply } from 'src/server/operations/access';
export { reply };
export const isUuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export async function staffFor(request, privileged=false) {
  const staff=await requireStaff(request);
  if (!staff.response && privileged && !staff.finance) return {response:reply({error:'Access denied.'},403)};
  return staff;
}
export async function audit(staff,action,target,details={}) {
  const {error}=await supabaseAdmin.from('auto_admin_audit').insert({actor_id:staff.userId,action,target:String(target),details});
  if(error) throw Error('Audit storage unavailable.');
}
export async function jsonBody(request,max=120000) {
  const raw=await request.text();
  if(raw.length>max) throw Error('Request too large.');
  return JSON.parse(raw);
}
