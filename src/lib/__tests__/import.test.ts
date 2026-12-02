import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { effectiveSeverity, type Checklist } from '../cklb';
import { checklistToCkl } from '../ckl';
import { importBytes } from '../importFile';
import { validateChecklist } from '../validate';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const fixture = (name: string) => new Uint8Array(readFileSync(join(FIXTURES, name)));
const enc = (s: string) => new TextEncoder().encode(s);

describe('XCCDF benchmark → CKLB', () => {
  const [imp] = importBytes('U_MOZ_Firefox_STIG_V6R7_Manual-xccdf.xml', fixture('firefox-mini-xccdf.xml'));
  const c = imp.checklist;
  const stig = c.stigs![0];
  const [r1, r2] = stig.rules!;

  it('builds a checklist that passes the DISA schema', () => {
    expect(imp.source).toBe('xccdf');
    expect(validateChecklist(c)).toEqual([]);
  });

  it('reads benchmark metadata', () => {
    expect(imp.fileName).toBe('U_MOZ_Firefox_STIG_V6R7_Manual.cklb');
    expect(stig.stig_id).toBe('MOZ_Firefox_STIG');
    expect(stig.display_name).toBe('Mozilla Firefox STIG');
    expect(stig.release_info).toBe('Release: 7 Benchmark Date: 05 Jan 2026');
    expect(stig.size).toBe(2);
    expect(stig.reference_identifier).toBe('5446');
  });

  it('reads rule fields, unpacking the escaped description tags', () => {
    expect(r1).toMatchObject({
      group_id: 'V-251545',
      group_title: 'SRG-APP-000456',
      rule_id: 'SV-251545r1117151',
      rule_id_src: 'SV-251545r1117151_rule',
      rule_version: 'FFOX-00-000001',
      severity: 'high',
      documentable: 'false',
      ccis: ['CCI-002605'],
      check_content_ref: { name: 'M', href: 'Mozilla_Firefox_2021_VERSION_STIG.xml' },
      status: 'not_reviewed',
      stig_uuid: stig.uuid,
      stig_ref: 'Mozilla Firefox Security Technical Implementation Guide :: Version 6, Release: 7 Benchmark Date: 05 Jan 2026',
    });
    expect(r1.discussion).toMatch(/^Using versions of an application that are not supported/);
    expect(r1.check_content).toContain('Help >> About Firefox');
    expect(r2.group_id).toBe('V-251546');
  });
});

describe('CKL → CKLB', () => {
  const [imp] = importBytes('web01.ckl', fixture('mini.ckl'));
  const c = imp.checklist;
  const [r1, r2] = c.stigs![0].rules!;

  it('converts to a schema-valid checklist', () => {
    expect(imp.source).toBe('ckl');
    expect(imp.fileName).toBe('web01.cklb');
    expect(validateChecklist(c)).toEqual([]);
  });

  it('keeps target data, statuses, notes and severity overrides', () => {
    expect(c.target_data).toMatchObject({ host_name: 'web01', ip_address: '10.0.0.5', role: 'Member Server' });
    expect(r1).toMatchObject({
      status: 'open',
      finding_details: 'Version 91 is end of life & unsupported.',
      comments: 'Ticket OPS-1',
      classification: 'Unclassified',
      legacy_ids: [],
      overrides: { severity: { severity: 'medium', reason: 'Kiosk host with no internet access.' } },
    });
    expect(effectiveSeverity(r1)).toBe('medium');
    expect(r2).toMatchObject({ status: 'not_a_finding', ccis: ['CCI-000366', 'CCI-001453'], overrides: {} });
  });

  it('round-trips through CKL export', () => {
    const xml = checklistToCkl(c);
    const [back] = importBytes('again.ckl', enc(xml));
    const strip = (x: Checklist) =>
      x.stigs![0].rules!.map(({ uuid: _u, stig_uuid: _s, ...rest }) => rest);
    expect(strip(back.checklist)).toEqual(strip(c));
    expect(back.checklist.target_data).toEqual(c.target_data);
    expect(back.checklist.stigs![0].uuid).toBe(c.stigs![0].uuid);
  });
});

describe('CKLB', () => {
  it('loads a valid file without warnings and keeps unknown fields', () => {
    const [xccdf] = importBytes('x.xml', fixture('firefox-mini-xccdf.xml'));
    const json = JSON.stringify({ ...xccdf.checklist, extra_tool_field: 1 });
    const [imp] = importBytes('host.cklb', enc(json));
    expect(imp.source).toBe('cklb');
    expect(imp.warnings).toEqual(['(root) has field "extra_tool_field" not in the schema']);
    expect((imp.checklist as unknown as Record<string, unknown>).extra_tool_field).toBe(1);
  });

  it('assigns uuids to rules that lack them', () => {
    const json = JSON.stringify({
      title: 't',
      id: '6f1d1b4e-8d1e-4f0a-9b7a-2f7c5d1e0a11',
      stigs: [{ stig_name: 's', display_name: 's', stig_id: 's', release_info: '', uuid: '6f1d1b4e-8d1e-4f0a-9b7a-2f7c5d1e0a12', size: 1, rules: [{ rule_title: 'x' }] }],
    });
    const [imp] = importBytes('t.cklb', enc(json));
    expect(imp.checklist.stigs![0].rules![0].uuid).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('rejects JSON that is not a checklist', () => {
    expect(() => importBytes('x.json', enc('{"hello": 1}'))).toThrow(/stigs/);
    expect(() => importBytes('x.json', enc('{bad'))).toThrow(/Not valid JSON/);
  });
});

describe('zip files', () => {
  it('finds benchmarks and checklists, including inside nested zips, and skips other XML', () => {
    const inner = zipSync({ 'nested/web01.ckl': fixture('mini.ckl') });
    const outer = zipSync({
      'U_Firefox/U_MOZ_Firefox_STIG_V6R7_Manual-xccdf.xml': fixture('firefox-mini-xccdf.xml'),
      'U_Firefox/STIG_unclass.xsl': enc('<xsl:stylesheet/>'),
      'U_Firefox/other.xml': enc('<notastig/>'),
      'inner.zip': inner,
    });
    const found = importBytes('bundle.zip', outer);
    expect(found.map((f) => f.source).sort()).toEqual(['ckl', 'xccdf']);
    expect(found.find((f) => f.source === 'ckl')!.origin).toBe('bundle.zip › inner.zip › nested/web01.ckl');
  });

  it('errors when nothing usable is inside', () => {
    expect(() => importBytes('empty.zip', zipSync({ 'readme.xml': enc('<x/>') }))).toThrow(/No checklists/);
  });
});
