import {
  effectiveSeverity,
  ruleStatus,
  SEVERITY_LABEL,
  STATUSES,
  STATUS_LABEL,
  type Severity,
  type Stig,
  type StigRule,
} from '../lib/cklb';

interface Props {
  rule: StigRule;
  stig?: Stig;
  onChange: (fn: (r: StigRule) => StigRule) => void;
}

const STATUS_KEY = { open: 'O', not_a_finding: 'N', not_applicable: 'A', not_reviewed: 'R' } as const;

/** Origin STIG fields that are usually empty; shown only when they have content. */
const EXTRA_FIELDS: [keyof StigRule, string][] = [
  ['false_positives', 'False positives'],
  ['false_negatives', 'False negatives'],
  ['mitigations', 'Mitigations'],
  ['mitigation_control', 'Mitigation control'],
  ['potential_impacts', 'Potential impacts'],
  ['third_party_tools', 'Third-party tools'],
  ['responsibility', 'Responsibility'],
  ['security_override_guidance', 'Severity override guidance'],
  ['ia_controls', 'IA controls'],
];

export function RuleDetail({ rule, stig, onChange }: Props) {
  const status = ruleStatus(rule);
  const sev = effectiveSeverity(rule);
  const override = rule.overrides?.severity;

  const setOverride = (severity: Severity | '', reason: string) =>
    onChange((r) => {
      const { severity: _old, ...rest } = r.overrides ?? {};
      return { ...r, overrides: severity ? { ...rest, severity: { severity, reason } } : rest };
    });

  return (
    <article className="rule-detail">
      <header>
        <div className="ids">
          <span>{rule.group_id}</span>
          <span>{rule.rule_id}</span>
          <span>{rule.rule_version}</span>
        </div>
        <h2>{rule.rule_title}</h2>
        <div className="meta">
          <span className={`sev-badge sev-${sev}`}>{SEVERITY_LABEL[sev]}</span>
          {override && (
            <span className="muted">overridden from {SEVERITY_LABEL[rule.severity ?? 'unknown']}</span>
          )}
          {stig && <span className="muted">{stig.display_name || stig.stig_name}</span>}
        </div>
      </header>

      <div className="status-picker" role="radiogroup" aria-label="Status">
        {STATUSES.map((s) => (
          <button
            key={s}
            role="radio"
            aria-checked={status === s}
            className={`st-${s}`}
            onClick={() => onChange((r) => ({ ...r, status: s }))}
            title={`Keyboard: ${STATUS_KEY[s]}`}
          >
            {STATUS_LABEL[s]}
          </button>
        ))}
      </div>

      <label className="field">
        <span>Finding details</span>
        <textarea
          rows={5}
          value={rule.finding_details ?? ''}
          onChange={(e) => {
            const v = e.target.value;
            onChange((r) => ({ ...r, finding_details: v }));
          }}
        />
      </label>
      <label className="field">
        <span>Comments</span>
        <textarea
          rows={3}
          value={rule.comments ?? ''}
          onChange={(e) => {
            const v = e.target.value;
            onChange((r) => ({ ...r, comments: v }));
          }}
        />
      </label>

      <div className="field override">
        <span>Severity override</span>
        <div className="override-row">
          <select
            value={override?.severity ?? ''}
            onChange={(e) => setOverride(e.target.value as Severity | '', override?.reason ?? '')}
            aria-label="Override severity"
          >
            <option value="">None ({SEVERITY_LABEL[rule.severity ?? 'unknown']})</option>
            <option value="high">CAT I (high)</option>
            <option value="medium">CAT II (medium)</option>
            <option value="low">CAT III (low)</option>
          </select>
          {override && (
            <input
              placeholder="Justification (required for an override)"
              value={override.reason ?? ''}
              onChange={(e) => setOverride(override.severity as Severity, e.target.value)}
              aria-label="Override justification"
            />
          )}
        </div>
      </div>

      <Section title="Discussion" text={rule.discussion} />
      <Section title="Check text" text={rule.check_content} />
      <Section title="Fix text" text={rule.fix_text} />

      <dl className="facts">
        {rule.group_title && (
          <>
            <dt>Group title</dt>
            <dd>{rule.group_title}</dd>
          </>
        )}
        {!!rule.ccis?.length && (
          <>
            <dt>CCI</dt>
            <dd>{rule.ccis.join(', ')}</dd>
          </>
        )}
        {!!rule.legacy_ids?.length && (
          <>
            <dt>Legacy IDs</dt>
            <dd>{rule.legacy_ids.join(', ')}</dd>
          </>
        )}
        {rule.documentable && (
          <>
            <dt>Documentable</dt>
            <dd>{rule.documentable}</dd>
          </>
        )}
        {rule.weight && (
          <>
            <dt>Weight</dt>
            <dd>{rule.weight}</dd>
          </>
        )}
      </dl>

      {EXTRA_FIELDS.map(([k, label]) => {
        const v = rule[k];
        return typeof v === 'string' && v.trim() ? <Section key={k} title={label} text={v} /> : null;
      })}
    </article>
  );
}

function Section({ title, text }: { title: string; text?: string | null }) {
  if (!text?.trim()) return null;
  return (
    <section className="text-section">
      <h3>{title}</h3>
      <div className="prose">{text}</div>
    </section>
  );
}
