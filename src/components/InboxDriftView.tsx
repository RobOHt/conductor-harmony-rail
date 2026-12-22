import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Sparkles,
  CheckCircle2,
  ShieldAlert,
  Lock,
  FileText,
  ArrowRight,
  Clock,
  EyeOff,
  Send,
  ShieldCheck,
} from 'lucide-react';
import type {
  DriftAlert,
  McpToolCallResponse,
  PersonaId,
  PortfolioState,
  RagStatus,
  TerminologyMode,
} from '../engine/types';
import {
  computeDriftAlerts,
  draftHealthReview,
  getTerminologyLabel,
  getVisibleInitiatives,
  getVisibleKpis,
  handleMcpToolCall,
  publishFlashReport,
} from '../engine/index';

interface InboxDriftViewProps {
  state: PortfolioState;
  personaId: PersonaId;
  terminologyMode: TerminologyMode;
  onStateChange: (nextState: PortfolioState) => void;
  onNotify: (msg: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

function formatMillions(usd: number): string {
  const abs = Math.abs(usd);
  if (abs >= 1_000_000) {
    return `${usd < 0 ? '-' : ''}$${(abs / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    return `${usd < 0 ? '-' : ''}$${Math.round(abs / 1_000)}K`;
  }
  return `$${Math.round(usd)}`;
}

function ragPillClass(rag: RagStatus): string {
  if (rag === 'Red') return 'pill pill-red';
  if (rag === 'Amber') return 'pill pill-amber';
  return 'pill pill-green';
}

export const InboxDriftView: React.FC<InboxDriftViewProps> = ({
  state,
  personaId,
  terminologyMode,
  onStateChange,
  onNotify,
}) => {
  const persona = state.personas[personaId];
  const firstName = persona.name.split(' ')[0];

  const portfolioLabel = getTerminologyLabel(terminologyMode, 'portfolio');
  const projectLabel = getTerminologyLabel(terminologyMode, 'project');
  const workstreamLabel = getTerminologyLabel(terminologyMode, 'workstream');
  const benefitLabel = getTerminologyLabel(terminologyMode, 'benefit');

  const visibleInitiatives = useMemo(
    () => getVisibleInitiatives(state, personaId),
    [state, personaId]
  );
  const visibleKpis = useMemo(
    () => getVisibleKpis(state, personaId),
    [state, personaId]
  );
  const driftAlerts = useMemo(
    () => computeDriftAlerts(state, personaId),
    [state, personaId]
  );

  const visibleInitIds = useMemo(
    () => new Set(visibleInitiatives.map((i) => i.id)),
    [visibleInitiatives]
  );

  const [filterKind, setFilterKind] = useState<'all' | 'Drift Alert' | 'AI Insight'>('all');
  const [selectedAlertId, setSelectedAlertId] = useState<string>('');
  const [selectedInitiativeId, setSelectedInitiativeId] = useState<string>('');
  const [draftText, setDraftText] = useState<string>('');
  const [lastFlashResponse, setLastFlashResponse] = useState<McpToolCallResponse | null>(null);
  const [publishFeedback, setPublishFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  const resolveInitiativeForAlert = (alert: DriftAlert): string => {
    if (visibleInitIds.has(alert.initiativeId)) {
      return alert.initiativeId;
    }
    if (alert.category === 'StageAging') {
      const aging = visibleInitiatives.find(
        (i) => i.stage === 'Stage 2' && i.daysInCurrentStage > 60
      );
      if (aging) return aging.id;
    }
    if (alert.category === 'StaleActuals') {
      const staleKpi = visibleKpis.find((k) => !k.ownerConfirmed);
      if (staleKpi && visibleInitIds.has(staleKpi.initiativeId)) {
        return staleKpi.initiativeId;
      }
    }
    return visibleInitiatives[0]?.id ?? '';
  };

  useEffect(() => {
    setLastFlashResponse(null);
    setPublishFeedback(null);
  }, [personaId]);

  useEffect(() => {
    if (!selectedInitiativeId || !visibleInitIds.has(selectedInitiativeId)) {
      const firstAlert = driftAlerts[0];
      if (firstAlert) {
        setSelectedAlertId(firstAlert.id);
        setSelectedInitiativeId(resolveInitiativeForAlert(firstAlert));
      } else {
        setSelectedAlertId('');
        setSelectedInitiativeId(visibleInitiatives[0]?.id ?? '');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personaId, visibleInitiatives.length]);

  const activeReview = useMemo(() => {
    if (!selectedInitiativeId || !visibleInitIds.has(selectedInitiativeId)) return null;
    return draftHealthReview(state, personaId, selectedInitiativeId);
  }, [state, personaId, selectedInitiativeId, visibleInitIds]);

  const selectedInitiative = useMemo(
    () => visibleInitiatives.find((i) => i.id === selectedInitiativeId) ?? null,
    [visibleInitiatives, selectedInitiativeId]
  );

  useEffect(() => {
    if (activeReview) {
      setDraftText(activeReview.draftCommentary);
    } else {
      setDraftText('');
    }
  }, [activeReview?.initiativeId, activeReview?.draftCommentary, personaId]);

  const filteredAlerts = useMemo(() => {
    if (filterKind === 'all') return driftAlerts;
    return driftAlerts.filter((a) => a.badge === filterKind);
  }, [driftAlerts, filterKind]);

  const driftCount = driftAlerts.filter((a) => a.badge === 'Drift Alert').length;
  const insightCount = driftAlerts.filter((a) => a.badge === 'AI Insight').length;

  const visiblePendingGates = useMemo(
    () => state.gates.filter((g) => visibleInitIds.has(g.initiativeId) && g.state === 'Pending'),
    [state.gates, visibleInitIds]
  );
  const overdueGatesCount = visiblePendingGates.filter((g) => g.daysPending > g.slaDays).length;

  const tracedToGlUsd = useMemo(
    () => visibleKpis.reduce((sum, k) => sum + k.realizedUsd, 0),
    [visibleKpis]
  );
  const riskAdjustedUsd = useMemo(
    () => visibleKpis.reduce((sum, k) => sum + k.realizedUsd * k.confidence, 0),
    [visibleKpis]
  );

  const visibleFlashReports = useMemo(
    () => state.flashReports.filter((r) => visibleInitIds.has(r.initiativeId)),
    [state.flashReports, visibleInitIds]
  );
  const hiddenFlashCount = state.flashReports.length - visibleFlashReports.length;

  const handleSelectAlert = (alert: DriftAlert) => {
    setSelectedAlertId(alert.id);
    setSelectedInitiativeId(resolveInitiativeForAlert(alert));
    setLastFlashResponse(null);
    setPublishFeedback(null);
  };

  const handleQueueFlashReport = () => {
    if (!selectedInitiative) return;
    const reqId = `ui-flash-${state.auditLog.length + 1}`;
    const dispatch = handleMcpToolCall(state, {
      jsonrpc: '2.0',
      id: reqId,
      method: 'tools/call',
      params: {
        name: 'create_flash_report',
        arguments: {
          initiativeId: selectedInitiative.id,
          template: 'SteerCo Weekly Flash',
        },
        callerContext: {
          personaId,
          client: 'Claude',
        },
      },
    });
    onStateChange(dispatch.state);
    setLastFlashResponse(dispatch.response);
    if (dispatch.response.ok) {
      onNotify(
        `Queued DRAFT SteerCo Flash Report for ${selectedInitiative.code} (awaiting Director publish)`,
        'success'
      );
    } else {
      onNotify(
        dispatch.response.error?.message ?? 'Action blocked by Conductor RBAC',
        'error'
      );
    }
  };

  const handlePublishReport = (reportId: string) => {
    const res = publishFlashReport(state, personaId, reportId);
    onStateChange(res.state);
    setPublishFeedback({ ok: res.ok, message: res.message });
    onNotify(res.message, res.ok ? 'success' : 'warning');
  };

  return (
    <div className="section-stack">
      {/* Greeting & Context Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title" data-testid="inbox-greeting">
            Good morning, {firstName}
          </h1>
          <p className="page-subtitle">
            {portfolioLabel}: <strong>{state.portfolioName}</strong> · As of {state.asOfDate} ·
            Harmony continuous execution-drift scan
          </p>
        </div>
        <div className="header-badges">
          <span className="pill pill-plum">
            {persona.name} · {persona.title}
          </span>
          {!persona.canViewConfidential && (
            <span className="pill pill-amber">
              <EyeOff size={12} />
              RLS Filtered ({state.initiatives.length - visibleInitiatives.length} redacted)
            </span>
          )}
        </div>
      </div>

      {/* 4 Executive Summary Stat Cards */}
      <div className="stats-grid-4">
        <div className="stat-card">
          <div className="stat-label">
            <span>Drift Alerts</span>
            <AlertTriangle size={14} color="#DC2626" />
          </div>
          <div className="stat-value" style={{ color: driftCount > 0 ? '#B91C1C' : '#059669' }}>
            {driftCount}
          </div>
          <div className="stat-meta">
            + {insightCount} Harmony <span style={{ color: '#6D28D9', fontWeight: 600 }}>✦ AI Insights</span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            <span>Approvals Due</span>
            <Clock size={14} color="#D97706" />
          </div>
          <div className="stat-value">{visiblePendingGates.length}</div>
          <div className="stat-meta">
            {overdueGatesCount > 0 ? (
              <span style={{ color: '#B45309', fontWeight: 600 }}>
                {overdueGatesCount} overdue (&gt;5d SLA)
              </span>
            ) : (
              'All visible gates within SLA'
            )}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            <span>Visible {projectLabel}s</span>
            <ShieldCheck size={14} color="#0D9488" />
          </div>
          <div className="stat-value">
            {visibleInitiatives.length}{' '}
            <span style={{ fontSize: 14, color: 'var(--ink-400)', fontWeight: 500 }}>
              / {state.initiatives.length}
            </span>
          </div>
          <div className="stat-meta">
            {visibleInitiatives.length === state.initiatives.length
              ? `Full ${portfolioLabel.toLowerCase()} visibility`
              : `${state.initiatives.length - visibleInitiatives.length} hidden by RBAC / confidentiality`}
          </div>
        </div>

        <div className="stat-card" data-testid="gl-summary-card">
          <div className="stat-label">
            <span>{persona.canViewGlDetails ? `Traced to GL (${benefitLabel}s)` : 'GL / P&L Financials'}</span>
            {persona.canViewGlDetails ? (
              <CheckCircle2 size={14} color="#059669" />
            ) : (
              <Lock size={14} color="#DC2626" />
            )}
          </div>
          {persona.canViewGlDetails ? (
            <>
              <div className="stat-value" style={{ color: '#0F766E' }}>
                {formatMillions(tracedToGlUsd)}
              </div>
              <div className="stat-meta tabular">
                Risk-Adjusted: <strong>{formatMillions(riskAdjustedUsd)}</strong> ({visibleKpis.length} KPIs)
              </div>
            </>
          ) : (
            <>
              <div style={{ marginTop: 4 }}>
                <span className="pill pill-red" data-testid="gl-restricted-badge">
                  <Lock size={12} /> GL Restricted
                </span>
              </div>
              <div className="stat-meta">
                P&amp;L margins &amp; GL codes redacted for External Partner
              </div>
            </>
          )}
        </div>
      </div>

      {/* Main Split Workspace: Left Ranked Inbox, Right Draft Health Review Drawer */}
      <div className="split-2">
        {/* LEFT: Your Inbox */}
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Sparkles size={15} color="#6D28D9" />
              Your Inbox — Execution Drift &amp; AI Insights
            </h2>
            <div className="filter-strip">
              {(['all', 'Drift Alert', 'AI Insight'] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className={`chip-btn ${filterKind === kind ? 'active' : ''}`}
                  onClick={() => setFilterKind(kind)}
                >
                  {kind === 'all'
                    ? `All (${driftAlerts.length})`
                    : kind === 'Drift Alert'
                      ? `Drift (${driftCount})`
                      : `✦ AI Insights (${insightCount})`}
                </button>
              ))}
            </div>
          </div>

          <div className="card-body">
            {/* Quick Visible Initiative Picker */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 12,
                paddingBottom: 10,
                borderBottom: '1px solid var(--border)',
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-500)' }}>
                Inspect any visible {projectLabel.toLowerCase()}:
              </span>
              <select
                aria-label="Select visible initiative to review"
                data-testid="inbox-initiative-select"
                className="select-field"
                style={{ fontSize: 12, padding: '4px 8px', maxWidth: 320 }}
                value={selectedInitiativeId}
                onChange={(e) => {
                  setSelectedInitiativeId(e.target.value);
                  setSelectedAlertId('');
                  setLastFlashResponse(null);
                }}
              >
                {visibleInitiatives.map((init) => (
                  <option key={init.id} value={init.id}>
                    {init.code} — {init.name} ({init.reportedRag})
                  </option>
                ))}
              </select>
            </div>

            {filteredAlerts.length === 0 ? (
              <div className="callout callout-green">
                <CheckCircle2 size={16} />
                <div>
                  No {filterKind === 'all' ? 'active drift alerts' : filterKind.toLowerCase() + 's'}{' '}
                  in your authorized scope.
                </div>
              </div>
            ) : (
              <div className="drift-list">
                {filteredAlerts.map((alert) => {
                  const isSelected = selectedAlertId === alert.id;
                  const isAi = alert.badge === 'AI Insight';
                  const sevClass = isAi
                    ? 'badge-ai'
                    : alert.severity === 'Critical'
                      ? 'sev-critical'
                      : 'sev-high';
                  return (
                    <button
                      key={alert.id}
                      type="button"
                      data-testid={`drift-item-${alert.id}`}
                      className={`drift-card ${sevClass} ${isSelected ? 'selected' : ''}`}
                      onClick={() => handleSelectAlert(alert)}
                    >
                      <div className="drift-meta-row">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {isAi ? (
                            <span className="pill pill-violet">✦ AI Insight</span>
                          ) : (
                            <span
                              className={`pill ${
                                alert.severity === 'Critical' ? 'pill-red' : 'pill-amber'
                              }`}
                            >
                              <AlertTriangle size={11} />
                              Drift Alert
                            </span>
                          )}
                          <span className="pill pill-slate mono">Score {alert.severityScore}</span>
                          <span style={{ fontSize: 11.5, color: 'var(--ink-500)', fontWeight: 600 }}>
                            {alert.workstreamName}
                          </span>
                        </div>
                        <span className="mono" style={{ fontSize: 11, color: 'var(--ink-400)' }}>
                          {alert.id}
                        </span>
                      </div>

                      <h3 className="drift-headline">{alert.headline}</h3>
                      <p className="drift-reasoning">{alert.reasoning}</p>

                      {alert.evidence.length > 0 && (
                        <ul className="evidence-list">
                          {alert.evidence.slice(0, 3).map((ev, idx) => (
                            <li key={idx}>{ev}</li>
                          ))}
                        </ul>
                      )}

                      <div
                        style={{
                          marginTop: 8,
                          paddingTop: 7,
                          borderTop: '1px dashed var(--border)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          fontSize: 11.5,
                          color: 'var(--teal-700)',
                          fontWeight: 600,
                        }}
                      >
                        <span>Recommended: {alert.recommendedAction}</span>
                        <ArrowRight size={13} style={{ flexShrink: 0 }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Evidence & Harmony Draft Health Review Drawer + Flash Report Queue */}
        <div className="section-stack">
          <div className="card" data-testid="draft-review-drawer">
            <div className="card-header">
              <h2 className="card-title">
                <FileText size={15} color="#0D9488" />
                Evidence &amp; Harmony Draft Health Review
              </h2>
              {selectedInitiative && (
                <span className="pill pill-slate mono">{selectedInitiative.code}</span>
              )}
            </div>

            <div className="card-body">
              {!selectedInitiative || !activeReview ? (
                <div className="callout callout-amber">
                  <ShieldAlert size={16} />
                  <div>Select a visible {projectLabel.toLowerCase()} to inspect Harmony evidence.</div>
                </div>
              ) : (
                <div className="section-stack" style={{ gap: 13 }}>
                  {/* Selected Initiative Summary */}
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 700 }}>
                        {selectedInitiative.name}
                      </h3>
                      {selectedInitiative.confidential && (
                        <span className="pill pill-red">
                          <Lock size={11} /> Confidential
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-500)', marginTop: 3 }}>
                      {workstreamLabel}: <strong>{selectedInitiative.workstreamName}</strong> · Owner:{' '}
                      <strong>{selectedInitiative.owner}</strong> · {selectedInitiative.stage} (
                      {selectedInitiative.daysInCurrentStage}d)
                    </div>
                  </div>

                  {/* Reported RAG vs Recommended RAG */}
                  <div className="rag-compare">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div>
                        <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--ink-500)', textTransform: 'uppercase' }}>
                          Reported RAG
                        </div>
                        <div style={{ marginTop: 4 }}>
                          <span className={ragPillClass(activeReview.reportedRag)} data-testid="reported-rag-badge">
                            {activeReview.reportedRag}
                          </span>
                        </div>
                      </div>
                      <ArrowRight size={16} color="#7E788E" />
                      <div>
                        <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--violet-700)', textTransform: 'uppercase' }}>
                          Harmony Recommended
                        </div>
                        <div style={{ marginTop: 4 }}>
                          <span
                            className={ragPillClass(activeReview.recommendedRag)}
                            data-testid="recommended-rag-badge"
                          >
                            ✦ {activeReview.recommendedRag}
                          </span>
                        </div>
                      </div>
                    </div>

                    {activeReview.contradictionDetected ? (
                      <span className="pill pill-red" data-testid="watermelon-badge">
                        <AlertTriangle size={12} /> Watermelon Contradiction
                      </span>
                    ) : activeReview.reportedRag !== activeReview.recommendedRag ? (
                      <span className="pill pill-amber" data-testid="escalation-badge">
                        <AlertTriangle size={12} /> Escalation Recommended
                      </span>
                    ) : (
                      <span className="pill pill-teal" data-testid="aligned-badge">
                        <CheckCircle2 size={12} /> Status Aligned
                      </span>
                    )}
                  </div>

                  {activeReview.contradictionDetected && (
                    <div className="callout callout-amber">
                      <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                      <div>
                        <strong>Green-Washing / Watermelon Contradiction:</strong> Reported status is{' '}
                        <strong>Green</strong>, but underlying KPI variance, schedule slip, or gate
                        SLA breaches require <strong>{activeReview.recommendedRag}</strong>.
                      </div>
                    </div>
                  )}

                  {/* 4 Telemetry Micro-Tiles */}
                  <div className="telemetry-grid">
                    <div className="telemetry-tile">
                      <div className="telemetry-label">Q1 KPI Var</div>
                      <div
                        className="telemetry-val"
                        style={{
                          color:
                            activeReview.kpiVariancePct <= -15
                              ? '#DC2626'
                              : activeReview.kpiVariancePct < 0
                                ? '#D97706'
                                : '#059669',
                        }}
                      >
                        {activeReview.kpiVariancePct > 0 ? '+' : ''}
                        {activeReview.kpiVariancePct}%
                      </div>
                    </div>
                    <div className="telemetry-tile">
                      <div className="telemetry-label">Max Task Slip</div>
                      <div
                        className="telemetry-val"
                        style={{
                          color:
                            activeReview.maxTaskSlipDays >= 14
                              ? '#DC2626'
                              : activeReview.maxTaskSlipDays >= 7
                                ? '#D97706'
                                : '#059669',
                        }}
                      >
                        {activeReview.maxTaskSlipDays > 0
                          ? `+${activeReview.maxTaskSlipDays}d`
                          : '0d'}
                      </div>
                    </div>
                    <div className="telemetry-tile">
                      <div className="telemetry-label">Gate Overdue</div>
                      <div
                        className="telemetry-val"
                        style={{
                          color:
                            activeReview.gateOverdueDays >= 7
                              ? '#DC2626'
                              : activeReview.gateOverdueDays > 0
                                ? '#D97706'
                                : '#059669',
                        }}
                      >
                        {activeReview.gateOverdueDays > 0
                          ? `+${activeReview.gateOverdueDays}d`
                          : 'On SLA'}
                      </div>
                    </div>
                    <div className="telemetry-tile">
                      <div className="telemetry-label">Max Risk</div>
                      <div
                        className="telemetry-val"
                        style={{
                          color:
                            activeReview.maxRiskScore >= 20
                              ? '#DC2626'
                              : activeReview.maxRiskScore >= 12
                                ? '#D97706'
                                : '#059669',
                        }}
                      >
                        {activeReview.maxRiskScore} / 25
                      </div>
                    </div>
                  </div>

                  {/* Evidence Bullets */}
                  <div>
                    <div
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        color: 'var(--ink-500)',
                        marginBottom: 6,
                      }}
                    >
                      Telemetry Evidence
                    </div>
                    <ul className="evidence-list">
                      {activeReview.evidenceBullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Editable Draft Health Review Commentary */}
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: 6,
                      }}
                    >
                      <label
                        htmlFor="draft-commentary-input"
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          color: 'var(--ink-500)',
                        }}
                      >
                        Harmony Draft Health Review Commentary (Editable)
                      </label>
                      <span className="pill pill-violet">✦ Drafted by Harmony</span>
                    </div>
                    <textarea
                      id="draft-commentary-input"
                      data-testid="draft-commentary-input"
                      className="textarea-field"
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                    />
                  </div>

                  {/* Action Bar */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      flexWrap: 'wrap',
                    }}
                  >
                    <button
                      type="button"
                      data-testid="queue-flash-report-btn"
                      className="btn btn-primary"
                      onClick={handleQueueFlashReport}
                    >
                      <Send size={14} />
                      Queue SteerCo Flash Report (DRAFT)
                    </button>
                    <span style={{ fontSize: 11.5, color: 'var(--ink-500)' }}>
                      Nothing is published until approved by Program Director
                    </span>
                  </div>

                  {lastFlashResponse && (
                    <div
                      className={`callout ${
                        lastFlashResponse.ok ? 'callout-green' : 'callout-red'
                      }`}
                      data-testid="flash-queue-feedback"
                    >
                      {lastFlashResponse.ok ? (
                        <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                      ) : (
                        <ShieldAlert size={16} style={{ flexShrink: 0 }} />
                      )}
                      <div>
                        <strong>{lastFlashResponse.status}:</strong>{' '}
                        {lastFlashResponse.ok
                          ? `Queued DRAFT report via governed MCP (${lastFlashResponse.auditEntryId}).`
                          : `${lastFlashResponse.error?.message ?? 'Blocked by RBAC'} (code ${lastFlashResponse.error?.code}).`}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Flash Report Approval Queue */}
          <div className="card" data-testid="flash-report-queue">
            <div className="card-header">
              <h2 className="card-title">
                <ShieldCheck size={15} color="#6D28D9" />
                SteerCo Flash Report Queue ({visibleFlashReports.length})
              </h2>
              <span className="pill pill-slate">
                {persona.canPublishFlashReports
                  ? 'Director Publish Enabled'
                  : 'Draft-Only · Publish Restricted'}
              </span>
            </div>

            <div className="card-body">
              {publishFeedback && (
                <div
                  className={`callout ${publishFeedback.ok ? 'callout-green' : 'callout-amber'}`}
                  style={{ marginBottom: 12 }}
                  data-testid="publish-feedback-banner"
                >
                  {publishFeedback.ok ? <CheckCircle2 size={15} /> : <Lock size={15} />}
                  <div>{publishFeedback.message}</div>
                </div>
              )}

              {visibleFlashReports.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--ink-500)' }}>
                  No SteerCo Flash Reports queued yet. Click{' '}
                  <strong>Queue SteerCo Flash Report (DRAFT)</strong> above or invoke{' '}
                  <code className="mono">create_flash_report</code> in the MCP Inspector.
                  {hiddenFlashCount > 0 && (
                    <div style={{ marginTop: 6, color: 'var(--amber-700)' }}>
                      ({hiddenFlashCount} additional report(s) hidden outside your RBAC scope.)
                    </div>
                  )}
                </div>
              ) : (
                <div className="section-stack" style={{ gap: 10 }}>
                  {visibleFlashReports.map((report) => (
                    <div
                      key={report.id}
                      data-testid={`flash-report-card-${report.id}`}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 9,
                        padding: '11px 13px',
                        background:
                          report.status === 'PUBLISHED'
                            ? 'var(--green-50)'
                            : 'var(--surface-subtle)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          flexWrap: 'wrap',
                          marginBottom: 6,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="mono" style={{ fontWeight: 700 }}>
                            {report.id}
                          </span>
                          <span
                            className={`pill ${
                              report.status === 'PUBLISHED' ? 'pill-green' : 'pill-amber'
                            }`}
                          >
                            {report.status}
                          </span>
                          <span className={ragPillClass(report.recommendedRag)}>
                            {report.recommendedRag}
                          </span>
                          <span style={{ fontSize: 12, fontWeight: 600 }}>
                            {report.initiativeName}
                          </span>
                        </div>
                        <span style={{ fontSize: 11, color: 'var(--ink-500)' }}>
                          via {report.createdVia} · by {report.createdBy}
                        </span>
                      </div>

                      <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--ink-700)' }}>
                        {report.summary}
                      </p>

                      {report.status === 'DRAFT' ? (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            flexWrap: 'wrap',
                          }}
                        >
                          {persona.canPublishFlashReports ? (
                            <button
                              type="button"
                              data-testid={`publish-flash-btn-${report.id}`}
                              className="btn btn-teal btn-sm"
                              onClick={() => handlePublishReport(report.id)}
                            >
                              <CheckCircle2 size={13} />
                              Approve &amp; Publish
                            </button>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                data-testid={`publish-flash-btn-${report.id}`}
                                className="btn btn-sm"
                                onClick={() => handlePublishReport(report.id)}
                                title="Click to verify RBAC publish block"
                              >
                                <Lock size={12} />
                                Approve &amp; Publish (Blocked)
                              </button>
                              <span style={{ fontSize: 11.5, color: 'var(--amber-700)' }}>
                                Restricted to Program Director (Admin) — switch persona to Sarah Chen to publish.
                              </span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div style={{ fontSize: 11.5, color: 'var(--green-700)', fontWeight: 600 }}>
                          Published to SteerCo distribution · Recorded in immutable audit trail
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
