const pendingRequests = new Set(['open','pending','awaiting_reselection','assigned','accepted','en_route','in_progress']);
const negativePayments = new Set(['failed','unpaid','declined','rejected','cancelled','canceled','expired','refunded','reversed','chargeback']);
export const statusLabel = value => typeof value === 'string' && value
  ? value.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase()) : '—';

export function statusTone(field, value) {
  const status = String(value ?? '').toLowerCase();
  if (field === 'refundStatus') return status && !['none','not_required','not_applicable','no_refund','not_requested','not_needed'].includes(status) ? 'orange' : 'gray';
  if (field === 'paymentStatus') {
    if (status === 'paid') return 'green';
    if (negativePayments.has(status)) return 'red';
    if (['pending','processing','awaiting_payment','authorized','initiated'].includes(status)) return 'yellow';
    return 'gray';
  }
  if (['completed','active'].includes(status)) return 'green';
  if (['cancelled','canceled'].includes(status)) return 'red';
  return pendingRequests.has(status) ? 'yellow' : 'gray';
}
