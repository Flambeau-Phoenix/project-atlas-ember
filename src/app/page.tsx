import WorkspaceApp from '../../astro-app/src/ui/WorkspaceApp';
import { initialWorkspace } from '../../packages/core-schema-and-agent-bridge/preview.mjs';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function HomePage() {
  const initial = await initialWorkspace().catch(error => { console.error('[workspace bootstrap]', error); return null; });
  return <WorkspaceApp initial={initial}/>;
}
