// Small DOM helpers that match on localName, so XCCDF namespaces/prefixes don't matter.

export function parseXml(text: string): Document {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const err = doc.getElementsByTagName('parsererror')[0];
  if (err) throw new Error(`Invalid XML: ${(err.textContent ?? '').trim().slice(0, 200)}`);
  return doc;
}

export const kids = (el: Element | null | undefined, name: string): Element[] =>
  el ? Array.from(el.children).filter((c) => c.localName === name) : [];

export const kid = (el: Element | null | undefined, name: string): Element | undefined =>
  el ? Array.from(el.children).find((c) => c.localName === name) : undefined;

/** Trimmed text content (for identifiers and short values). */
export const txt = (el: Element | null | undefined): string => (el?.textContent ?? '').trim();

/** Untrimmed text content (for free text that users wrote). */
export const raw = (el: Element | null | undefined): string => el?.textContent ?? '';

// XML 1.0 forbids most C0 control characters, even escaped.
// eslint-disable-next-line no-control-regex
const INVALID_XML_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

export function escapeXml(s: string): string {
  return s
    .replace(INVALID_XML_CHARS, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Decode one level of XML entities (single pass, so "&amp;lt;" becomes "&lt;"). */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|quot|apos|amp);/gi, (m, e: string) => {
    const l = e.toLowerCase();
    switch (l) {
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'quot':
        return '"';
      case 'apos':
        return "'";
      case 'amp':
        return '&';
    }
    try {
      return String.fromCodePoint(l.startsWith('#x') ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10));
    } catch {
      return m;
    }
  });
}
