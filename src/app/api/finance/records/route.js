import 'server-only';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from 'src/server/supabase/admin-client';
import { listModemPayTransactions } from 'src/server/modempay/modempay';
export const dynamic = 'force-dynamic';
export async function GET(request) {
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return NextResponse.json({error:'Unauthorized'}, {status:401});
  const {data:{user},error} = await supabaseAdmin.auth.getUser(token);
  if (error || !user) return NextResponse.json({error:'Unauthorized'}, {status:401});
  const {data:profile,error:profileError} = await supabaseAdmin.from('admin_profiles').select('role,is_active').eq('user_id',user.id).maybeSingle();
  if (profileError || !profile?.is_active || !['owner','admin'].includes(profile.role)) return NextResponse.json({error:'Forbidden'}, {status:403});
  try {
    const result = await listModemPayTransactions();
    const rows = Array.isArray(result) ? result : Array.isArray(result?.data) ? result.data : Array.isArray(result?.data?.transactions) ? result.data.transactions : Array.isArray(result?.transactions) ? result.transactions : null;
    if (!rows) return NextResponse.json({error:'Unrecognized transaction response; mapping required'}, {status:502});
    const scalar = v => ['string','number'].includes(typeof v) ? v : null;
    return NextResponse.json({mode:process.env.MODEMPAY_API_KEY?.startsWith('sk_test_')?'test':'live', records:rows.map(r=>({id:scalar(r.id),reference:scalar(r.reference),status:scalar(r.status),amount:scalar(r.amount),currency:scalar(r.currency),date:scalar(r.created_at ?? r.createdAt)})), coverage:'Returned API page only; pagination and amount units not verified'}, {headers:{'Cache-Control':'no-store'}});
  } catch { return NextResponse.json({error:'Unable to retrieve ModemPay transactions'}, {status:502}); }
}
