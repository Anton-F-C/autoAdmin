import { CONFIG } from 'src/global-config';
import { MechanicsView } from 'src/sections/mechanics/mechanics-view';

export const metadata = { title: `Mechanics overview | ${CONFIG.appName}` };

export default function Page() {
  return <MechanicsView mode="overview" />;
}
