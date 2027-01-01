import 'server-only';
import { supabaseAdmin } from 'src/server/supabase/admin-client';

export const PROFILE_IDENTITY = 'id,first_name,last_name,avatar_url';
export const MECHANIC_IDENTITY = 'mechanic_id,user_id,first_name,last_name,shop_name,avatar_url';

const clean = value => typeof value === 'string' ? value.trim().slice(0, 180) : '';
const joined = (...values) => values.map(clean).filter(Boolean).join(' ');
const personName = p => joined(p?.first_name, p?.last_name);
const metadataName = m => clean(m?.full_name) || clean(m?.display_name) || clean(m?.name)
  || joined(m?.first_name || m?.firstName || m?.given_name, m?.last_name || m?.lastName || m?.family_name);

export function avatarUrl(value) {
  if (typeof value !== 'string' || value.length > 4096) return null;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.username && !u.password ? u.href : null;
  } catch { return null; }
}

export function resolveIdentity(profile, mechanic, metadata, fallback = 'Name unavailable') {
  return {
    name: personName(mechanic) || personName(profile) || metadataName(metadata) || clean(mechanic?.shop_name) || fallback,
    avatar: avatarUrl(mechanic?.avatar_url) || avatarUrl(profile?.avatar_url)
      || avatarUrl(metadata?.avatar_url) || avatarUrl(metadata?.picture) || avatarUrl(metadata?.photoURL),
  };
}

const cache = new Map();
const TTL = 5 * 60_000;
async function getMetadata(id) {
  const existing = cache.get(id);
  if (existing && existing.expires > Date.now()) return existing.value;
  try {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(id);
    if (error) return null;
    const value = data?.user?.user_metadata ?? null;
    if (cache.size >= 2000) cache.delete(cache.keys().next().value);
    cache.set(id, { value, expires: Date.now() + TTL });
    return value;
  } catch { return null; }
}

// Lookup only accounts referenced by the requested records; never use metadata for authorization.
export async function identityMap(profiles, mechanics, wantedIds) {
  const profileMap = new Map(profiles.map(p => [p.id, p]));
  const mechanicMap = new Map(mechanics.flatMap(m => [[m.mechanic_id, m], ...(m.user_id ? [[m.user_id, m]] : [])]));
  const ids = [...new Set(wantedIds.filter(Boolean))];
  const output = new Map();
  const needs = [];
  for (const id of ids) {
    const m = mechanicMap.get(id);
    const p = profileMap.get(m?.mechanic_id || id) || profileMap.get(m?.user_id);
    const authId = m?.user_id || p?.id || id;
    output.set(id, resolveIdentity(p, m, null));
    if (!personName(m) && !personName(p) || !output.get(id).avatar) needs.push({ id, p, m, authId });
  }
  // Bounded concurrency and request budget. Direct profile fields remain usable even if Auth lookup fails.
  const neededIds = [...new Set(needs.map(n => n.authId))].slice(0, 200);
  const metadata = new Map();
  for (let i = 0; i < neededIds.length; i += 8) {
    await Promise.all(neededIds.slice(i, i + 8).map(async id => metadata.set(id, await getMetadata(id))));
  }
  for (const n of needs) output.set(n.id, resolveIdentity(n.p, n.m, metadata.get(n.authId)));
  return output;
}
