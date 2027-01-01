import 'server-only';
import { requireStaff, reply } from 'src/server/operations/access';
import { readRows } from 'src/server/operations/records';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const staff = await requireStaff(request);
    if (staff.response) return staff.response;
    const cutoff = new Date(Date.now()-30*86400000).toISOString();
    const records = await readRows('notifications','id,status',{filter:q=>q.gte('created_at',cutoff)});
    const counts = {pending:0,sent:0,received:0,failed:0};
    for (const r of records) { if (Object.hasOwn(counts,r.status)) counts[r.status]++; }
    return reply({counts});
  } catch {
    return reply({error:'Notification metrics unavailable.'},503);
  }
}
