import 'server-only';
import { requireStaff, reply } from 'src/server/operations/access';
import { getFinance } from 'src/server/finance/read-finance';
export const dynamic='force-dynamic';
export async function GET(request) {
  const staff=await requireStaff(request);
  if(staff.response) return staff.response;
  if(!staff.finance) return reply({error:'Access denied.'},403);
  const section=new URL(request.url).searchParams.get('section')||'overview';
  if(!['overview','transactions','earnings','payouts','refunds','invoices'].includes(section)) return reply({error:'Invalid finance section.'},400);
  try {return reply(await getFinance(section));}
  catch {return reply({error:'Finance data unavailable.'},502);}
}
