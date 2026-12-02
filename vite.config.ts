import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Production-only Content Security Policy. `connect-src 'none'` guarantees the
// built page cannot send checklist data anywhere. Ajv compiles the schema
// validator at runtime, which needs 'unsafe-eval'.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const cspPlugin: Plugin = {
  name: 'inject-csp',
  apply: 'build',
  transformIndexHtml(html) {
    return html.replace(
      '<meta charset="UTF-8" />',
      `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
    );
  },
};

export default defineConfig({
  // Relative asset paths so the build works from any static host or sub-path.
  base: './',
  plugins: [react(), cspPlugin],
  test: {
    environment: 'jsdom',
  },
});
