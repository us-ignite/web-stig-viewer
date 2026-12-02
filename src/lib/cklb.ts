// Types and helpers for the STIG Viewer 3 checklist format (CKLB 1.0).
// Shapes follow schemas/SV3_CKLB_1_0_JSON_SCHEMA.json from DISA.

export type Status = 'not_reviewed' | 'not_applicable' | 'open' | 'not_a_finding';
export type Severity = 'unknown' | 'low' | 'medium' | 'high';

export const STATUSES: Status[] = ['open', 'not_a_finding', 'not_applicable', 'not_reviewed'];
export const STATUS_LABEL: Record<Status, string> = {
  open: 'Open',
  not_a_finding: 'Not a Finding',
  not_applicable: 'Not Applicable',
  not_reviewed: 'Not Reviewed',
};

export const SEVERITIES: Severity[] = ['high', 'medium', 'low', 'unknown'];
export const SEVERITY_LABEL: Record<Severity, string> = {
  high: 'CAT I',
  medium: 'CAT II',
  low: 'CAT III',
  unknown: 'Unknown',
};

export interface TargetData {
  target_type?: string;
  host_name?: string;
  ip_address?: string;
  mac_address?: string;
  fqdn?: string;
  comments?: string;
  role?: string;
  is_web_database?: boolean;
  technology_area?: string;
  web_db_site?: string;
  web_db_instance?: string;
}

export interface GroupTreeNode {
  id?: string;
  title?: string;
  description?: string;
}

/** An override of one rule property, e.g. overrides.severity = { severity: 'low', reason: '...' } */
export interface Override {
  reason?: string;
  [property: string]: string | undefined;
}

export interface StigRule {
  uuid?: string;
  stig_uuid?: string;
  group_id?: string;
  group_id_src?: string;
  rule_id?: string;
  rule_id_src?: string;
  target_key?: string | null;
  stig_ref?: string | null;
  weight?: string;
  classification?: string;
  severity?: Severity;
  rule_version?: string;
  rule_title?: string;
  fix_text?: string;
  reference_identifier?: string | null;
  group_title?: string;
  false_positives?: string;
  false_negatives?: string;
  discussion?: string;
  check_content?: string | null;
  documentable?: string;
  mitigations?: string;
  potential_impacts?: string;
  third_party_tools?: string;
  mitigation_control?: string;
  responsibility?: string;
  security_override_guidance?: string;
  ia_controls?: string;
  check_content_ref?: { name?: string; href?: string } | null;
  legacy_ids?: string[];
  ccis?: string[];
  group_tree?: GroupTreeNode[];
  createdAt?: string;
  updatedAt?: string;
  status?: Status;
  overrides?: Record<string, Override>;
  comments?: string;
  finding_details?: string;
  STIGUuid?: string;
}

export interface Stig {
  stig_name: string;
  display_name: string;
  stig_id: string;
  release_info: string;
  uuid: string;
  reference_identifier?: string | null;
  size: number;
  rules?: StigRule[];
}

export interface Checklist {
  title: string;
  id: string;
  cklb_version?: '1.0';
  active?: boolean;
  mode?: number;
  has_path?: boolean;
  target_data?: TargetData;
  stigs?: Stig[];
}

/** RFC 4122 v4 UUID. crypto.randomUUID only exists in secure contexts (https/localhost). */
export function newUuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const isUuid = (s: string | undefined | null): s is string =>
  !!s && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

export function normalizeSeverity(s: string | null | undefined): Severity {
  const v = (s ?? '').trim().toLowerCase();
  return v === 'high' || v === 'medium' || v === 'low' ? v : 'unknown';
}

export const ruleStatus = (r: StigRule): Status => r.status ?? 'not_reviewed';

/** Severity after any override has been applied. */
export function effectiveSeverity(r: StigRule): Severity {
  const o = r.overrides?.severity?.severity;
  return o ? normalizeSeverity(o) : (r.severity ?? 'unknown');
}

export const displayName = (stigName: string) =>
  stigName.replace(/Security Technical Implementation Guide/i, 'STIG').trim();

export function defaultTargetData(): TargetData {
  return {
    target_type: 'Computing',
    host_name: '',
    ip_address: '',
    mac_address: '',
    fqdn: '',
    comments: '',
    role: 'None',
    is_web_database: false,
    technology_area: '',
    web_db_site: '',
    web_db_instance: '',
  };
}

export const stripExt = (name: string) => name.replace(/\.[^./\\]+$/, '');

export interface Stats {
  total: number;
  byStatus: Record<Status, number>;
  /** Count of rules per effective severity, and how many of those are open. */
  bySeverity: Record<Severity, { total: number; open: number }>;
}

export function computeStats(rules: Iterable<StigRule>): Stats {
  const s: Stats = {
    total: 0,
    byStatus: { open: 0, not_a_finding: 0, not_applicable: 0, not_reviewed: 0 },
    bySeverity: {
      high: { total: 0, open: 0 },
      medium: { total: 0, open: 0 },
      low: { total: 0, open: 0 },
      unknown: { total: 0, open: 0 },
    },
  };
  for (const r of rules) {
    const st = ruleStatus(r);
    const sev = effectiveSeverity(r);
    s.total++;
    s.byStatus[st]++;
    s.bySeverity[sev].total++;
    if (st === 'open') s.bySeverity[sev].open++;
  }
  return s;
}

/**
 * Fill in what the editor needs to address rules: an array of STIGs and a uuid
 * on every rule. Adds only fields the schema allows.
 */
export function normalizeChecklist(c: Checklist): Checklist {
  return {
    ...c,
    stigs: (c.stigs ?? []).map((s) => ({
      ...s,
      rules: (s.rules ?? []).map((r) => (r.uuid ? r : { ...r, uuid: newUuid() })),
    })),
  };
}
