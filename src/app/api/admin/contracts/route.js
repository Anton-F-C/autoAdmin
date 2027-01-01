import {staffFor,reply,jsonBody,isUuid,audit} from 'src/server/admin/common';
import {supabaseAdmin as db} from 'src/server/supabase/admin-client';
import {randomUUID} from 'node:crypto';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const bucket='auto-admin-contracts';
const fields='id,parent_id,kind,title,content,filename,archived,version,updated_at';
async function find(id){const {data,error}=await db.from('auto_admin_contracts').select('*').eq('id',id).maybeSingle();if(error)throw Error('Contract storage unavailable.');return data;}
const safeDocLink = value => {try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='docs.google.com'&&!u.username&&!u.password&&/^\/document\/d\/[\w-]+(?:\/|$)/.test(u.pathname);}catch{return false;}};
export async function GET(request){
 const staff=await staffFor(request);if(staff.response)return staff.response;
 const u=new URL(request.url),id=u.searchParams.get('id'),action=u.searchParams.get('action');
 try{
  if(action==='download'||action==='versions'){
   if(!isUuid(id))return reply({error:'Invalid document.'},400);
   const row=await find(id);if(!row)return reply({error:'Document not found.'},404);
   if(action==='versions'){
    const {data,error}=await db.from('auto_admin_contract_versions').select('version,title,content,created_at').eq('contract_id',id).order('version',{ascending:false}).limit(50);
    if(error)throw Error();return reply({versions:data});
   }
   if(row.kind!=='file'||!row.storage_path)return reply({error:'No downloadable file.'},404);
   await audit(staff,'contract.download',id);
   const {data,error}=await db.storage.from(bucket).createSignedUrl(row.storage_path,60,{download:row.filename});
   if(error)throw Error();return reply({url:data.signedUrl});
  }
  const {data,error}=await db.from('auto_admin_contracts').select(fields).order('title').limit(500);
  if(error)throw Error();return reply({items:data,canEdit:staff.finance});
 }catch{return reply({error:'Contract workspace unavailable. Check migration and storage configuration.'},503);}
}
export async function POST(request){
 const staff=await staffFor(request,true);if(staff.response)return staff.response;
 try{
  const multipart=request.headers.get('content-type')?.startsWith('multipart/form-data');
  let body,file;
  if(multipart){
   const size=Number(request.headers.get('content-length'));
   if(!size||size>11*1024*1024)return reply({error:'Upload limit is 10 MB.'},413);
   const f=await request.formData();body={kind:'file',title:f.get('title'),parent_id:f.get('parent_id')||null};file=f.get('file');
  } else body=await jsonBody(request);
  const {kind,parent_id}=body,title=typeof body.title==='string'?body.title.trim():'';
  if(!['folder','template','link','file'].includes(kind)||!title||title.length>180||parent_id&&!isUuid(parent_id))return reply({error:'Invalid document details.'},400);
  if(parent_id){const parent=await find(parent_id);if(!parent||parent.kind!=='folder'||parent.archived)return reply({error:'Folder unavailable.'},409);}
  const row={id:randomUUID(),kind,title,parent_id:parent_id||null,created_by:staff.userId};
  if(kind==='template'){if(typeof body.content!=='string'||body.content.length>100000)return reply({error:'Invalid template.'},400);row.content=body.content;}
  if(kind==='link'){if(!safeDocLink(body.content))return reply({error:'Enter a Google Docs document link.'},400);row.content=body.content;}
  if(kind==='file'){
   if(!file||typeof file.arrayBuffer!=='function'||file.size<1||file.size>10*1024*1024)return reply({error:'Choose a document up to 10 MB.'},400);
   const ext=file.name?.toLowerCase().split('.').pop(),types={pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'};
   if(!types[ext])return reply({error:'Upload PDF, DOC or DOCX only.'},400);
   const bytes=Buffer.from(await file.arrayBuffer());
   if(ext==='pdf'&&bytes.subarray(0,5).toString()!=='%PDF-'||ext==='docx'&&bytes.subarray(0,4).toString('hex')!=='504b0304'||ext==='doc'&&bytes.subarray(0,8).toString('hex')!=='d0cf11e0a1b11ae1')return reply({error:'Invalid document format.'},400);
   row.filename=file.name.replace(/[^a-zA-Z0-9._ -]/g,'_').slice(-150);row.storage_path=staff.userId+'/'+row.id+'.'+ext;
   const {error}=await db.storage.from(bucket).upload(row.storage_path,bytes,{contentType:types[ext],upsert:false});if(error)throw Error();
  }
  const {error}=await db.from('auto_admin_contracts').insert(row);
  if(error){if(row.storage_path)await db.storage.from(bucket).remove([row.storage_path]);throw Error();}
  await audit(staff,'contract.created',row.id,{kind});return reply({ok:true,id:row.id},201);
 }catch{return reply({error:'Unable to create document. Refresh before retrying.'},503);}
}
export async function PATCH(request){
 const staff=await staffFor(request,true);if(staff.response)return staff.response;
 try{
  const b=await jsonBody(request);if(!isUuid(b.id))return reply({error:'Invalid document.'},400);
  const row=await find(b.id);if(!row)return reply({error:'Document not found.'},404);
  if(b.action==='edit'){
   if(row.kind!=='template'||typeof b.title!=='string'||!b.title.trim()||b.title.length>180||typeof b.content!=='string'||b.content.length>100000||!Number.isInteger(b.version))return reply({error:'Invalid template.'},400);
   const {error}=await db.rpc('auto_admin_edit_template',{p_actor:staff.userId,p_id:b.id,p_version:b.version,p_title:b.title.trim(),p_content:b.content});
   if(error)return reply({error:'Template changed or unavailable. Refresh before editing.'},409);
  }else if(['archive','restore'].includes(b.action)){
   if(row.kind==='folder'&&b.action==='archive'){
    const {count,error}=await db.from('auto_admin_contracts').select('id',{count:'exact',head:true}).eq('parent_id',b.id).eq('archived',false);
    if(error)throw Error();if(count)return reply({error:'Archive or move the folder contents first.'},409);
   }
   const {error}=await db.from('auto_admin_contracts').update({archived:b.action==='archive',updated_at:new Date().toISOString()}).eq('id',b.id);if(error)throw Error();
   await audit(staff,'contract.'+b.action,b.id);
  }else return reply({error:'Invalid action.'},400);
  return reply({ok:true});
 }catch{return reply({error:'Document update unavailable.'},503);}
}
