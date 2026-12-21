import { useState } from 'react';
import { downloadDesign, useIssues } from '../state/hooks';
import { exportFilename } from '../state/schema';
import { useStore } from '../state/store';

export function TopBar() {
  const design = useStore((s) => s.design);
  const reset = useStore((s) => s.reset);
  const issues = useIssues();
  const [format, setFormat] = useState<'stl' | '3mf'>('stl');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const errors = issues.filter((i) => i.level === 'error').length;

  const download = async () => {
    setBusy(true);
    try {
      await downloadDesign(format);
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: the URL bar already holds the link */
    }
  };

  return (
    <header className="topbar">
      <div className="brand">
        <svg viewBox="0 0 28 28" width="24" height="24" aria-hidden>
          <path d="M5 9h18l-2 10H7z" fill="none" stroke="#D4A853" strokeWidth="2" />
          <circle cx="14" cy="14" r="2.6" fill="#7FB4FF" />
        </svg>
        <span>Premagnetted Base</span>
      </div>
      <div className="topbar-actions">
        <button
          type="button"
          className="ghost"
          onClick={reset}
          title="Start again from the default base"
        >
          Reset
        </button>
        <button type="button" className="ghost" onClick={share} title="Copy a link to this design">
          {copied ? 'Link copied' : 'Share link'}
        </button>
        <div className="download">
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as 'stl' | '3mf')}
            aria-label="File format"
          >
            <option value="stl">STL</option>
            <option value="3mf">3MF</option>
          </select>
          <button
            type="button"
            className="primary"
            onClick={download}
            disabled={busy}
            data-testid="download"
            title={
              errors
                ? `${errors} problem(s) to fix first. You can still download.`
                : exportFilename(design, format)
            }
          >
            {busy ? 'Preparing…' : 'Download'}
            {errors > 0 && <span className="badge">{errors}</span>}
          </button>
        </div>
      </div>
    </header>
  );
}
