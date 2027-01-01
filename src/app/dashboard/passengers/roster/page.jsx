import { CONFIG } from 'src/global-config';
import { OperationsView } from 'src/sections/operations/operations-view';
export const metadata = { title: `Passenger roster | ${CONFIG.appName}` };
export default function Page() { return <OperationsView section="passengers" mode="roster" />; }
