// Build a new CKLB checklist from a DISA STIG XCCDF benchmark (the *-xccdf.xml in a STIG zip).

import {
  defaultTargetData,
  displayName,
  newUuid,
  normalizeSeverity,
  stripExt,
  type Checklist,
  type GroupTreeNode,
  type Stig,
  type StigRule,
} from './cklb';
import { decodeEntities, kid, kids, raw, txt } from './xml';

const GROUP_PREFIX = /^xccdf_mil\.disa\.stig_group_/;
const RULE_PREFIX = /^xccdf_mil\.disa\.stig_rule_/;

/** The Benchmark element, either at the root or inside a SCAP data stream. */
export function findBenchmark(doc: Document): Element | undefined {
  if (doc.documentElement.localName === 'Benchmark') return doc.documentElement;
  return doc.getElementsByTagNameNS('*', 'Benchmark')[0];
}

/** DISA packs rule metadata into escaped pseudo-tags inside <description>. */
function descField(desc: string, tag: string): string {
  const m = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(desc);
  return m ? decodeEntities(m[1]).trim() : '';
}

export function benchmarkToStig(bench: Element): Stig {
  const stigUuid = newUuid();
  const title = txt(kid(bench, 'title'));
  const version = txt(kid(bench, 'version'));
  const releaseInfo = txt(
    kids(bench, 'plain-text').find((p) => p.getAttribute('id') === 'release-info'),
  );
  const stigRef = `${title} :: Version ${version}, ${releaseInfo}`;
  const rules: StigRule[] = [];

  const walk = (parent: Element, tree: GroupTreeNode[]) => {
    for (const group of kids(parent, 'Group')) {
      const path = [
        ...tree,
        {
          id: group.getAttribute('id') ?? '',
          title: txt(kid(group, 'title')),
          description: raw(kid(group, 'description')).trim(),
        },
      ];
      for (const rule of kids(group, 'Rule')) rules.push(toRule(group, rule, path, stigUuid, stigRef));
      walk(group, path);
    }
  };
  walk(bench, []);

  return {
    stig_name: title,
    display_name: displayName(title),
    stig_id: bench.getAttribute('id') ?? '',
    release_info: releaseInfo,
    uuid: stigUuid,
    reference_identifier: rules[0]?.reference_identifier ?? null,
    size: rules.length,
    rules,
  };
}

function toRule(
  group: Element,
  rule: Element,
  tree: GroupTreeNode[],
  stigUuid: string,
  stigRef: string,
): StigRule {
  const groupIdSrc = group.getAttribute('id') ?? '';
  const ruleIdSrc = rule.getAttribute('id') ?? '';
  const desc = raw(kid(rule, 'description'));
  const tagged = desc.includes('<VulnDiscussion>');
  const identifier = txt(kid(kid(rule, 'reference'), 'identifier')) || null;
  const idents = kids(rule, 'ident');
  const identsFor = (re: RegExp) =>
    idents.filter((i) => re.test(i.getAttribute('system') ?? '')).map((i) => txt(i)).filter(Boolean);
  const check = kid(rule, 'check');
  const ccRef = kid(check, 'check-content-ref');

  return {
    uuid: newUuid(),
    stig_uuid: stigUuid,
    group_id: groupIdSrc.replace(GROUP_PREFIX, ''),
    group_id_src: groupIdSrc,
    rule_id: ruleIdSrc.replace(RULE_PREFIX, '').replace(/_rule$/, ''),
    rule_id_src: ruleIdSrc,
    target_key: identifier,
    stig_ref: stigRef,
    weight: rule.getAttribute('weight') ?? '10.0',
    classification: 'Unclassified',
    severity: normalizeSeverity(rule.getAttribute('severity')),
    rule_version: txt(kid(rule, 'version')),
    rule_title: txt(kid(rule, 'title')),
    fix_text: raw(kid(rule, 'fixtext')).trim(),
    reference_identifier: identifier,
    group_title: txt(kid(group, 'title')),
    false_positives: descField(desc, 'FalsePositives'),
    false_negatives: descField(desc, 'FalseNegatives'),
    discussion: tagged ? descField(desc, 'VulnDiscussion') : decodeEntities(desc).trim(),
    check_content: raw(kid(check, 'check-content')).trim(),
    documentable: descField(desc, 'Documentable'),
    mitigations: descField(desc, 'Mitigations'),
    potential_impacts: descField(desc, 'PotentialImpacts'),
    third_party_tools: descField(desc, 'ThirdPartyTools'),
    mitigation_control: descField(desc, 'MitigationControl'),
    responsibility: descField(desc, 'Responsibility'),
    security_override_guidance: descField(desc, 'SeverityOverrideGuidance'),
    ia_controls: descField(desc, 'IAControls'),
    check_content_ref: ccRef
      ? { name: ccRef.getAttribute('name') ?? '', href: ccRef.getAttribute('href') ?? '' }
      : null,
    legacy_ids: identsFor(/legacy/i),
    ccis: identsFor(/cci/i),
    group_tree: tree,
    status: 'not_reviewed',
    overrides: {},
    comments: '',
    finding_details: '',
  };
}

export function xccdfToChecklist(doc: Document, fileName: string): Checklist {
  const bench = findBenchmark(doc);
  if (!bench) throw new Error('No XCCDF Benchmark element found');
  return {
    title: stripExt(fileName).replace(/[-_]xccdf$/i, ''),
    id: newUuid(),
    cklb_version: '1.0',
    target_data: defaultTargetData(),
    stigs: [benchmarkToStig(bench)],
  };
}
