import { CONFIG } from 'src/global-config';
import { FinanceView } from 'src/sections/finance/finance-view';

export const metadata = { title: `Payouts | ${CONFIG.appName}` };

export default function Page() {
  return <FinanceView section="payouts" />;
}
