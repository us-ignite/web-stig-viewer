import { memo, useEffect, useRef } from 'react';
import { effectiveSeverity, ruleStatus, SEVERITY_LABEL, STATUS_LABEL, type StigRule } from '../lib/cklb';

export interface Row {
  /** Index of the rule's STIG within the checklist. */
  si: number;
  rule: StigRule;
}

interface Props {
  rows: Row[];
  selected: string | null;
  onSelect: (uuid: string) => void;
}

export const RuleList = memo(function RuleList({ rows, selected, onSelect }: Props) {
  return (
    <div className="rule-list" role="listbox" aria-label="Rules">
      {rows.map(({ rule }) => (
        <RuleRow key={rule.uuid} rule={rule} active={rule.uuid === selected} onSelect={onSelect} />
      ))}
      {rows.length === 0 && <div className="empty">No rules match the filters.</div>}
    </div>
  );
});

const RuleRow = memo(function RuleRow({
  rule,
  active,
  onSelect,
}: {
  rule: StigRule;
  active: boolean;
  onSelect: (uuid: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [active]);
  const status = ruleStatus(rule);
  const sev = effectiveSeverity(rule);
  return (
    <div
      ref={ref}
      role="option"
      aria-selected={active}
      className={`rule-row${active ? ' active' : ''}`}
      onClick={() => rule.uuid && onSelect(rule.uuid)}
    >
      <div className="rule-row-top">
        <span className={`sev-badge sev-${sev}`}>{SEVERITY_LABEL[sev]}</span>
        <span className="rid">{rule.group_id}</span>
        <span className="rver">{rule.rule_version}</span>
        <span className={`status-pill st-${status}`}>{STATUS_LABEL[status]}</span>
      </div>
      <div className="rule-row-title">{rule.rule_title}</div>
    </div>
  );
});
