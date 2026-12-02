export function Welcome({ onBrowse }: { onBrowse: () => void }) {
  return (
    <div className="welcome">
      <button className="dropzone" onClick={onBrowse}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 16V4m0 0-4 4m4-4 4 4M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <strong>Drop STIG files here</strong>
        <span>or click to browse</span>
      </button>
      <ul className="accepts">
        <li>
          <code>.cklb</code> STIG Viewer 3 checklist: open and edit
        </li>
        <li>
          <code>.ckl</code> STIG Viewer 2 checklist: converted to CKLB
        </li>
        <li>
          <code>*-xccdf.xml</code> DISA STIG benchmark: starts a new checklist
        </li>
        <li>
          <code>.zip</code> DISA STIG download: opens what's inside
        </li>
      </ul>
      <p className="privacy">
        Files are read in your browser and never uploaded. Work is autosaved in this browser's storage; use{' '}
        <em>Save .cklb</em> to write a file.
      </p>
    </div>
  );
}
