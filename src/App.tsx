import { useState } from 'react';
import { useBuildLoop, useIssues } from './state/hooks';
import { useStore } from './state/store';
import { BaseSection } from './ui/panel/BaseSection';
import { MagnetsSection } from './ui/panel/MagnetsSection';
import { ReinforcementSection } from './ui/panel/ReinforcementSection';
import { TopBar } from './ui/TopBar';
import { Toggle } from './ui/controls';
import { Viewport, type CameraView } from './viewer/Viewport';

function Summary() {
  const build = useStore((s) => s.build);
  const issues = useIssues().filter((i) => !i.magnetId);
  const st = build.result?.stats;
  return (
    <div className="summary" data-testid="summary">
      {build.error && <div className="issue error">Build failed: {build.error}</div>}
      {issues.map((i, k) => (
        <div key={k} className={`issue ${i.level}`}>
          {i.message}
        </div>
      ))}
      {st && (
        <div className="stats">
          <span>
            {(st.bbox.max[0] - st.bbox.min[0]).toFixed(1)} ×{' '}
            {(st.bbox.max[1] - st.bbox.min[1]).toFixed(1)} ×{' '}
            {(st.bbox.max[2] - st.bbox.min[2]).toFixed(1)} mm
          </span>
          <span>
            {(st.volume / 1000).toFixed(2)} cm³ (~{((st.volume / 1000) * 1.24).toFixed(1)} g PLA)
          </span>
          <span>{st.triangles.toLocaleString()} triangles</span>
          <span className={st.status === 'NoError' ? 'ok' : 'error'}>
            {st.status === 'NoError' ? 'Watertight' : st.status}
          </span>
          {build.busy && <span className="busy">Updating…</span>}
        </div>
      )}
    </div>
  );
}

function ViewToolbar({ view, setView }: { view: CameraView; setView: (v: CameraView) => void }) {
  const ui = useStore((s) => s.ui);
  const setUi = useStore((s) => s.setUi);
  return (
    <div className="view-toolbar">
      <div className="segmented small">
        <button
          type="button"
          className={view === 'angled' ? 'on' : ''}
          onClick={() => {
            setView('angled');
            setUi({ cameraNonce: ui.cameraNonce + 1 });
          }}
        >
          3D
        </button>
        <button
          type="button"
          className={view === 'top' ? 'on' : ''}
          onClick={() => {
            setView('top');
            setUi({ cameraNonce: ui.cameraNonce + 1 });
          }}
        >
          Top-down
        </button>
      </div>
      <Toggle label="Snap 0.5 mm" checked={ui.snap} onChange={(snap) => setUi({ snap })} />
      <Toggle
        label="Show magnets"
        checked={ui.showMagnets}
        onChange={(showMagnets) => setUi({ showMagnets })}
      />
      <Toggle
        label="Wireframe"
        checked={ui.wireframe}
        onChange={(wireframe) => setUi({ wireframe })}
      />
    </div>
  );
}

export function App() {
  useBuildLoop();
  const [view, setView] = useState<CameraView>('angled');
  return (
    <div className="app">
      <TopBar />
      <div className="main">
        <aside className="sidebar">
          <BaseSection />
          <MagnetsSection />
          <ReinforcementSection />
          <footer className="sidebar-foot">
            Shown upside down, the way it prints: top face on the bed, no supports needed. Magnets
            sit flush with the table.
          </footer>
        </aside>
        <main className="viewport">
          <Viewport view={view} />
          <ViewToolbar view={view} setView={setView} />
          <Summary />
        </main>
      </div>
    </div>
  );
}
