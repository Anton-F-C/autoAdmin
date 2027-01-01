import {staffFor,reply,jsonBody} from 'src/server/admin/common';
import {mailboxFor,enabled,listMail,readMail,attachment,setSeen,updateTicket,compose} from 'src/server/admin/mail';
export const runtime='nodejs';export const dynamic='force-dynamic';
function gate(staff){const box=mailboxFor(staff);if(!enabled()||!box)return {response:reply({error:'Mailbox connection is not enabled for this staff account.'},403)};return {box};}
export async function GET(request){
 const staff=await staffFor(request);if(staff.response)return staff.response;
 const u=new URL(request.url);
 if(u.searchParams.get('action')==='config')return reply({configured:enabled()&&!!mailboxFor(staff),mailbox:enabled()?mailboxFor(staff)?.address??null:null,sendEnabled:enabled()&&!!mailboxFor(staff)&&process.env.AUTOADMIN_MAIL_SEND_ENABLED==='true'});
 const {box,response}=gate(staff);if(response)return response;
 try{
  const kind=u.searchParams.get('folder')||'inbox',uid=Number(u.searchParams.get('uid')),validity=u.searchParams.get('validity'),ref={folder:kind,uid,validity};
  if(u.searchParams.has('attachment'))return reply(await attachment(box,ref,Number(u.searchParams.get('attachment'))));
  if(uid)return reply(await readMail(box,ref));
  const page=Number(u.searchParams.get('page')||0);
  if(!Number.isSafeInteger(page)||page<0||page>1000)return reply({error:'Invalid page.'},400);
  return reply(await listMail(box,kind,page,u.searchParams.get('tickets')==='1'));
 }catch(e){return reply({error:'Mailbox request failed. Check provider connectivity, folder or message size; refresh before retrying.'},503);}
}
export async function POST(request){
 const staff=await staffFor(request);if(staff.response)return staff.response;const {box,response}=gate(staff);if(response)return response;
 try{
  const b=await jsonBody(request,160000);
  if(b.action==='seen'){await setSeen(box,b.ref);return reply({ok:true});}
  if(b.action==='ticket'){await updateTicket(staff,box,b);return reply({ok:true});}
  if(b.action==='send'||b.action==='draft')return reply(await compose(staff,box,b,b.action==='draft'));
  return reply({error:'Invalid mail action.'},400);
 }catch(e){const msg=String(e.message||'');const explicit=/^(SMTP outcome uncertain|Send reference already used|Email sending is disabled|Enter a valid recipient|This app message|Recipient changed|Select an inbox|Missing send reference|Invalid ticket|Invalid message reference|Mailbox changed|Draft not saved)/.test(msg);
 return reply({error:explicit?msg:'Mail action unavailable. For any attempted send, check provider status before retrying.'},503);}
}
