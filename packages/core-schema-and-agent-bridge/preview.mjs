import path from 'node:path';
import { Workspace } from './workspace.mjs';
import { handleWorkspaceRequest } from './api.mjs';

const publicPreview = ['1', 'true'].includes(String(process.env.EMBER_PUBLIC_PREVIEW || '').toLowerCase());
const key=Symbol.for('ember.workspace.preview');
const instance=globalThis[key] ??= new Workspace({
  root:process.env.EMBER_WORKSPACE || process.env.EMBER_PREVIEW_ROOT || path.join(/*turbopackIgnore: true*/ process.cwd(),'.ember-preview'),
  sample:path.join(/*turbopackIgnore: true*/ process.cwd(),'sample-workspace'),
  autoSeed:false,
  local:!publicPreview,
});
export const initialWorkspace=()=>instance.snapshot();
export const previewRequest=request=>handleWorkspaceRequest(request,instance,{preview:true});
