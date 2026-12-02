import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  computeStats,
  effectiveSeverity,
  ruleStatus,
  SEVERITIES,
  SEVERITY_LABEL,
  STATUSES,
  STATUS_LABEL,
  type Checklist,
  type Severity,
  type Status,
  type StigRule,
} from '../lib/cklb';
import type { Doc } from '../lib/workspace';
import { RuleDetail } from './RuleDetail';
import { RuleList, type Row } from './RuleList';
import { TargetDataForm } from './TargetDataForm';

interface Props {
  doc: Doc;
  onUpdate: (fn: (c: Checklist) => Checklist) => void;
  onRename: (fileName: string) => void;
}

const STATUS_KEYS: Record<string, Status> = { o: 'open', n: 'not_a_finding', a: 'not_applicable', r: 'not_reviewed' };

function toggle<T>(set: Set<T>, v: T): Set<T> {
  const next = new Set(set);
  if (next.has(v)) next.delete(v);
  else next.add(v);
  return next;
}

const searchable = (r: StigRule) =>
  [r.group_id, r.rule_id, r.rule_version, r.rule_title, r.group_title, r.comments, r.finding_details, ...(r.ccis ?? [])]
    .join('\n')
    .toLowerCase();

export function ChecklistView({ doc, onUpdate, onRename }: Props) {
  const stigs = doc.checklist.stigs ?? [];
  const [scope, setScope] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<Set<Status>>(new Set());
  const [sevFilter, setSevFilter] = useState<Set<Severity>>(new Set());
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [showTarget, setShowTarget] = useState(false);

  const allRows = useMemo<Row[]>(
    () => stigs.flatMap((s, si) => (s.rules ?? []).map((rule) => ({ si, rule }))),
    [stigs],
  );
  const scoped = useMemo(() => (scope === 'all' ? allRows : allRows.filter((r) => r.si === scope)), [allRows, scope]);
  const stats = useMemo(() => computeStats(scoped.map((r) => r.rule)), [scoped]);

  const q = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      scoped.filter(
        ({ rule }) =>
          (statusFilter.size === 0 || statusFilter.has(ruleStatus(rule))) &&
          (sevFilter.size === 0 || sevFilter.has(effectiveSeverity(rule))) &&
          (!q || searchable(rule).includes(q)),
      ),
    [scoped, statusFilter, sevFilter, q],
  );

  const selectedRow = allRows.find((r) => r.rule.uuid === selected);

  // Keep a rule selected when nothing (or something no longer present) is.
  useEffect(() => {
    if (!selectedRow && filtered.length) setSelected(filtered[0].rule.uuid ?? null);
  }, [selectedRow, filtered]);

  const updateRule = useCallback(
    (si: number, uuid: string, fn: (r: StigRule) => StigRule) =>
      onUpdate((c) => ({
        ...c,
        stigs: (c.stigs ?? []).map((s, i) =>
          i !== si ? s : { ...s, rules: (s.rules ?? []).map((r) => (r.uuid === uuid ? fn(r) : r)) },
        ),
      })),
    [onUpdate],
  );

  // Keyboard: j/k or arrows to move; o/n/a/r to set status. Ignored while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || t.closest('input, textarea, select, [contenteditable]')) return;
      const idx = filtered.findIndex((r) => r.rule.uuid === selected);
      const move = (d: number) => {
        const next = filtered[Math.min(filtered.length - 1, Math.max(0, idx + d))];
        if (next) setSelected(next.rule.uuid ?? null);
        e.preventDefault();
      };
      if (e.key === 'j' || e.key === 'ArrowDown') move(1);
      else if (e.key === 'k' || e.key === 'ArrowUp') move(-1);
      else if (STATUS_KEYS[e.key] && selectedRow) {
        const status = STATUS_KEYS[e.key];
        updateRule(selectedRow.si, selectedRow.rule.uuid!, (r) => ({ ...r, status }));
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filtered, selected, selectedRow, updateRule]);

  const reviewed = stats.total - stats.byStatus.not_reviewed;
  const target = doc.checklist.target_data ?? {};
  const filtersOn = statusFilter.size > 0 || sevFilter.size > 0 || q !== '';

  return (
    <div className="checklist">
      <section className="ck-header">
        <div className="ck-title-row">
          <input
            className="ck-filename"
            value={doc.fileName}
            onChange={(e) => onRename(e.target.value)}
            aria-label="File name"
            spellCheck={false}
          />
          <button className="btn ghost" onClick={() => setShowTarget((v) => !v)} aria-expanded={showTarget}>
            {showTarget ? '▾' : '▸'} Target: {target.host_name || 'not set'}
            {target.ip_address ? ` (${target.ip_address})` : ''}
          </button>
          <span className="origin" title={doc.origin}>
            from {doc.source.toUpperCase()}
          </span>
        </div>

        {showTarget && (
          <TargetDataForm
            value={target}
            onChange={(patch) => onUpdate((c) => ({ ...c, target_data: { ...c.target_data, ...patch } }))}
          />
        )}

        {doc.warnings.length > 0 && (
          <details className="warnings">
            <summary>
              {doc.warnings.length} difference{doc.warnings.length === 1 ? '' : 's'} from the DISA CKLB 1.0 schema in
              the file as loaded
            </summary>
            <p className="muted">
              Extra fields are common in files from newer STIG Viewer releases and other tools. They are kept when
              you save.
            </p>
            <ul>
              {doc.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </details>
        )}

        {stigs.length > 1 && (
          <div className="stig-tabs" role="tablist">
            <button role="tab" aria-selected={scope === 'all'} onClick={() => setScope('all')}>
              All STIGs ({allRows.length})
            </button>
            {stigs.map((s, i) => (
              <button key={s.uuid || i} role="tab" aria-selected={scope === i} onClick={() => setScope(i)} title={s.stig_name}>
                {s.display_name || s.stig_name} ({s.rules?.length ?? 0})
              </button>
            ))}
          </div>
        )}
        {stigs.length === 1 && (
          <div className="stig-name">
            {stigs[0].stig_name} <span className="muted">· {stigs[0].release_info}</span>
            {(stigs[0].rules?.length ?? 0) < stigs[0].size && (
              <span className="muted"> · {stigs[0].rules?.length} of {stigs[0].size} rules included</span>
            )}
          </div>
        )}

        <div className="progress-row">
          <div className="progress" title={`${reviewed} of ${stats.total} reviewed`}>
            {STATUSES.filter((s) => s !== 'not_reviewed').map((s) => (
              <span
                key={s}
                className={`seg st-${s}`}
                style={{ width: `${stats.total ? (stats.byStatus[s] / stats.total) * 100 : 0}%` }}
              />
            ))}
          </div>
          <span className="muted">
            {reviewed}/{stats.total} reviewed ({stats.total ? Math.round((reviewed / stats.total) * 100) : 0}%)
          </span>
        </div>

        <div className="filters">
          <div className="chip-group" aria-label="Filter by status">
            {STATUSES.map((s) => (
              <button
                key={s}
                className={`chip st-${s}`}
                aria-pressed={statusFilter.has(s)}
                onClick={() => setStatusFilter((f) => toggle(f, s))}
              >
                {STATUS_LABEL[s]} <b>{stats.byStatus[s]}</b>
              </button>
            ))}
          </div>
          <div className="chip-group" aria-label="Filter by severity">
            {SEVERITIES.filter((s) => s !== 'unknown' || stats.bySeverity.unknown.total > 0).map((s) => (
              <button
                key={s}
                className={`chip sev-${s}`}
                aria-pressed={sevFilter.has(s)}
                onClick={() => setSevFilter((f) => toggle(f, s))}
                title={`${stats.bySeverity[s].open} open of ${stats.bySeverity[s].total}`}
              >
                {SEVERITY_LABEL[s]} <b>{stats.bySeverity[s].total}</b>
                {stats.bySeverity[s].open > 0 && <i className="open-badge">{stats.bySeverity[s].open} open</i>}
              </button>
            ))}
          </div>
          <input
            className="search"
            type="search"
            placeholder="Search ID, title, CCI, comments…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {filtersOn && (
            <button
              className="btn ghost small"
              onClick={() => {
                setStatusFilter(new Set());
                setSevFilter(new Set());
                setQuery('');
              }}
            >
              Clear ({filtered.length} shown)
            </button>
          )}
        </div>
      </section>

      <div className="ck-split">
        <RuleList rows={filtered} selected={selected} onSelect={setSelected} />
        {selectedRow ? (
          <RuleDetail
            key={selectedRow.rule.uuid}
            rule={selectedRow.rule}
            stig={stigs[selectedRow.si]}
            onChange={(fn) => updateRule(selectedRow.si, selectedRow.rule.uuid!, fn)}
          />
        ) : (
          <div className="rule-detail empty">Select a rule.</div>
        )}
      </div>
    </div>
  );
}
