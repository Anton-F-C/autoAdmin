import { staffFor,reply,isUuid,jsonBody } from 'src/server/admin/common';
import {supabaseAdmin} from 'src/server/supabase/admin-client';
export const dynamic='force-dynamic';
export async function GET(request){
 const staff=await staffFor(request,true); if(staff.response)return staff.response;
 const {data,error}=await supabaseAdmin.from('admin_profiles').select('user_id,display_name,email,role,is_active').order('display_name');
 return error?reply({error:'Staff list unavailable.'},503):reply({members:data,actor:staff.userId,role:staff.role});
}
export async function PATCH(request){
 const staff=await staffFor(request,true); if(staff.response)return staff.response;
 let body;try{body=await jsonBody(request,4000);}catch{return reply({error:'Invalid request.'},400);}
 if(!isUuid(body.id)||!['owner','admin','moderator'].includes(body.role))return reply({error:'Invalid role or target.'},400);
 const {error}=await supabaseAdmin.rpc('auto_admin_change_role',{p_actor:staff.userId,p_target:body.id,p_role:body.role});
 if(error)return reply({error:error.code==='42501'?'Role change not permitted.':'Role change unavailable; verify migration.'},error.code==='42501'?403:503);
 return reply({ok:true});
}
