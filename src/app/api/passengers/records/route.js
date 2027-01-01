import 'server-only';
import { requireStaff, reply } from 'src/server/operations/access';
import { getPassengers } from 'src/server/operations/records';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const staff = await requireStaff(request);
    if (staff.response) return staff.response;
    return reply(await getPassengers());
  } catch {
    return reply({ error: 'Unable to load complete passengers data. Please retry.' }, 503);
  }
}
