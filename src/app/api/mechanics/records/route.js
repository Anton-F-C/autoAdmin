import 'server-only';
import { requireStaff, reply } from 'src/server/operations/access';
import { getMechanics } from 'src/server/operations/records';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const staff = await requireStaff(request);
    if (staff.response) return staff.response;
    return reply(await getMechanics());
  } catch {
    return reply({ error: 'Unable to load complete mechanics data. Please retry.' }, 503);
  }
}
