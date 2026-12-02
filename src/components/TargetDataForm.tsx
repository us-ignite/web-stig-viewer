import type { TargetData } from '../lib/cklb';

interface Props {
  value: TargetData;
  onChange: (patch: Partial<TargetData>) => void;
}

const ROLES = ['None', 'Workstation', 'Member Server', 'Domain Controller'];

export function TargetDataForm({ value: t, onChange }: Props) {
  const text = (key: keyof TargetData, label: string, placeholder?: string) => (
    <label className="field">
      <span>{label}</span>
      <input
        value={(t[key] as string | undefined) ?? ''}
        placeholder={placeholder}
        onChange={(e) => onChange({ [key]: e.target.value })}
      />
    </label>
  );

  return (
    <div className="target-form">
      <label className="field">
        <span>Asset type</span>
        <select value={t.target_type || 'Computing'} onChange={(e) => onChange({ target_type: e.target.value })}>
          <option>Computing</option>
          <option>Non-Computing</option>
        </select>
      </label>
      <label className="field">
        <span>Role</span>
        <select value={t.role || 'None'} onChange={(e) => onChange({ role: e.target.value })}>
          {!ROLES.includes(t.role || 'None') && <option>{t.role}</option>}
          {ROLES.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      {text('host_name', 'Host name')}
      {text('ip_address', 'IP address')}
      {text('mac_address', 'MAC address')}
      {text('fqdn', 'FQDN')}
      {text('technology_area', 'Technology area')}
      <label className="field checkbox">
        <input
          type="checkbox"
          checked={!!t.is_web_database}
          onChange={(e) => onChange({ is_web_database: e.target.checked })}
        />
        <span>Website or database STIG</span>
      </label>
      {t.is_web_database && text('web_db_site', 'Site')}
      {t.is_web_database && text('web_db_instance', 'Instance')}
      <label className="field wide">
        <span>Comments</span>
        <textarea rows={2} value={t.comments ?? ''} onChange={(e) => onChange({ comments: e.target.value })} />
      </label>
    </div>
  );
}
