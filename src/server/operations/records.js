import 'server-only';
import { supabaseAdmin } from 'src/server/supabase/admin-client';
import { identityMap, PROFILE_IDENTITY, MECHANIC_IDENTITY } from './identities.js';

const PAGE_SIZE = 500;
const MAX_ROWS = 30000;

// Keyset pagination: no silent truncation at Supabase's default row limit.
// Abort rather than publish inaccurate aggregates if the safety cap is reached.
export async function readRows(table, columns, { key = 'id', filter = q => q } = {}) {
  const rows = [];
  let cursor;
  for (;;) {
    let query = filter(supabaseAdmin.from(table).select(columns)).order(key, { ascending: true }).limit(PAGE_SIZE);
    if (cursor !== undefined) query = query.gt(key, cursor);
    const { data, error } = await query;
    if (error || !Array.isArray(data)) throw new Error(`Unable to read ${table}`);
    if (!data.length) return rows;
    rows.push(...data);
    if (rows.length > MAX_ROWS) throw new Error(`Pagination safety limit reached for ${table}`);
    const next = data.at(-1)[key];
    if (next == null || next === cursor) throw new Error(`Pagination failed for ${table}`);
    cursor = next;
  }
}

const number = value => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
const ms = value => value ? Date.parse(value) : NaN;
const DAY = 86400000;
const outstanding = new Set(['open','awaiting_reselection','assigned','en_route','in_progress']);

export async function getMechanics() {
  const [mechanics, performance, ratings, profiles] = await Promise.all([
    readRows('mechanic_profiles', MECHANIC_IDENTITY + ',specialty,created_at,is_available,approval_status,base_lat,base_lng,service_radius_km,years_experience', { key: 'mechanic_id' }),
    readRows('mechanic_performance_metrics', 'mechanic_id,accepted_count,rejected_count,timeout_count,completed_job_count,average_response_time_ms,average_rating', { key: 'mechanic_id' }),
    readRows('service_request_ratings', 'id,mechanic_id'),
    readRows('profiles', PROFILE_IDENTITY),
  ]);
  const identities = await identityMap(profiles, mechanics, mechanics.map(m => m.mechanic_id));
  const byId = new Map(performance.map(p => [p.mechanic_id, p]));
  const counts = new Map();
  for (const r of ratings) counts.set(r.mechanic_id, (counts.get(r.mechanic_id) || 0) + 1);
  const records = mechanics.map(m => {
    const p = byId.get(m.mechanic_id);
    const ratingCount = counts.get(m.mechanic_id) || 0;
    const latitude = number(m.base_lat);
    const longitude = number(m.base_lng);
    return {
      id: m.mechanic_id, ...identities.get(m.mechanic_id),
      specialty: m.specialty, createdAt: m.created_at, approvalStatus: m.approval_status,
      available: m.approval_status === 'approved' && m.is_available === true,
      rating: ratingCount ? number(p?.average_rating) : null, ratingCount,
      acceptedCount: number(p?.accepted_count), completedCount: number(p?.completed_job_count),
      responseSeconds: number(p?.average_response_time_ms) == null ? null : Number(p.average_response_time_ms) / 1000,
      latitude: latitude != null && Math.abs(latitude) <= 90 ? latitude : null,
      longitude: longitude != null && Math.abs(longitude) <= 180 ? longitude : null,
      radiusKm: number(m.service_radius_km),
    };
  });
  return { available: true, complete: true, records };
}

export async function getPassengers() {
  const [profiles, requests] = await Promise.all([
    readRows('profiles', PROFILE_IDENTITY + ',created_at', { filter: q => q.eq('role', 'customer') }),
    readRows('service_requests', 'id,client_id,created_at'),
  ]);
  const cutoff = Date.now() - 30 * DAY;
  const activity = new Map();
  for (const r of requests) {
    const a = activity.get(r.client_id) || { count: 0, recent: 0, last: null };
    a.count += 1;
    if (ms(r.created_at) >= cutoff) a.recent += 1;
    if (!a.last || ms(r.created_at) > ms(a.last)) a.last = r.created_at;
    activity.set(r.client_id, a);
  }
  const identities = await identityMap(profiles, [], profiles.map(p => p.id));
  const records = profiles.map(p => ({
    id: p.id, ...identities.get(p.id), createdAt: p.created_at,
    requestCount: activity.get(p.id)?.count || 0, lastRequestAt: activity.get(p.id)?.last || null,
    recentRequestCount: activity.get(p.id)?.recent || 0,
  }));
  return { available: true, complete: true, records, metrics: {
    registered: records.length, new30d: records.filter(p => ms(p.createdAt) >= cutoff).length,
    active30d: records.filter(p => p.recentRequestCount > 0).length,
    repeat30d: records.filter(p => p.recentRequestCount >= 2).length,
  } };
}

export async function getRequests(finance) {
  const fields = 'id,client_id,mechanic_id,issue_type_id,status,created_at,service_finished_at,cancelled_at,mechanic_selected_at,mechanic_responded_at';
  const [requests, profiles, mechanics, types, ratings] = await Promise.all([
    readRows('service_requests', fields + (finance ? ',grand_total_due_now,currency,payment_status,refund_status' : '')),
    readRows('profiles', PROFILE_IDENTITY),
    readRows('mechanic_profiles', MECHANIC_IDENTITY, { key: 'mechanic_id' }),
    readRows('issue_types', 'id,label,is_active,pricing_type,created_at' + (finance ? ',fixed_price' : '')),
    readRows('service_request_ratings', 'id,service_request_id,rating'),
  ]);
  const identities = await identityMap(profiles, mechanics, requests.flatMap(r => [r.client_id, r.mechanic_id]));
  const typeNames = new Map(types.map(t => [String(t.id), t.label]));
  const ratingMap = new Map();
  for (const r of ratings) {
    const value = number(r.rating);
    if (value == null) continue;
    const entry = ratingMap.get(r.service_request_id) || {sum: 0, count: 0};
    entry.sum += value;
    entry.count++;
    ratingMap.set(r.service_request_id, entry);
  }
  const cutoff = Date.now() - 30 * DAY;
  const recent = requests.filter(r => ms(r.created_at) >= cutoff);
  const complete = requests.filter(r => r.status === 'completed' && ms(r.service_finished_at) >= cutoff);
  const responses = recent.map(r => ms(r.mechanic_responded_at) - ms(r.mechanic_selected_at)).filter(v => Number.isFinite(v) && v >= 0);
  const popularity = new Map();
  for (const r of recent) {
    const label = typeNames.get(String(r.issue_type_id)) || 'Unspecified service';
    popularity.set(label, (popularity.get(label) || 0) + 1);
  }
  const records = requests.map(r => ({
    id: r.id, reference: r.id, passenger: identities.get(r.client_id)?.name ?? '—', passengerAvatar: identities.get(r.client_id)?.avatar ?? null,
    mechanic: identities.get(r.mechanic_id)?.name ?? 'Unassigned', mechanicAvatar: identities.get(r.mechanic_id)?.avatar ?? null, service: typeNames.get(String(r.issue_type_id)) ?? '—',
    status: r.status, createdAt: r.created_at,
    rating: ratingMap.has(r.id) ? Number((ratingMap.get(r.id).sum / ratingMap.get(r.id).count).toFixed(1)) : null,
    ...(finance ? { amount: number(r.grand_total_due_now), currency: r.currency, paymentStatus: r.payment_status, refundStatus: r.refund_status } : {}),
  }));
  const services = types.map(t => ({
    id: String(t.id), name: t.label, category: t.pricing_type, status: t.is_active ? 'Active' : 'Inactive',
    createdAt: t.created_at, ...(finance ? { amount: number(t.fixed_price), currency: 'GMD' } : {}),
  }));
  return { available: true, complete: true, records, services,
    popular: [...popularity].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count).slice(0,8),
    metrics: {
      total30d: recent.length, open: requests.filter(r => outstanding.has(r.status)).length,
      completed30d: complete.length, cancelled30d: requests.filter(r => r.status === 'cancelled' && ms(r.cancelled_at) >= cutoff).length,
      completionRate30d: recent.length ? 100 * recent.filter(r => r.status === 'completed').length / recent.length : null,
      responseMinutes30d: responses.length ? responses.reduce((a,b)=>a+b,0) / responses.length / 60000 : null,
    },
  };
}
