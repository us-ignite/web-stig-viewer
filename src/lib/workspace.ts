import { get, set } from 'idb-keyval';
import type { Checklist } from './cklb';
import type { SourceKind } from './importFile';

/** An open checklist in the editor. */
export interface Doc {
  /** Local id for this open document (independent of checklist.id). */
  key: string;
  fileName: string;
  source: SourceKind;
  origin: string;
  checklist: Checklist;
  /** Changed since it was opened or last saved to disk. */
  dirty: boolean;
  warnings: string[];
}

export interface Workspace {
  docs: Doc[];
  activeKey: string | null;
}

const KEY = 'workspace-v1';

/** Work is kept in this browser's IndexedDB, so it survives reloads. Nothing is sent anywhere. */
export const loadWorkspace = () => get<Workspace>(KEY);
export const saveWorkspace = (w: Workspace) => set(KEY, w);

export function downloadText(fileName: string, text: string, mime: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
