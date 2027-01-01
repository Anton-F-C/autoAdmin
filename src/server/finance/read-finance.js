import 'server-only';
import { readRows } from 'src/server/operations/records';
import { identityMap, PROFILE_IDENTITY, MECHANIC_IDENTITY } from 'src/server/operations/identities';
import { minor, major, providerMoney, splitPayment, refundProposal } from 'src/utils/finance/calculations';

function apiMode() {
  const key=process.env.MODEMPAY_API_KEY || '';
  return key.startsWith('sk_test_')?'test':key.startsWith('sk_live_')?'live':null;
}
const scalar = v => ['number','string'].includes(typeof v) ? String(v).slice(0,240) : null;
async function mpGet(path) {
  if (!apiMode()) throw Error('ModemPay mode is not configured');
  const res=await fetch('https://api.modempay.com'+path,{headers:{Authorization:'Bearer '+process.env.MODEMPAY_API_KEY,Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(12000)});
  if (!res.ok) throw Error('Provider request failed');
  return res.json();
}
async function page(path, mapper, mode) {
  const raw=await mpGet(path+'?limit=100');
  const items=Array.isArray(raw)?raw:Array.isArray(raw?.data)?raw.data:null;
  if (!items) throw Error('Provider response needs mapping');
  // No documented pagination contract for this endpoint: never treat the
  // returned page as account-wide history.
  const records=items.filter(r=>r && typeof r==='object' &&
    (r.test_mode===undefined || r.test_mode===(mode==='test'))).map(mapper);
  return {records,coverage:'Latest provider page (up to 100 requested); not a complete ledger.'};
}
const transaction=r=>({id:scalar(r.id),reference:scalar(r.transaction_reference??r.reference),intent:scalar(r.payment_intent_id),status:scalar(r.status),method:scalar(r.payment_method),customer:scalar(r.customer_name),amount:providerMoney(r.amount),refunded:providerMoney(r.refunded_amount),currency:scalar(r.currency),date:scalar(r.createdAt??r.created_at)});
const transfer=r=>({id:scalar(r.id),reference:scalar(r.transfer_reference??r.reference),status:scalar(r.status),network:scalar(r.network),recipient:scalar(r.account_name),amount:providerMoney(r.amount),fee:providerMoney(r.fee),currency:scalar(r.currency),date:scalar(r.createdAt??r.created_at)});
async function balance() {
  const body=await mpGet('/v1/balances');
  const b=body?.data??body;
  const available=providerMoney(b?.available_balance), payout=providerMoney(b?.payout_balance);
  if (available==null||payout==null) throw Error('Balance response needs mapping');
  return {available,payout};
}
async function attemptRows(mode) {
  return readRows('modempay_checkout_attempts','id,service_request_id,mode,state,expected_amount,verified_paid_amount,retained_service_fee,commission_policy,fee_mechanic_percent,service_mechanic_percent,currency,payment_reference,provider_transaction_id,confirmed_at', {filter:q=>q.eq('mode',mode)});
}
const safely = async fn => {try{return {available:true,...await fn()};}catch{return {available:false,records:[]};}};
export async function getFinance(section) {
  const mode=apiMode();
  if(!mode) return {mode:null,source:{available:false,records:[]},message:'Configure a recognized ModemPay test or live key.'};
  if(section==='transactions') return {mode,source:await safely(()=>page('/v1/transactions',transaction,mode))};
  if(section==='payouts') return {mode,source:await safely(()=>page('/v1/transfers',transfer,mode)),balance:await safely(balance)};
  const ledger=await safely(async()=>({records:await attemptRows(mode)}));
  if(section==='overview'){
    const receipts=ledger.records.filter(r=>r.state==='paid'&&r.currency==='GMD'&&minor(r.verified_paid_amount)!=null&&r.confirmed_at);
    // Only verified captures within the new ledger; refund history is not a
    // verified event ledger. No fabricated refund or net-revenue totals.
    const gross=major(receipts.reduce((sum,r)=>sum+minor(r.verified_paid_amount),0n));
    return {mode,source:{available:ledger.available,records:receipts.map(r=>({amount:providerMoney(r.verified_paid_amount),date:r.confirmed_at}))},gross:ledger.available?gross:null,verifiedCount:ledger.available?receipts.length:null,balance:await safely(balance)};
  }
  const data=await safely(async()=>{
    const [requests,refunds,profiles,mechanics,allModes]=await Promise.all([
      readRows('service_requests','id,client_id,mechanic_id,status,payment_status,payment_reference,refund_status,grand_total_due_now,currency,created_at,cancelled_at,en_route_at,service_started_at,service_finished_at'),
      readRows('refund_cases','id,service_request_id,reason,status,requested_amount,refunded_amount,provider_refund_reference,created_at,resolved_at'),
      readRows('profiles',PROFILE_IDENTITY),
      readRows('mechanic_profiles',MECHANIC_IDENTITY,{key:'mechanic_id'}),
      readRows('modempay_checkout_attempts','id,service_request_id,mode'),
    ]);
    const receiptByRequest=new Map(ledger.records.map(r=>[r.service_request_id,r]));
    const requestById=new Map(requests.map(r=>[r.id,r]));
    // Legacy rows have no trustworthy test/live marker; show only the separate
    // unclassified count. Never merge them into a production financial total.
    const inMode=requests.filter(r=>receiptByRequest.has(r.id));
    const identities=await identityMap(profiles,mechanics,inMode.flatMap(r=>[r.client_id,r.mechanic_id]));
    const person=id=>identities.get(id)?.name??'Not assigned';
    const casesByRequest=new Map();
    for(const c of refunds){const list=casesByRequest.get(c.service_request_id)||[];list.push(c);casesByRequest.set(c.service_request_id,list);}
    const knownRequests=new Set(allModes.map(a=>a.service_request_id));
    const unclassified=section==='refunds'?refunds.filter(r=>!knownRequests.has(r.service_request_id)).length:requests.filter(r=>!knownRequests.has(r.id)).length;
    if(section==='refunds') {
      const records=refunds.filter(c=>receiptByRequest.has(c.service_request_id)).map(c=>{
        const r=requestById.get(c.service_request_id);
        const a=receiptByRequest.get(c.service_request_id);
        const proposal=refundProposal(r,a,(casesByRequest.get(c.service_request_id)||[]).filter(f=>f.id!==c.id || c.refunded_amount!=null || !['pending','rejected','cancelled'].includes(c.status)));
        return {id:c.id,request:c.service_request_id,customer:person(r?.client_id),reason:c.reason,status:c.status,
          requested:providerMoney(c.requested_amount),recordedRefund:providerMoney(c.refunded_amount),date:c.created_at,proposal:proposal.reason,full:proposal.full,lessFee:proposal.lessFee};
      });
      const missingCase=inMode.filter(r=>r.status==='cancelled'&&receiptByRequest.get(r.id)?.state==='paid'&&!casesByRequest.has(r.id));
      for(const r of missingCase){const proposal=refundProposal(r,receiptByRequest.get(r.id),[]);records.push({id:r.id,request:r.id,customer:person(r.client_id),reason:'Paid cancellation without refund case',status:'review_needed',date:r.cancelled_at,proposal:proposal.reason,full:proposal.full,lessFee:proposal.lessFee});}
      const unclassifiedRecords=refunds.filter(c=>!knownRequests.has(c.service_request_id)).map(c=>({id:c.id,request:c.service_request_id,status:c.status,reason:c.reason,date:c.created_at}));
      return {records,unclassified,unclassifiedRecords};
    }
    if(section==='earnings') return {unclassified,records:inMode.filter(r=>r.status==='completed'&&receiptByRequest.get(r.id)?.state==='paid').map(r=>{
      const a=receiptByRequest.get(r.id), split=splitPayment(a);
      const hold=!r.mechanic_id||!r.service_finished_at||r.refund_status!=='not_requested'||!!casesByRequest.get(r.id)?.length;
      return {id:r.id,mechanic:person(r.mechanic_id),gross:split?.gross??null,mechanicShare:hold?null:split?.mechanic??null,platformShare:hold?null:split?.platform??null,status:hold?'Review required':'Indicative split — reconcile payout',date:r.service_finished_at};
    })};
    // These are internal service charge records, not tax/official invoices.
    return {unclassified,records:inMode.map(r=>{const a=receiptByRequest.get(r.id);return {
      id:r.id,customer:person(r.client_id),amount:providerMoney(a.expected_amount),verifiedPaid:a.state==='paid'?providerMoney(a.verified_paid_amount):null,status:a.state,date:r.created_at};})};
  });
  return {mode,source:{...data,available:ledger.available&&data.available}};
}
