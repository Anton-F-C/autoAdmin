import 'server-only';
import { supabaseAdmin } from 'src/server/supabase/admin-client';
import { readRows } from './records.js';
import { identityMap, PROFILE_IDENTITY, MECHANIC_IDENTITY } from './identities.js';

const LIMIT = 100;
const DAYS = 30;
const requestPath = '/dashboard/service-requests/history';
const refundPath = '/dashboard/finance/refunds';
const labels = {
  assigned: 'assigned', en_route: 'en route', in_progress: 'in progress',
  completed: 'completed', cancelled: 'cancelled', incomplete: 'incomplete', failed: 'failed',
  accepted: 'accepted', rejected: 'rejected', timed_out: 'timed out',
};
const display = v => String(v || 'unknown').replaceAll('_', ' ');
const timestamp = value => value && Number.isFinite(Date.parse(value));
const eventKey = (...parts) => parts.join(':');
const recent = (at, cutoff) => timestamp(at) && Date.parse(at) >= Date.parse(cutoff);

async function latest(table, columns, timeField, cutoff, filter = q => q) {
  const { data, error } = await filter(supabaseAdmin.from(table).select(columns))
    .gte(timeField, cutoff).order(timeField, {ascending:false}).limit(LIMIT);
  if (error || !Array.isArray(data)) throw new Error('Notification source unavailable: '+table+'.'+timeField);
  return data;
}

export function buildEvents({requests = [], mechanicEvents = [], refunds = [], messages = [], reports = [], identities = new Map(), adminNames = new Map(), cutoff}) {
  const events = new Map();
  const name = id => identities.get(id)?.name || (id ? 'Name unavailable' : 'Unassigned');
  const add = (id, at, title, detail, category, href, avatar = null) => {
    if (recent(at, cutoff)) events.set(id, {id, at, title, detail, category, href, avatar});
  };
  for (const r of requests) {
    const passenger = (r.client_id ? name(r.client_id) : 'Passenger unavailable') + ' · #' + String(r.id).slice(0,8);
    add(eventKey('request',r.id,'created'), r.created_at, 'Service request created', passenger, 'Service requests', requestPath, identities.get(r.client_id)?.avatar);
    // Current assignment may differ from historical assignment. Only attribute a mechanic
    // when an immutable mechanic event supplies the actor; do not misattribute old timestamps.
    for (const [state, field] of [['assigned','assigned_at'],['en_route','en_route_at'],['in_progress','service_started_at'],['cancelled','cancelled_at']]) {
      add(eventKey('request',r.id,state,r[field]), r[field], 'Service request '+labels[state], passenger, 'Service requests', requestPath);
    }
    if (['completed','incomplete','failed'].includes(r.status)) {
      add(eventKey('request',r.id,r.status,r.service_finished_at), r.service_finished_at, 'Service request '+labels[r.status], passenger, 'Service requests', requestPath);
    }
  }
  for (const e of mechanicEvents) {
    if (!['accepted','rejected','timed_out','completed','incomplete','cancelled'].includes(e.event_type)) continue;
    // Terminal events have their own actor; avoid a second notification for the same event.
    for (const [id, existing] of events) {
      if (['completed','incomplete','cancelled'].includes(e.event_type) &&
        id.startsWith(eventKey('request',e.service_request_id,e.event_type)+':') &&
        Math.abs(Date.parse(existing.at)-Date.parse(e.occurred_at)) < 60_000) events.delete(id);
    }
    add(eventKey('mechanic-event',e.id),e.occurred_at, 'Service request '+labels[e.event_type],
      name(e.mechanic_id)+(e.event_type==='timed_out'?' · response deadline expired':'')+' · #'+String(e.service_request_id).slice(0,8), 'Service requests', requestPath, identities.get(e.mechanic_id)?.avatar);
  }
  for (const r of refunds) {
    add(eventKey('refund',r.id,r.status,r.updated_at || r.created_at),r.updated_at || r.created_at,
      'Refund · '+display(r.status),r.client_id ? name(r.client_id) : 'Passenger unavailable','Refunds',refundPath);
  }
  for (const m of messages) {
    const admin = adminNames.get(m.sender_id);
    const sender = admin?.display_name || name(m.sender_id);
    add(eventKey('message',m.id),m.created_at, 'New message from '+sender,
      admin ? 'Admin team conversation' : 'Support conversation', 'Messages', null, identities.get(m.sender_id)?.avatar);
  }
  for (const r of reports) {
    if (Number(r.download_count) <= 0) continue;
    add(eventKey('store',r.platform,r.report_date),r.imported_at,
      (r.platform==='ios'?'iOS':'Android')+': '+Number(r.download_count).toLocaleString('en-US')+' reported downloads',
      'Store report · '+r.report_date,'App downloads','/dashboard/metrics');
  }
  return [...events.values()].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)||a.id.localeCompare(b.id)).slice(0,LIMIT);
}

async function selectedRows(table, fields, key, ids) {
  const result = [];
  for (let i=0;i<ids.length;i+=100) {
    result.push(...await readRows(table,fields,{key,filter:q=>q.in(key,ids.slice(i,i+100))}));
  }
  return result;
}

export async function feed(staff) {
  const cutoff = new Date(Date.now()-DAYS*86400000).toISOString();
  const requestFields = 'id,client_id,status,created_at,assigned_at,en_route_at,service_started_at,service_finished_at,cancelled_at';
  const requestTimes = ['created_at','assigned_at','en_route_at','service_started_at','service_finished_at','cancelled_at'];
  const warnings = [];
  const source = async (label, load) => { try { return await load(); } catch { warnings.push(label); return []; } };
  const memberships = await source('Conversation memberships', () => readRows('conversation_members','conversation_id,joined_at',{key:'conversation_id',filter:q=>q.eq('user_id',staff.userId)}));
  const joined = new Map(memberships.map(m=>[m.conversation_id,m.joined_at]));
  const messageGroups = [];
  const conversationIds = [...joined.keys()];
  for (let i=0;i<conversationIds.length;i+=100) {
    messageGroups.push(await source('Messages', () => latest('messages','id,conversation_id,sender_id,created_at','created_at',cutoff,q=>q.in('conversation_id',conversationIds.slice(i,i+100)).neq('sender_id',staff.userId))));
  }
  const [requestGroups,mechanicEvents,refunds,reports] = await Promise.all([
    Promise.all(requestTimes.map(t=>source('Service requests · '+t,()=>latest('service_requests',requestFields,t,cutoff)))),
    source('Mechanic events',()=>latest('mechanic_request_events','id,service_request_id,mechanic_id,event_type,occurred_at','occurred_at',cutoff)),
    staff.finance ? source('Refunds',()=>latest('refund_cases','id,client_id,status,created_at,updated_at','updated_at',cutoff)) : Promise.resolve([]),
    source('Store download reports',()=>latest('auto_admin_store_download_reports','platform,report_date,download_count,imported_at','imported_at',cutoff)),
  ]);
  const requests = [...new Map(requestGroups.flat().map(r=>[r.id,r])).values()];
  const messages = messageGroups.flat().filter(m=>joined.has(m.conversation_id) && (!joined.get(m.conversation_id)||Date.parse(m.created_at)>=Date.parse(joined.get(m.conversation_id))));
  const ids = [...new Set([...requests.map(r=>r.client_id),...mechanicEvents.map(e=>e.mechanic_id),...refunds.map(r=>r.client_id),...messages.map(m=>m.sender_id)].filter(Boolean))];
  const [profiles,mechanics,admins] = await Promise.all([
    selectedRows('profiles',PROFILE_IDENTITY,'id',ids),
    selectedRows('mechanic_profiles',MECHANIC_IDENTITY,'mechanic_id',ids),
    selectedRows('admin_profiles','user_id,display_name','user_id',[...new Set(messages.map(m=>m.sender_id).filter(Boolean))]),
  ]);
  const identities = await identityMap(profiles,mechanics,ids);
  const items = buildEvents({requests,mechanicEvents,refunds,messages,reports,identities,adminNames:new Map(admins.map(a=>[a.user_id,a])),cutoff});
  const states = [];
  for (let offset=0;offset<items.length;offset+=25) {
    states.push(...await readRows('auto_admin_notification_state','event_id,read_at,archived_at',{
      key:'event_id',filter:q=>q.eq('user_id',staff.userId).in('event_id',items.slice(offset,offset+25).map(i=>i.id))
    }));
  }
  const byId = new Map(states.map(s=>[s.event_id,s]));
  return {items:items.map(i=>({...i,read:!!byId.get(i.id)?.read_at,archived:!!byId.get(i.id)?.archived_at})),warnings:[...new Set(warnings)]};
}
