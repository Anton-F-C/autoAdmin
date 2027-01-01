import 'server-only';
import { getAppOverview } from 'src/server/analytics/app-overview';
import { requireStaff, reply } from 'src/server/operations/access';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const staff = await requireStaff(request);
    if (staff.response) return staff.response;
    return reply(await getAppOverview({includeFinance:staff.finance}));
  } catch {
    return reply({error:'Unable to check integration status.'},503);
  }
}
