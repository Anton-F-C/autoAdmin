import { CONFIG } from 'src/global-config';
import { OperationsView } from 'src/sections/operations/operations-view';
export const metadata = { title: `Service request history | ${CONFIG.appName}` };
export default function Page() { return <OperationsView section="service-requests" mode="history" />; }
