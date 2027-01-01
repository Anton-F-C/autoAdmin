import 'server-only';

import { ImapFlow } from 'imapflow';
import nodemailer from 'nodemailer';
import {simpleParser} from 'mailparser';

import {supabaseAdmin as db} from 'src/server/supabase/admin-client';

import {audit,isUuid} from './common';

const HOST='mail.privateemail.com',MAX=10*1024*1024;
const kinds={inbox:null,sent:'\\Sent',drafts:'\\Drafts',archive:'\\Archive'};
const address=v=>typeof v==='string'&&v.length<=254&&/^[^\s<>,;\r\n@]+@[^\s<>,;\r\n@]+\.[^\s<>,;\r\n@]+$/.test(v);
const first=a=>a?.[0]?.address??'';
const clean=v=>typeof v==='string'?v.trim():'';
const safeHeaders=v=>typeof v==='string'&&v.length<=250&&!/[\r\n\0]/.test(v);
export function mailboxFor(staff) {
  if (!staff.finance) return null;

  const boxes = [
    {
      id: process.env.AUTOADMIN_DEV_USER_ID,
      address: 'dev@faalautos.com',
      password: process.env.AUTOADMIN_DEV_MAIL_PASSWORD,
      name: 'FitaFaal Development',
    },
    {
      id: process.env.AUTOADMIN_INFO_USER_ID,
      address: 'info@faalautos.com',
      password: process.env.AUTOADMIN_INFO_MAIL_PASSWORD,
      name: 'FitaFaal Support',
    },
  ];

  if (isUuid(boxes[0].id) && boxes[0].id === boxes[1].id) {
    return null;
  }

  const box = boxes.find((x) => isUuid(x.id) && x.id === staff.userId);

  return box?.password ? box : null;
}
export const enabled=()=>process.env.AUTOADMIN_MAIL_ENABLED==='true';
async function withImap(box,fn){
 const client=new ImapFlow({host:HOST,port:993,secure:true,auth:{user:box.address,pass:box.password},logger:false,connectionTimeout:12000,greetingTimeout:12000,socketTimeout:20000,disableAutoIdle:true});
 client.on('error',()=>{});
 try{await client.connect();return await fn(client);}finally{try{await client.logout();}catch{client.close();}}
}
async function folder(client,kind){
 if(kind==='inbox')return 'INBOX';
 if(!Object.hasOwn(kinds,kind))throw Error('Invalid folder.');
 const boxes=await client.list();
 const result=boxes.find(x=>x.specialUse===kinds[kind]);
 if(!result)throw Error('This mailbox folder is not advertised by the provider. Use Private Email to configure it.');
 return result.path;
}
export const ticketKey=(validity,uid)=>String(validity)+':'+String(uid);
function kindOf(row){
 const from=first(row.envelope?.from).toLowerCase(), expected=(process.env.AUTOADMIN_APP_EMAIL_FROM||'noreply@faalautos.com').toLowerCase();
 return from===expected?( /^bug report:/i.test(row.envelope?.subject??'')?'app':'general'):null;
}
function summary(row,validity,kind){
 return {uid:row.uid,validity,folder:kind,key:ticketKey(validity,row.uid),subject:row.envelope?.subject||'(No subject)',from:first(row.envelope?.from),to:first(row.envelope?.to),replyTo:first(row.envelope?.replyTo),date:row.internalDate??row.envelope?.date,seen:row.flags?.has('\\Seen')??false,size:row.size??null,category:kind==='inbox'?kindOf(row):null};
}
async function states(box,keys){
 if(!keys.length)return {};
 const {data,error}=await db.from('auto_admin_ticket_state').select('ticket_key,category,status,priority').eq('mailbox',box.address).in('ticket_key',keys);
 if(error)throw Error('Ticket storage unavailable.');
 return Object.fromEntries(data.map(x=>[x.ticket_key,x]));
}
export async function listMail(box,kind,page=0,tickets=false){
 return withImap(box,async client=>{
  const path=await folder(client,kind),lock=await client.getMailboxLock(path,{readOnly:true});
  try{
   const count=client.mailbox.exists,validity=String(client.mailbox.uidValidity),end=count-50*page,start=Math.max(1,end-49);
   const rows=end<1?[]:(await client.fetchAll(start+':'+end,{envelope:true,flags:true,internalDate:true,size:true})).map(x=>summary(x,validity,kind)).reverse();
   const overrides=kind==='inbox'?await states(box,rows.map(r=>r.key)):{};
   const records=rows.map(r=>({...r,...(overrides[r.key]??{}),status:overrides[r.key]?.status??'open',priority:overrides[r.key]?.priority??'normal'}));
   return {mailbox:box.address,records:tickets?records.filter(r=>r.category):records,more:start>1,total:count,page};
  }finally{lock.release();}
 });
}
function refValid(ref){return ref&&Object.hasOwn(kinds,ref.folder)&&Number.isSafeInteger(ref.uid)&&ref.uid>0&&typeof ref.validity==='string'&&/^\d+$/.test(ref.validity);}
async function loadRaw(client,ref){
 if(!refValid(ref))throw Error('Invalid message reference.');
 const path=await folder(client,ref.folder),lock=await client.getMailboxLock(path,{readOnly:true});
 try{
  if(String(client.mailbox.uidValidity)!==ref.validity)throw Error('Mailbox changed. Refresh and select again.');
  const meta=await client.fetchOne(String(ref.uid),{size:true,envelope:true,flags:true},{uid:true});
  if(!meta||!meta.size||meta.size>MAX)throw Error('Message unavailable or larger than 10 MB. Use Private Email.');
  const item=await client.fetchOne(String(ref.uid),{source:true},{uid:true});
  if(!item?.source||item.source.length>MAX)throw Error('Message unavailable.');
  return {meta,parsed:await simpleParser(item.source,{skipHtmlToText:false,skipTextToHtml:true,skipImageLinks:true}),path};
 }finally{lock.release();}
}
export async function readMail(box,ref){
 return withImap(box,async client=>{
  const {meta,parsed}=await loadRaw(client,ref);
  return {...summary(meta,ref.validity,ref.folder),text:(parsed.text??'').slice(0,250000),replyTo:parsed.replyTo?.value?.[0]?.address??first(meta.envelope?.from),attachments:(parsed.attachments??[]).map((a,i)=>({index:i,name:a.filename??'attachment',size:a.size}))};
 });
}
export async function attachment(box,ref,index){
 return withImap(box,async client=>{
  const {parsed}=await loadRaw(client,ref),a=parsed.attachments?.[index];
  if(!a||a.size>MAX)throw Error('Attachment unavailable.');
  return {name:(a.filename||'attachment').replace(/[^\w. -]/g,'_').slice(0,100),base64:a.content.toString('base64')};
 });
}
export async function setSeen(box,ref){
 if(!refValid(ref))throw Error('Invalid message reference.');
 return withImap(box,async client=>{
  const path=await folder(client,ref.folder),lock=await client.getMailboxLock(path);
  try{if(String(client.mailbox.uidValidity)!==ref.validity)throw Error('Mailbox changed.');await client.messageFlagsAdd(String(ref.uid),['\\Seen'],{uid:true});}finally{lock.release();}
 });
}
export async function updateTicket(staff,box,b){
 const ref=b.ref;
 if(ref?.folder!=='inbox'||!refValid(ref)||!['app','service','general'].includes(b.category)||!['open','pending','resolved'].includes(b.status)||!['normal','high','urgent'].includes(b.priority))throw Error('Invalid ticket.');
 await withImap(box,client=>loadRaw(client,ref));
 const {error}=await db.from('auto_admin_ticket_state').upsert({mailbox:box.address,ticket_key:ticketKey(ref.validity,ref.uid),category:b.category,status:b.status,priority:b.priority,updated_by:staff.userId,updated_at:new Date().toISOString()});
 if(error)throw Error('Ticket storage unavailable.');
 await audit(staff,'ticket.updated',ticketKey(ref.validity,ref.uid),{mailbox:box.address,category:b.category,status:b.status});
}
export async function compose(staff,box,b,draft=false){
 let to=clean(b.to),subject=clean(b.subject), inReplyTo;
 const text=typeof b.text==='string'?b.text:'';
 if(b.reply){
  if(b.reply.folder!=='inbox')throw Error('Select an inbox message to reply.');
  const {meta,parsed}=await withImap(box,c=>loadRaw(c,b.reply));
  const appGenerated=kindOf(meta)!==null,reply=parsed.replyTo?.value?.[0]?.address;
  if(appGenerated&&!address(reply))throw Error('This app message has no usable Reply-To address. Verify the reporter before contacting them.');
  const expected=reply||first(meta.envelope?.from);
  if(to!==expected)throw Error('Recipient changed. Reopen the original message and confirm its Reply-To.');
  to=expected;subject=/^re:/i.test(meta.envelope?.subject??'')?meta.envelope.subject:'Re: '+(meta.envelope?.subject??'(No subject)');
  if(typeof parsed.messageId==='string'&&/^<[^<>\s]{1,230}>$/.test(parsed.messageId))inReplyTo=parsed.messageId;
 }
 if(!address(to)||!safeHeaders(subject)||!subject||!text.trim()||text.length>100000)throw Error('Enter a valid recipient, subject and message.');
 const options={from:{name:box.name,address:box.address},to,subject,text, ...(inReplyTo?{inReplyTo,references:inReplyTo}:{}),disableFileAccess:true,disableUrlAccess:true};
 if(draft){const raw=(await nodemailer.createTransport({streamTransport:true,buffer:true,newline:'windows'}).sendMail(options)).message;
  await withImap(box,async c=>{const path=await folder(c,'drafts');if(!await c.append(path,raw,['\\Draft']))throw Error('Draft not saved.');});await audit(staff,'mail.draft.created',box.address);return {message:'Draft saved to Private Email.'};
 }
 if(process.env.AUTOADMIN_MAIL_SEND_ENABLED!=='true')throw Error('Email sending is disabled until configured and tested.');
 if(!isUuid(b.id))throw Error('Missing send reference.');
 // Reserve before SMTP. A timeout is ambiguous; never auto-retry the same send.
 const {error:reserve}=await db.from('auto_admin_mail_outbox').insert({id:b.id,actor_id:staff.userId,mailbox:box.address,state:'reserved'});
 if(reserve)throw Error('Send reference already used or unavailable. Check Sent before retrying.');
 await audit(staff,'mail.send.requested',b.id,{mailbox:box.address});
 const raw=(await nodemailer.createTransport({streamTransport:true,buffer:true,newline:'windows'}).sendMail({...options,messageId:'<'+b.id+'@faalautos.com>'})).message;
 try{
  await nodemailer.createTransport({host:HOST,port:465,secure:true,auth:{user:box.address,pass:box.password},connectionTimeout:12000,greetingTimeout:12000,socketTimeout:20000,disableFileAccess:true,disableUrlAccess:true}).sendMail({envelope:{from:box.address,to},raw});
 }catch{await db.from('auto_admin_mail_outbox').update({state:'uncertain'}).eq('id',b.id);throw Error('SMTP outcome uncertain. Check Sent and provider delivery before sending another message.');}
 const {error}=await db.from('auto_admin_mail_outbox').update({state:'submitted'}).eq('id',b.id);
 let sentSaved=false;
 try{sentSaved=await withImap(box,async c=>!!await c.append(await folder(c,'sent'),raw,['\\Seen']));}catch{}
 try{await audit(staff,'mail.smtp.accepted',b.id,{mailbox:box.address,sentCopy:savedFlag(sentSaved)});}catch{}
 return {message:error?'SMTP accepted; local tracking update failed. Do not resend.':sentSaved?'SMTP accepted; copy saved to Sent.':'SMTP accepted; Sent copy unavailable. Do not resend.'};
}
function savedFlag(v){return !!v;}
