// Pure calendar and aggregation helpers, also usable by node:test.
// Reporting begins in 2026. Date input is an inclusive "as of" day.
export const FIRST_YEAR = 2026;
export const GRANULARITIES = ['hour','day','week','month','quarter','year'];
const HOUR = 3600000;
const DAY = 24 * HOUR;
const isoDay = t => new Date(t).toISOString().slice(0,10);
const calendar = (year, month, day = 1) => Date.UTC(year, month, day);
const monthStart = (t, offset = 0) => {
  const d = new Date(t);
  return calendar(d.getUTCFullYear(), d.getUTCMonth() + offset);
};
const monday = t => t - ((new Date(t).getUTCDay() + 6) % 7) * DAY;

function localDayFormatter(zone) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year:'numeric',month:'2-digit',day:'2-digit' });
}
export function localDay(time, zone) {
  const parts = Object.fromEntries(localDayFormatter(zone).formatToParts(time).map(p => [p.type,p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

// Find the first instant of a local calendar date, allowing 23/25-hour DST days.
function midnight(t, zone) {
  const target = isoDay(t);
  let lo = t - 36 * HOUR, hi = t + 36 * HOUR;
  const formatter = localDayFormatter(zone);
  const dayAt = time => {
    const p = Object.fromEntries(formatter.formatToParts(time).map(x => [x.type,x.value]));
    return `${p.year}-${p.month}-${p.day}`;
  };
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (dayAt(mid) < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function makeBuckets({ granularity, date, zone = 'Africa/Banjul', now = Date.now() }) {
  if (!GRANULARITIES.includes(granularity)) throw new Error('Invalid interval.');
  const today = localDay(now, zone);
  const anchor = date || today;
  const t = Date.parse(`${anchor}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor) || !Number.isFinite(t) || isoDay(t) !== anchor ||
      anchor < `${FIRST_YEAR}-01-01` || anchor > today) throw new Error('Invalid reporting date.');
  const year = new Date(t).getUTCFullYear();
  const limit = Math.min(midnight(t + DAY, zone), now + 1);
  const windows = [];
  const short = new Intl.DateTimeFormat('en-GB', { day:'numeric',month:'short',timeZone:'UTC' });
  const weekday = new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
  const month = new Intl.DateTimeFormat('en-GB', { month:'short',year:'2-digit',timeZone:'UTC' });
  const clock = new Intl.DateTimeFormat('en-GB', { hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:zone });
  const detail = new Intl.DateTimeFormat('en-GB', { year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:zone,timeZoneName:'shortOffset' });
  const add = (start, end, label, title) => {
    const actualEnd = Math.min(end, limit);
    if (actualEnd > start) windows.push({ start, end:actualEnd, label, title, partial:actualEnd < end });
  };
  const dayBucket = (start,end,label,title) => add(midnight(start,zone),midnight(end,zone),label,title);
  if (granularity === 'hour') {
    const end = midnight(t + DAY, zone);
    for (let start = midnight(t, zone); start < end && start < limit; start += HOUR) {
      const next = Math.min(start + HOUR, end);
      add(start,next,clock.format(start),`${detail.format(start)} – ${detail.format(Math.min(next,limit))}`);
    }
  } else if (granularity === 'day') {
    for (let d=t-29*DAY; d<=t; d+=DAY) dayBucket(d,d+DAY,weekday.format(d),isoDay(d));
  } else if (granularity === 'week') {
    const start = monday(t);
    for (let d=start-77*DAY; d<=start; d+=7*DAY)
      dayBucket(d,d+7*DAY,`${short.format(d)}–${short.format(d+6*DAY)}`,`${isoDay(d)} – ${isoDay(d+6*DAY)}`);
  } else if (granularity === 'month') {
    for (let i=-11;i<=0;i++) {
      const d=monthStart(t,i);
      dayBucket(d,monthStart(t,i+1),month.format(d),`${isoDay(d)} – ${isoDay(monthStart(t,i+1)-DAY)}`);
    }
  } else if (granularity === 'quarter') {
    for (let i=0;i<4;i++) {
      const d=calendar(year,i*3);
      dayBucket(d,calendar(year,i*3+3),`Q${i+1}`,`Q${i+1} ${year}`);
    }
  } else {
    for (let y=FIRST_YEAR;y<=year;y++) dayBucket(calendar(y,0),calendar(y+1,0),String(y),String(y));
  }
  return { date:anchor, zone, windows };
}

// Each timestamp contributes to exactly one half-open interval; cumulative
// totals include records before the visible range. Invalid timestamps are ignored.
export function countSeries(timestamps, windows, cumulative = false) {
  if (!windows.length) return [];
  const counts = windows.map(()=>0);
  let baseline = 0;
  for (const stamp of timestamps) {
    const time = stamp == null ? NaN : Date.parse(stamp);
    if (!Number.isFinite(time)) continue;
    if (time < windows[0].start) { baseline++; continue; }
    const index = windows.findIndex(w => time >= w.start && time < w.end);
    if (index >= 0) counts[index]++;
  }
  return cumulative ? counts.map(value => (baseline += value)) : counts;
}

export function uniqueSeries(rows, windows) {
  const sets = windows.map(()=>new Set());
  for (const row of rows) {
    const time = Date.parse(row.created_at);
    const i = windows.findIndex(w=>time >= w.start && time < w.end);
    if (i >= 0 && row.client_id) sets[i].add(row.client_id);
  }
  return sets.map(s=>s.size);
}

export function countAxis(values) {
  const max = Math.max(0,...values);
  // Begin at 0, with increments of five; increase in multiples of five for scale.
  const step = Math.max(5, Math.ceil(max / 30) * 5);
  const ceiling = Math.max(step * 2, Math.ceil(max / step) * step);
  return { min:0, max:ceiling, tickAmount:ceiling/step, decimalsInFloat:0 };
}
