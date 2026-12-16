import type { Snapshot } from './types';
export function initialWorkspace(): Promise<Snapshot>;
export function previewRequest(request: Request): Promise<Response>;
