import 'server-only';
import { requireStaff, reply } from 'src/server/operations/access';
import { getRequests } from 'src/server/operations/records';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const staff = await requireStaff(request);
    if (staff.response) return staff.response;
    return reply(await getRequests(staff.finance));
  } catch {
    return reply({ error: 'Unable to load complete service-requests data. Please retry.' }, 503);
  }
}
