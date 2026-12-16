import path from 'node:path';
import { Workspace } from './workspace.mjs';
import { handleWorkspaceRequest } from './api.mjs';

const key=Symbol.for('ember.workspace.preview');
const instance=globalThis[key] ??= new Workspace({
  root:process.env.EMBER_PREVIEW_ROOT || path.join(/*turbopackIgnore: true*/ process.cwd(),'.ember-preview'),
  sample:path.join(/*turbopackIgnore: true*/ process.cwd(),'sample-workspace'),
  autoSeed:false,
  local:false,
});
export const initialWorkspace=()=>instance.snapshot();
export const previewRequest=request=>handleWorkspaceRequest(request,instance,{preview:true});
