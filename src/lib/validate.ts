import Ajv2019 from 'ajv/dist/2019';
import addFormats from 'ajv-formats';
import schema from '../../schemas/SV3_CKLB_1_0_JSON_SCHEMA.json';

// The DISA schema has a few quirks (a "Description" keyword with a capital D,
// a duplicated property), so strict mode is off.
const ajv = new Ajv2019({ allErrors: true, strict: false });
addFormats(ajv);
const validateFn = ajv.compile(schema as object);

const MAX_ISSUES = 200;

/**
 * Validate against the DISA CKLB 1.0 schema. Returns human-readable issues; empty when valid.
 * Extra fields (common in files from newer STIG Viewer releases and other tools) are
 * grouped per field, e.g. `/stigs/N/rules/N has field "srg_id" not in the schema (34×)`.
 */
export function validateChecklist(data: unknown): string[] {
  if (validateFn(data)) return [];
  const errors = validateFn.errors ?? [];
  const extras = new Map<string, number>();
  const issues: string[] = [];
  for (const e of errors) {
    const where = e.instancePath || '(root)';
    if (e.keyword === 'additionalProperties') {
      const prop = (e.params as { additionalProperty: string }).additionalProperty;
      const key = `${where.replace(/\/\d+(?=\/|$)/g, '/N')} has field "${prop}" not in the schema`;
      extras.set(key, (extras.get(key) ?? 0) + 1);
      continue;
    }
    const detail =
      e.keyword === 'enum' ? `: ${(e.params as { allowedValues: unknown[] }).allowedValues.join(', ')}` : '';
    issues.push(`${where} ${e.message ?? 'is invalid'}${detail}`);
  }
  for (const [key, n] of extras) issues.push(n > 1 ? `${key} (${n}×)` : key);
  if (issues.length > MAX_ISSUES) return [...issues.slice(0, MAX_ISSUES), `…and ${issues.length - MAX_ISSUES} more`];
  return issues;
}
