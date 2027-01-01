import { CONFIG } from 'src/global-config';
import { MechanicsView } from 'src/sections/mechanics/mechanics-view';

export const metadata = { title: `Team chat | ${CONFIG.appName}` };

export default function Page() {
  return <MechanicsView mode="chat" />;
}
