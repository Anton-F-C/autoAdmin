import 'server-only';
import { requireStaff, reply } from 'src/server/operations/access';
import { readRows } from 'src/server/operations/records';
import { makeBuckets, countSeries, uniqueSeries } from 'src/utils/analytics/growth';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const staff = await requireStaff(request);
    if (staff.response) return staff.response;
    const params = new URL(request.url).searchParams;
    const scope = params.get('scope') || 'home';
    if (!['home','mechanics','passengers','service-requests','metrics'].includes(scope)) return reply({error:'Invalid scope.'},400);
    let period;
    try {
      period = makeBuckets({ granularity:params.get('granularity') || 'month', date:params.get('date'), zone:params.get('zone') || 'Africa/Banjul' });
    } catch { return reply({error:'Invalid reporting date, interval or time zone.'},400); }
    const all = scope === 'home';
    const passengers = all || scope === 'passengers';
    const mechanics = all || scope === 'mechanics';
    const requests = all || scope === 'service-requests' || scope === 'passengers' || scope === 'mechanics';
    const [p,m,r,e,n] = await Promise.all([
      passengers ? readRows('profiles','id,created_at',{filter:q=>q.eq('role','customer')}) : [],
      mechanics ? readRows('mechanic_profiles','mechanic_id,created_at',{key:'mechanic_id'}) : [],
      requests ? readRows('service_requests','id,client_id,mechanic_id,created_at,status,service_finished_at,cancelled_at') : [],
      mechanics && !all ? readRows('mechanic_request_events','id,event_type,occurred_at',{filter:q=>q.in('event_type',['accepted','rejected','timed_out'])}) : [],
      scope === 'metrics' ? readRows('notifications','id,status,created_at') : [],
    ]);
    const w = period.windows;
    const line = (name, stamps, running = false) => ({ name, data:countSeries(stamps,w,running) });
    const created = r.map(x=>x.created_at);
    const completed = r.filter(x=>x.status==='completed').map(x=>x.service_finished_at);
    const cancelled = r.filter(x=>x.status==='cancelled').map(x=>x.cancelled_at);
    const groups = {};
    if (passengers || mechanics) {
      const entries = [...(passengers?[['Passengers',p.map(x=>x.created_at)]]:[]),...(mechanics?[['Mechanics',m.map(x=>x.created_at)]]:[])];
      groups.registrations = {
        cumulative:entries.map(([n,t])=>line(n,t,true)),
        interval:entries.map(([n,t])=>line(n,t)),
      };
    }
    if (requests) groups.requests = { interval:[line('Created',created),line('Completed',completed),line('Cancelled',cancelled)] };
    if (scope === 'mechanics') groups.mechanicActivity = { interval:[
      line('Accepted events',e.filter(x=>x.event_type==='accepted').map(x=>x.occurred_at)),
      line('Rejected events',e.filter(x=>x.event_type==='rejected').map(x=>x.occurred_at)),
      line('Timed-out events',e.filter(x=>x.event_type==='timed_out').map(x=>x.occurred_at)),
      line('Completed requests',completed),
    ] };
    if (scope === 'passengers') groups.passengerActivity = { interval:[
      line('Requests created',created),{name:'Unique requesting passengers',data:uniqueSeries(r,w)},
    ] };
    if (scope === 'metrics') groups.notifications = {interval:['pending','sent','received','failed'].map(status=>line(status[0].toUpperCase()+status.slice(1),n.filter(x=>x.status===status).map(x=>x.created_at)))};
    return reply({date:period.date,zone:period.zone,buckets:w.map(({label,title,partial})=>({label,title,partial})),groups});
  } catch {
    return reply({error:'Unable to load complete historical metrics. Please retry.'},503);
  }
}
