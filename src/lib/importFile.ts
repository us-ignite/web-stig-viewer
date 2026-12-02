import { unzipSync } from 'fflate';
import { normalizeChecklist, type Checklist } from './cklb';
import { cklToChecklist } from './ckl';
import { validateChecklist } from './validate';
import { findBenchmark, xccdfToChecklist } from './xccdf';
import { parseXml } from './xml';

export type SourceKind = 'cklb' | 'ckl' | 'xccdf';

export interface Imported {
  /** File name the checklist should be saved under (always .cklb). */
  fileName: string;
  source: SourceKind;
  /** Where it came from, e.g. "bundle.zip › U_Foo_STIG-xccdf.xml". */
  origin: string;
  checklist: Checklist;
  /** Schema issues in the file as loaded. Only CKLB input is checked; converted files are built to the schema. */
  warnings: string[];
}

const MAX_ZIP_DEPTH = 3;

export async function importFile(file: File): Promise<Imported[]> {
  return importBytes(file.name, new Uint8Array(await file.arrayBuffer()));
}

/** Import one file's bytes. Zips are searched (including nested zips) for checklists and XCCDF benchmarks. */
export function importBytes(name: string, bytes: Uint8Array, depth = 0, origin = name): Imported[] {
  if (isZip(bytes)) {
    if (depth >= MAX_ZIP_DEPTH) return [];
    const entries = unzipSync(bytes, {
      filter: (f) => !f.name.startsWith('__MACOSX/') && /\.(zip|xml|ckl|cklb)$/i.test(f.name),
    });
    const found: Imported[] = [];
    for (const [path, data] of Object.entries(entries)) {
      const base = path.split('/').pop() ?? path;
      try {
        found.push(...importBytes(base, data, depth + 1, `${origin} › ${path}`));
      } catch {
        // Zips hold other XML (OVAL, stylesheets, etc.). Skip anything that isn't a STIG or checklist.
      }
    }
    if (depth === 0 && found.length === 0) {
      throw new Error('No checklists (.cklb/.ckl) or STIG XCCDF benchmarks found in the zip');
    }
    return found;
  }

  const text = new TextDecoder('utf-8').decode(bytes).replace(/^﻿/, '');
  const head = text.trimStart();
  const base = name.replace(/\.[^.]+$/, '');

  if (head.startsWith('{')) {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch (e) {
      throw new Error(`Not valid JSON: ${(e as Error).message}`);
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('JSON is not a CKLB checklist');
    const warnings = validateChecklist(data);
    const c = data as Checklist;
    if (!Array.isArray(c.stigs)) throw new Error('JSON has no "stigs" array; not a CKLB checklist');
    return [{ fileName: `${base}.cklb`, source: 'cklb', origin, checklist: normalizeChecklist(c), warnings }];
  }

  if (head.startsWith('<')) {
    const doc = parseXml(text);
    if (doc.documentElement.localName === 'CHECKLIST') {
      return [{ fileName: `${base}.cklb`, source: 'ckl', origin, checklist: cklToChecklist(doc, name), warnings: [] }];
    }
    if (findBenchmark(doc)) {
      const checklist = xccdfToChecklist(doc, name);
      return [{ fileName: `${checklist.title}.cklb`, source: 'xccdf', origin, checklist, warnings: [] }];
    }
    throw new Error(`Unrecognized XML (root element <${doc.documentElement.localName}>)`);
  }

  throw new Error('Unrecognized file type. Expected .cklb, .ckl, XCCDF .xml, or .zip');
}

const isZip = (b: Uint8Array) => b.length > 3 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
