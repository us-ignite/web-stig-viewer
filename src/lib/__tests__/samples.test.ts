// Optional check against real files that aren't committed (DISA STIG zips, SV3 .cklb exports, .ckl files).
// Run with:  STIG_SAMPLES=/path/to/folder npm test
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { importBytes } from '../importFile';
import { validateChecklist } from '../validate';

const dir = process.env.STIG_SAMPLES;
const files = dir ? readdirSync(dir).filter((f) => /\.(zip|xml|ckl|cklb)$/i.test(f)) : [];

describe.skipIf(!dir)('sample files', () => {
  it.each(files)('%s', (name) => {
    const found = importBytes(name, new Uint8Array(readFileSync(join(dir!, name))));
    expect(found.length).toBeGreaterThan(0);
    for (const f of found) {
      const rules = f.checklist.stigs!.flatMap((s) => s.rules ?? []);
      console.log(`${f.origin}: ${f.source}, ${rules.length} rules, ${f.warnings.length} schema issues on load`);
      if (f.warnings.length) console.log('  ' + f.warnings.slice(0, 5).join('\n  '));
      expect(rules.length).toBeGreaterThan(0);
      expect(rules.every((r) => r.uuid && r.rule_title)).toBe(true);
      // Converted files must always come out schema-valid.
      if (f.source !== 'cklb') expect(validateChecklist(f.checklist)).toEqual([]);
    }
  });
});
