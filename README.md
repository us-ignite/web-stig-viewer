# STIG Checklist Viewer

A static, browser-only viewer and editor for DISA STIG checklists. Drop files on the page, review rules, record findings, and save. There is no server: files are read in the browser and never uploaded.

## What it opens

| File | What happens |
| --- | --- |
| `.cklb` | STIG Viewer 3 checklist. Opened as is and checked against the DISA schema. |
| `.ckl` | STIG Viewer 2 checklist. Converted to CKLB. |
| `*-xccdf.xml` | DISA STIG benchmark. Starts a new, unreviewed checklist. |
| `.zip` | DISA STIG download, or any zip holding the files above (nested zips too). |

## Editing

- Set a rule's status (Open, Not a Finding, Not Applicable, Not Reviewed), finding details, comments, and a severity override with justification.
- Edit target data: host name, IP, MAC, FQDN, role, and so on.
- Filter by status and severity, and search IDs, titles, CCIs and comments.
- Keyboard: `j`/`k` or arrow keys move between rules; `o` `n` `a` `r` set the status.
- Work is autosaved to the browser's IndexedDB and survives reloads. **Save .cklb** downloads the checklist; **Export .ckl** downloads it in the legacy format.

## Development

Requires Node 18.19+.

```sh
npm install
npm run dev        # dev server
npm test           # unit tests
npm run build      # static site in dist/
npm run preview    # serve dist/ locally
```

`dist/` can be served from any static host or sub-path (asset paths are relative). Opening `dist/index.html` straight from disk (`file://`) does not work, because browsers block module scripts there.

The production build adds a Content Security Policy with `connect-src 'none'`, so the page cannot send data anywhere. It allows `'unsafe-eval'`, which Ajv needs to compile the schema validator.

To test the importers against real files that aren't committed:

```sh
STIG_SAMPLES=/path/to/folder/of/stigs npm test
```

## Schema

`schemas/SV3_CKLB_1_0_JSON_SCHEMA.json` is DISA's STIG Viewer 3 CKLB 1.0 schema, unmodified, from
<https://dl.dod.cyber.mil/wp-content/uploads/stigs/zip/SV3_CKLB_1_0_JSON_SCHEMA.zip> (file dated 2024-01-09).

The app runs it in non-strict mode because the schema has quirks: a duplicated `check_content` property and a `"Description"` keyword. Files from newer STIG Viewer releases often have fields the schema doesn't list, such as `stigs[].version`, `rules[].srg_id` and `target_data.classification`. Those files still open. The differences are listed at the top of the checklist, and the extra fields are kept when you save.

## Layout

```
src/lib/cklb.ts        CKLB types and helpers
src/lib/validate.ts    Schema validation (Ajv, draft 2019-09)
src/lib/importFile.ts  File type detection, zip handling
src/lib/xccdf.ts       XCCDF benchmark → CKLB
src/lib/ckl.ts         CKL ⇄ CKLB
src/lib/workspace.ts   IndexedDB autosave, downloads
src/components/        React UI
```
