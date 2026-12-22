import React, { useCallback, useMemo, useState } from 'react';
import type { PersonaId, PortfolioState, TerminologyMode } from './engine/types';
import { computeDriftAlerts, getInitialPortfolioState } from './engine/index';
import { TopBar, type NavTab } from './components/TopBar';
import { InboxDriftView } from './components/InboxDriftView';
import { RecipeRbacView } from './components/RecipeRbacView';
import { McpInspectorView } from './components/McpInspectorView';
import { TimelineGatesView } from './components/TimelineGatesView';
import { EvalFieldNotesView } from './components/EvalFieldNotesView';

type ToastTone = 'success' | 'warning' | 'error' | 'info';

export const App: React.FC = () => {
  const [state, setState] = useState<PortfolioState>(() => getInitialPortfolioState());
  const [activeTab, setActiveTab] = useState<NavTab>('inbox');
  const [personaId, setPersonaId] = useState<PersonaId>('director');
  const [terminologyMode, setTerminologyMode] = useState<TerminologyMode>('epmo');
  const [toast, setToast] = useState<{ text: string; tone: ToastTone } | null>(null);

  const showToast = useCallback((text: string, tone: ToastTone = 'info') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((current) => (current?.text === text ? null : current));
    }, 3600);
  }, []);

  const handleResetState = useCallback(() => {
    setState(getInitialPortfolioState());
    showToast('Portfolio state reset to Dec 22, 2026 governance baseline', 'info');
  }, [showToast]);

  const handleChangePersona = useCallback(
    (nextPersona: PersonaId) => {
      setPersonaId(nextPersona);
      const p = state.personas[nextPersona];
      showToast(`Switched active RBAC persona to ${p.name} (${p.title})`, 'info');
    },
    [state.personas, showToast]
  );

  const driftAlerts = useMemo(
    () => computeDriftAlerts(state, personaId),
    [state, personaId]
  );

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        personaId={personaId}
        personas={state.personas}
        onChangePersona={handleChangePersona}
        terminologyMode={terminologyMode}
        onChangeTerminology={setTerminologyMode}
        onResetState={handleResetState}
        driftAlertCount={driftAlerts.length}
      />

      <main className="main-shell" style={{ flex: 1, width: '100%' }}>
        {activeTab === 'inbox' && (
          <InboxDriftView
            state={state}
            personaId={personaId}
            terminologyMode={terminologyMode}
            onStateChange={setState}
            onNotify={showToast}
          />
        )}

        {activeTab === 'recipe' && (
          <RecipeRbacView
            state={state}
            personaId={personaId}
            terminologyMode={terminologyMode}
          />
        )}

        {activeTab === 'mcp' && (
          <McpInspectorView
            state={state}
            personaId={personaId}
            onStateChange={setState}
            onNotify={showToast}
          />
        )}

        {activeTab === 'timeline' && (
          <TimelineGatesView
            state={state}
            personaId={personaId}
            terminologyMode={terminologyMode}
            onStateChange={setState}
            onNotify={showToast}
          />
        )}

        {activeTab === 'eval' && <EvalFieldNotesView onNotify={showToast} />}
      </main>

      {toast && (
        <div className={`toast-banner ${toast.tone}`} role="status" data-testid="toast-banner">
          {toast.text}
        </div>
      )}
    </div>
  );
};

export default App;
