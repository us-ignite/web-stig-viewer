// Convert between legacy STIG Viewer 2 checklists (.ckl, XML) and CKLB.

import {
  displayName,
  isUuid,
  newUuid,
  normalizeSeverity,
  stripExt,
  type Checklist,
  type Status,
  type Stig,
  type StigRule,
  type TargetData,
} from './cklb';
import { escapeXml, kid, kids, raw, txt } from './xml';

const STATUS_FROM_CKL: Record<string, Status> = {
  NotAFinding: 'not_a_finding',
  Open: 'open',
  Not_Applicable: 'not_applicable',
  Not_Reviewed: 'not_reviewed',
};
const STATUS_TO_CKL: Record<Status, string> = {
  not_a_finding: 'NotAFinding',
  open: 'Open',
  not_applicable: 'Not_Applicable',
  not_reviewed: 'Not_Reviewed',
};

const classFromCkl = (c: string) => (/^unclass$/i.test(c) ? 'Unclassified' : c);
const classToCkl = (c: string) => (/^unclassified$/i.test(c) ? 'Unclass' : c);

// ---------------------------------------------------------------- import

export function cklToChecklist(doc: Document, fileName: string): Checklist {
  const root = doc.documentElement;
  if (root.localName !== 'CHECKLIST') throw new Error('Not a STIG Viewer .ckl file (no CHECKLIST root)');
  const asset = kid(root, 'ASSET');
  const a = (n: string) => txt(kid(asset, n));

  const target_data: TargetData = {
    target_type: a('ASSET_TYPE') || 'Computing',
    host_name: a('HOST_NAME'),
    ip_address: a('HOST_IP'),
    mac_address: a('HOST_MAC'),
    fqdn: a('HOST_FQDN'),
    comments: raw(kid(asset, 'TARGET_COMMENT')),
    role: a('ROLE') || 'None',
    is_web_database: a('WEB_OR_DATABASE') === 'true',
    technology_area: a('TECH_AREA'),
    web_db_site: a('WEB_DB_SITE'),
    web_db_instance: a('WEB_DB_INSTANCE'),
  };

  const stigs: Stig[] = kids(kid(root, 'STIGS'), 'iSTIG').map((istig) => {
    const info = new Map<string, string>();
    for (const d of kids(kid(istig, 'STIG_INFO'), 'SI_DATA')) {
      info.set(txt(kid(d, 'SID_NAME')), txt(kid(d, 'SID_DATA')));
    }
    const uuid = info.get('uuid');
    const stigUuid = isUuid(uuid) ? uuid : newUuid();
    const title = info.get('title') ?? '';
    const rules = kids(istig, 'VULN').map((v) => vulnToRule(v, stigUuid));
    return {
      stig_name: title,
      display_name: displayName(title),
      stig_id: info.get('stigid') ?? '',
      release_info: info.get('releaseinfo') ?? '',
      uuid: stigUuid,
      reference_identifier: rules[0]?.reference_identifier ?? null,
      size: rules.length,
      rules,
    };
  });

  return { title: stripExt(fileName), id: newUuid(), cklb_version: '1.0', target_data, stigs };
}

function vulnToRule(v: Element, stigUuid: string): StigRule {
  const attrs = new Map<string, string[]>();
  for (const sd of kids(v, 'STIG_DATA')) {
    const k = txt(kid(sd, 'VULN_ATTRIBUTE'));
    const list = attrs.get(k) ?? [];
    list.push(raw(kid(sd, 'ATTRIBUTE_DATA')));
    attrs.set(k, list);
  }
  const one = (k: string) => attrs.get(k)?.[0] ?? '';
  const many = (k: string) => (attrs.get(k) ?? []).map((s) => s.trim()).filter(Boolean);
  const groupId = one('Vuln_Num').trim();
  const ruleId = one('Rule_ID').trim();
  const targetKey = one('TargetKey').trim() || null;
  const sevOverride = txt(kid(v, 'SEVERITY_OVERRIDE'));
  const ccr = one('Check_Content_Ref').trim();

  return {
    uuid: newUuid(),
    stig_uuid: stigUuid,
    group_id: groupId,
    group_id_src: groupId,
    rule_id: ruleId.replace(/_rule$/, ''),
    rule_id_src: ruleId,
    target_key: targetKey,
    stig_ref: one('STIGRef').trim() || null,
    weight: one('Weight').trim() || '10.0',
    classification: classFromCkl(one('Class').trim()),
    severity: normalizeSeverity(one('Severity')),
    rule_version: one('Rule_Ver').trim(),
    rule_title: one('Rule_Title').trim(),
    fix_text: one('Fix_Text'),
    reference_identifier: targetKey,
    group_title: one('Group_Title').trim(),
    false_positives: one('False_Positives'),
    false_negatives: one('False_Negatives'),
    discussion: one('Vuln_Discuss'),
    check_content: one('Check_Content'),
    documentable: one('Documentable'),
    mitigations: one('Mitigations'),
    potential_impacts: one('Potential_Impact'),
    third_party_tools: one('Third_Party_Tools'),
    mitigation_control: one('Mitigation_Control'),
    responsibility: one('Responsibility'),
    security_override_guidance: one('Security_Override_Guidance'),
    ia_controls: one('IA_Controls'),
    check_content_ref: ccr ? { name: ccr, href: '' } : null,
    legacy_ids: many('LEGACY_ID'),
    ccis: many('CCI_REF'),
    group_tree: [
      { id: groupId, title: one('Group_Title').trim(), description: '<GroupDescription></GroupDescription>' },
    ],
    status: STATUS_FROM_CKL[txt(kid(v, 'STATUS'))] ?? 'not_reviewed',
    overrides:
      sevOverride && normalizeSeverity(sevOverride) !== 'unknown'
        ? { severity: { severity: normalizeSeverity(sevOverride), reason: raw(kid(v, 'SEVERITY_JUSTIFICATION')) } }
        : {},
    comments: raw(kid(v, 'COMMENTS')),
    finding_details: raw(kid(v, 'FINDING_DETAILS')),
  };
}

// ---------------------------------------------------------------- export

const el = (indent: string, name: string, value: string | undefined | null) =>
  value ? `${indent}<${name}>${escapeXml(value)}</${name}>` : `${indent}<${name}></${name}>`;

export function checklistToCkl(c: Checklist): string {
  const t = c.target_data ?? {};
  const stigs = c.stigs ?? [];
  const out: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!--Generated by web-stig-viewer from a CKLB checklist-->',
    '<CHECKLIST>',
    '\t<ASSET>',
    el('\t\t', 'ROLE', t.role || 'None'),
    el('\t\t', 'ASSET_TYPE', t.target_type || 'Computing'),
    el('\t\t', 'MARKING', 'CUI'),
    el('\t\t', 'HOST_NAME', t.host_name),
    el('\t\t', 'HOST_IP', t.ip_address),
    el('\t\t', 'HOST_MAC', t.mac_address),
    el('\t\t', 'HOST_FQDN', t.fqdn),
    el('\t\t', 'TARGET_COMMENT', t.comments),
    el('\t\t', 'TECH_AREA', t.technology_area),
    el('\t\t', 'TARGET_KEY', stigs[0]?.reference_identifier ?? ''),
    el('\t\t', 'WEB_OR_DATABASE', t.is_web_database ? 'true' : 'false'),
    el('\t\t', 'WEB_DB_SITE', t.web_db_site),
    el('\t\t', 'WEB_DB_INSTANCE', t.web_db_instance),
    '\t</ASSET>',
    '\t<STIGS>',
  ];

  for (const s of stigs) {
    const rules = s.rules ?? [];
    const version = /Version\s+(\d+)/i.exec(rules[0]?.stig_ref ?? '')?.[1] ?? '';
    out.push('\t\t<iSTIG>', '\t\t\t<STIG_INFO>');
    const info: [string, string][] = [
      ['version', version],
      ['classification', 'UNCLASSIFIED'],
      ['customname', ''],
      ['stigid', s.stig_id],
      ['description', ''],
      ['filename', ''],
      ['releaseinfo', s.release_info],
      ['title', s.stig_name],
      ['uuid', s.uuid],
      ['notice', 'terms-of-use'],
      ['source', ''],
    ];
    for (const [k, v] of info) {
      out.push('\t\t\t\t<SI_DATA>', el('\t\t\t\t\t', 'SID_NAME', k));
      if (v) out.push(el('\t\t\t\t\t', 'SID_DATA', v));
      out.push('\t\t\t\t</SI_DATA>');
    }
    out.push('\t\t\t</STIG_INFO>');
    for (const r of rules) out.push(...ruleToVuln(r, s));
    out.push('\t\t</iSTIG>');
  }
  out.push('\t</STIGS>', '</CHECKLIST>', '');
  return out.join('\n');
}

function ruleToVuln(r: StigRule, s: Stig): string[] {
  const data: [string, string | null | undefined][] = [
    ['Vuln_Num', r.group_id],
    ['Severity', r.severity ?? 'unknown'],
    ['Group_Title', r.group_title],
    ['Rule_ID', r.rule_id_src || r.rule_id],
    ['Rule_Ver', r.rule_version],
    ['Rule_Title', r.rule_title],
    ['Vuln_Discuss', r.discussion],
    ['IA_Controls', r.ia_controls],
    ['Check_Content', r.check_content],
    ['Fix_Text', r.fix_text],
    ['False_Positives', r.false_positives],
    ['False_Negatives', r.false_negatives],
    ['Documentable', r.documentable],
    ['Mitigations', r.mitigations],
    ['Potential_Impact', r.potential_impacts],
    ['Third_Party_Tools', r.third_party_tools],
    ['Mitigation_Control', r.mitigation_control],
    ['Responsibility', r.responsibility],
    ['Security_Override_Guidance', r.security_override_guidance],
    ['Check_Content_Ref', r.check_content_ref?.name],
    ['Weight', r.weight],
    ['Class', classToCkl(r.classification ?? 'Unclassified')],
    ['STIGRef', r.stig_ref],
    ['TargetKey', r.target_key ?? r.reference_identifier],
    ['STIG_UUID', s.uuid],
    ...(r.legacy_ids ?? []).map((id): [string, string] => ['LEGACY_ID', id]),
    ...(r.ccis ?? []).map((id): [string, string] => ['CCI_REF', id]),
  ];
  const sevOverride = r.overrides?.severity;
  return [
    '\t\t\t<VULN>',
    ...data.flatMap(([k, v]) => [
      '\t\t\t\t<STIG_DATA>',
      el('\t\t\t\t\t', 'VULN_ATTRIBUTE', k),
      el('\t\t\t\t\t', 'ATTRIBUTE_DATA', v),
      '\t\t\t\t</STIG_DATA>',
    ]),
    el('\t\t\t\t', 'STATUS', STATUS_TO_CKL[r.status ?? 'not_reviewed']),
    el('\t\t\t\t', 'FINDING_DETAILS', r.finding_details),
    el('\t\t\t\t', 'COMMENTS', r.comments),
    el('\t\t\t\t', 'SEVERITY_OVERRIDE', sevOverride?.severity),
    el('\t\t\t\t', 'SEVERITY_JUSTIFICATION', sevOverride?.reason),
    '\t\t\t</VULN>',
  ];
}
