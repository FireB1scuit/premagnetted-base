import { useEffect, useRef, useState } from 'react';
import { downloadDesign, openDesignFile, useIssues } from '../state/hooks';
import { exportFilename } from '../state/schema';
import { useStore } from '../state/store';

export function TopBar() {
  const design = useStore((s) => s.design);
  const reset = useStore((s) => s.reset);
  const issues = useIssues();
  const [format, setFormat] = useState<'stl' | '3mf'>('stl');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const errors = issues.filter((i) => i.level === 'error').length;

  const open = async (file: File | undefined) => {
    if (!file) return;
    try {
      await openDesignFile(file);
      setNotice({ text: `Opened ${file.name}`, error: false });
    } catch (e) {
      setNotice({ text: e instanceof Error ? e.message : String(e), error: true });
    }
  };

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.error ? 6000 : 2500);
    return () => clearTimeout(t);
  }, [notice]);

  // dropping an exported file anywhere on the page opens it
  useEffect(() => {
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false;
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      void open(e.dataTransfer?.files[0]);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, []);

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
        <toolbox-button current="magnets" />
        <h1 className="tb-title">
          <toolbox-logo tool="magnets" />
          Premagnetted Base
        </h1>
      </div>
      <div className="topbar-actions">
        {notice && (
          <span className={`notice${notice.error ? ' error' : ''}`} role="status">
            {notice.text}
          </span>
        )}
        <input
          ref={fileInput}
          type="file"
          accept=".stl,.3mf"
          hidden
          data-testid="open-file"
          onChange={(e) => {
            void open(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          className="ghost"
          onClick={() => fileInput.current?.click()}
          title="Open an STL or 3MF downloaded from this app to keep editing it (or drop it on the page)"
        >
          Open
        </button>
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
