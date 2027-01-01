import {staffFor,reply} from 'src/server/admin/common';
import {supabaseAdmin} from 'src/server/supabase/admin-client';
export const dynamic='force-dynamic';
export async function GET(request){
 const staff=await staffFor(request,true);if(staff.response)return staff.response;
 const {data,error}=await supabaseAdmin.from('auto_admin_audit').select('*').order('created_at',{ascending:false}).limit(100);
 return error?reply({error:'Audit log unavailable.'},503):reply({records:data});
}
