import { useCallback, useEffect, useRef, useState } from 'react';
import { computeStats, newUuid, stripExt, type Checklist } from './lib/cklb';
import { checklistToCkl } from './lib/ckl';
import { importFile, type Imported } from './lib/importFile';
import { validateChecklist } from './lib/validate';
import { downloadText, loadWorkspace, saveWorkspace, type Doc } from './lib/workspace';
import { ChecklistView } from './components/ChecklistView';
import { Welcome } from './components/Welcome';

interface Notice {
  id: number;
  kind: 'info' | 'warn' | 'error';
  text: string;
}

const ACCEPT = '.cklb,.ckl,.xml,.zip,.json';

export default function App() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const docsRef = useRef(docs);
  docsRef.current = docs;

  const notify = useCallback((kind: Notice['kind'], text: string) => {
    const id = Date.now() + Math.random();
    setNotices((n) => [...n, { id, kind, text }]);
    setTimeout(() => setNotices((n) => n.filter((x) => x.id !== id)), kind === 'info' ? 3000 : 9000);
  }, []);

  // Restore the workspace from IndexedDB, then autosave on every change.
  useEffect(() => {
    loadWorkspace()
      .then((w) => {
        if (w?.docs?.length) {
          setDocs(w.docs);
          setActiveKey(w.activeKey ?? w.docs[0].key);
        }
      })
      .catch(() => notify('warn', 'Browser storage is unavailable; work will not survive a reload.'))
      .finally(() => setReady(true));
  }, [notify]);

  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      saveWorkspace({ docs, activeKey }).catch((e: Error) =>
        notify('error', `Could not autosave to browser storage: ${e.message}`),
      );
    }, 400);
    return () => clearTimeout(t);
  }, [docs, activeKey, ready, notify]);

  const addImported = useCallback((items: Imported[]) => {
    let lastKey: string | null = null;
    let next = docsRef.current;
    for (const it of items) {
      const existing = next.find((d) => d.checklist.id === it.checklist.id);
      if (existing) {
        const replace =
          !existing.dirty ||
          window.confirm(`"${existing.fileName}" is already open with unsaved changes. Replace it with ${it.origin}?`);
        if (!replace) continue;
        next = next.filter((d) => d !== existing);
      }
      const doc: Doc = {
        key: newUuid(),
        fileName: it.fileName,
        source: it.source,
        origin: it.origin,
        checklist: it.checklist,
        // Converted files have no .cklb on disk yet.
        dirty: it.source !== 'cklb',
        warnings: it.warnings,
      };
      next = [...next, doc];
      lastKey = doc.key;
    }
    docsRef.current = next;
    setDocs(next);
    if (lastKey) setActiveKey(lastKey);
  }, []);

  const openFiles = useCallback(
    async (files: File[]) => {
      for (const f of files) {
        try {
          const items = await importFile(f);
          addImported(items);
          const warned = items.filter((i) => i.warnings.length);
          notify(
            warned.length ? 'warn' : 'info',
            `Opened ${items.length} checklist${items.length === 1 ? '' : 's'} from ${f.name}` +
              (warned.length ? '. Some content is outside the DISA CKLB 1.0 schema; see the note at the top of the checklist.' : ''),
          );
        } catch (e) {
          notify('error', `${f.name}: ${(e as Error).message}`);
        }
      }
    },
    [addImported, notify],
  );

  // Drag and drop anywhere in the window.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      void openFiles(Array.from(e.dataTransfer?.files ?? []));
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [openFiles]);

  const active = docs.find((d) => d.key === activeKey) ?? null;

  const updateDoc = useCallback((key: string, fn: (c: Checklist) => Checklist) => {
    setDocs((ds) => ds.map((d) => (d.key === key ? { ...d, checklist: fn(d.checklist), dirty: true } : d)));
  }, []);

  const renameDoc = useCallback((key: string, fileName: string) => {
    setDocs((ds) => ds.map((d) => (d.key === key ? { ...d, fileName, dirty: true } : d)));
  }, []);

  const save = (doc: Doc, format: 'cklb' | 'ckl') => {
    const base = stripExt(doc.fileName) || 'checklist';
    const checklist: Checklist = { ...doc.checklist, title: base };
    if (format === 'cklb') {
      const issues = validateChecklist(checklist);
      if (issues.length) notify('warn', `Saved, but the file has ${issues.length} schema issue(s): ${issues[0]}`);
      downloadText(`${base}.cklb`, JSON.stringify(checklist, null, 2), 'application/json');
    } else {
      downloadText(`${base}.ckl`, checklistToCkl(checklist), 'application/xml');
    }
    setDocs((ds) => ds.map((d) => (d.key === doc.key ? { ...d, checklist, dirty: false } : d)));
  };

  const close = (doc: Doc) => {
    if (doc.dirty && !window.confirm(`Close "${doc.fileName}"? It has changes that haven't been saved to a file.`)) {
      return;
    }
    const rest = docs.filter((d) => d.key !== doc.key);
    setDocs(rest);
    if (activeKey === doc.key) setActiveKey(rest[rest.length - 1]?.key ?? null);
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M16 2 4 7v8c0 7.5 5.1 13.3 12 15 6.9-1.7 12-7.5 12-15V7z" fill="currentColor" />
            <path d="m11 16 4 4 7-8" stroke="white" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          STIG Checklist Viewer
        </div>
        <button className="btn" onClick={() => fileInput.current?.click()}>
          Open files…
        </button>
        <input
          ref={fileInput}
          type="file"
          multiple
          accept={ACCEPT}
          hidden
          onChange={(e) => {
            void openFiles(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
        <div className="spacer" />
        {active && (
          <>
            <button className="btn primary" onClick={() => save(active, 'cklb')} title="Download as STIG Viewer 3 .cklb">
              Save .cklb
            </button>
            <button className="btn" onClick={() => save(active, 'ckl')} title="Download as legacy STIG Viewer 2 .ckl">
              Export .ckl
            </button>
          </>
        )}
      </header>

      <div className="body">
        {docs.length > 0 && (
          <nav className="sidebar" aria-label="Open checklists">
            {docs.map((d) => {
              const s = computeStats((d.checklist.stigs ?? []).flatMap((x) => x.rules ?? []));
              const reviewed = s.total - s.byStatus.not_reviewed;
              return (
                <div
                  key={d.key}
                  className={`doc-tab${d.key === activeKey ? ' active' : ''}`}
                  onClick={() => setActiveKey(d.key)}
                >
                  <div className="doc-tab-name" title={d.fileName}>
                    {d.dirty && <span className="dirty-dot" title="Not saved to a file since the last change" />}
                    {d.fileName}
                  </div>
                  <div className="doc-tab-meta">
                    {d.checklist.target_data?.host_name || 'No host'} · {reviewed}/{s.total} reviewed
                    {s.byStatus.open > 0 && <span className="open-count"> · {s.byStatus.open} open</span>}
                  </div>
                  <div className="mini-progress">
                    <span style={{ width: `${s.total ? (reviewed / s.total) * 100 : 0}%` }} />
                  </div>
                  <button
                    className="doc-close"
                    aria-label={`Close ${d.fileName}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      close(d);
                    }}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </nav>
        )}
        <main className="main">
          {!ready ? null : active ? (
            <ChecklistView
              key={active.key}
              doc={active}
              onUpdate={(fn) => updateDoc(active.key, fn)}
              onRename={(name) => renameDoc(active.key, name)}
            />
          ) : (
            <Welcome onBrowse={() => fileInput.current?.click()} />
          )}
        </main>
      </div>

      {dragging && (
        <div className="drop-overlay">
          <div>Drop STIG files to open them</div>
        </div>
      )}

      <div className="notices" role="status" aria-live="polite">
        {notices.map((n) => (
          <div key={n.id} className={`notice ${n.kind}`} onClick={() => setNotices((x) => x.filter((y) => y.id !== n.id))}>
            {n.text}
          </div>
        ))}
      </div>
    </div>
  );
}
