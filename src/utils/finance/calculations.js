// Integer minor units. Do not aggregate quotations or unverified payment flags.
export function minor(value) {
  if (!['number','string'].includes(typeof value) || !/^\d{1,12}(\.\d{1,2})?$/.test(String(value))) return null;
  const [whole, fraction = ''] = String(value).split('.');
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2,'0'));
}
export const major = value => value == null ? null : Number(value) / 100;
export function splitPayment(receipt) {
  const amount = minor(receipt.verified_paid_amount);
  const fee = minor(receipt.retained_service_fee);
  if (amount == null || fee == null || fee > amount
      || receipt.commission_policy !== '2027-01-fita-90-10'
      || Number(receipt.fee_mechanic_percent) !== 10 || Number(receipt.service_mechanic_percent) !== 90) return null;
  const mechanic = (fee * 10n + 50n) / 100n + ((amount - fee) * 90n + 50n) / 100n;
  return { gross: major(amount), fee: major(fee), mechanic: major(mechanic), platform: major(amount - mechanic) };
}
export function refundProposal(request, receipt, cases) {
  const amount = minor(receipt?.verified_paid_amount);
  const fee = minor(receipt?.retained_service_fee);
  if (amount == null || fee == null || fee > amount) return {full:null, lessFee:null, reason:'Payment requires reconciliation'};
  // Previously refunded amounts may not be complete, especially refunds made
  // directly in ModemPay. Never present these ceilings as authorized amounts.
  if (cases.some(c=>c.refunded_amount != null || !['pending','rejected','cancelled'].includes(c.status)))
    return {full:null,lessFee:null,reason:'Prior refund or processing must be reconciled'};
  const work = request?.service_started_at || request?.service_finished_at;
  const departure = request?.en_route_at;
  const reason = work ? 'Work recorded — manual review' : departure ? 'Departure recorded — verify distance and fee' :
    request?.status === 'cancelled' && request?.cancelled_at ? 'No departure/work recorded — full refund candidate' : 'Status or evidence incomplete — manual review';
  return {full:major(amount),lessFee:major(amount-fee),reason};
}
export function providerMoney(value) { return major(minor(value)); }
