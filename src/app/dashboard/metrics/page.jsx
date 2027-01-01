import { CONFIG } from 'src/global-config';
import { MetricsView } from 'src/sections/metrics/metrics-view';

export const metadata = { title: `Metrics | ${CONFIG.appName}` };
export default function Page() { return <MetricsView/>; }
