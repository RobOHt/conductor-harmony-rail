import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Pin,
  Lock,
  Unlock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ShieldAlert,
  ArrowRight,
  Clock,
  Layers,
  Activity,
} from 'lucide-react';
import type {
  KpiRecord,
  PersonaId,
  PortfolioState,
  ShiftTaskResult,
  TerminologyMode,
} from '../engine/types';
import {
  attemptKpiUpdate,
  canEditField,
  computeDriftAlerts,
  convertRiskToIssue,
  decideGate,
  evaluateGateChecklist,
  getTerminologyLabel,
  getVisibleInitiatives,
  getVisibleKpis,
  shiftTaskStart,
  toggleTaskPin,
} from '../engine/index';

interface TimelineGatesViewProps {
  state: PortfolioState;
  personaId: PersonaId;
  terminologyMode: TerminologyMode;
  onStateChange: (nextState: PortfolioState) => void;
  onNotify: (msg: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

const BASELINE_META = [
  { id: 'BL-1' as const, label: 'BL-1 (Oct 21 Sign-Off)', color: '#64748B' },
  { id: 'BL-2' as const, label: 'BL-2 (Nov 15 Re-Plan)', color: '#6366F1' },
  { id: 'BL-3' as const, label: 'BL-3 (Dec 10 Revised)', color: '#D97706' },
];

const MONTH_TICKS = [
  { day: 0, label: 'Jan 1' },
  { day: 31, label: 'Feb 1' },
  { day: 59, label: 'Mar 1' },
  { day: 90, label: 'Apr 1' },
  { day: 120, label: 'May 1' },
];

function formatUsdCompact(usd: number): string {
  const sign = usd < 0 ? '-' : '';
  const abs = Math.abs(usd);
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}K`;
  return `${sign}$${usd}`;
}

export const TimelineGatesView: React.FC<TimelineGatesViewProps> = ({
  state,
  personaId,
  terminologyMode,
  onStateChange,
  onNotify,
}) => {
  const persona = state.personas[personaId];
  const projectLabel = getTerminologyLabel(terminologyMode, 'project');

  const visibleInitiatives = useMemo(
    () => getVisibleInitiatives(state, personaId),
    [state, personaId]
  );
  const visibleInitIds = useMemo(
    () => new Set(visibleInitiatives.map((i) => i.id)),
    [visibleInitiatives]
  );
  const visibleKpis = useMemo(
    () => getVisibleKpis(state, personaId),
    [state, personaId]
  );
  const liveDriftAlerts = useMemo(
    () => computeDriftAlerts(state, personaId),
    [state, personaId]
  );

  // Timeline state
  const [timelineInitFilter, setTimelineInitFilter] = useState<string>('ALL');
  const [visibleBaselines, setVisibleBaselines] = useState<Record<'BL-1' | 'BL-2' | 'BL-3', boolean>>({
    'BL-1': true,
    'BL-2': true,
    'BL-3': true,
  });
  const [lastShiftResult, setLastShiftResult] = useState<ShiftTaskResult | null>(null);

  // Stage Gate state
  const visibleGates = useMemo(
    () => state.gates.filter((g) => visibleInitIds.has(g.initiativeId)),
    [state.gates, visibleInitIds]
  );
  const [selectedGateId, setSelectedGateId] = useState<string>('');
  const [gateNote, setGateNote] = useState<string>('');
  const [gateFeedback, setGateFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  // KPI & RAID state
  const [showAllKpis, setShowAllKpis] = useState<boolean>(false);
  const [kpiFeedback, setKpiFeedback] = useState<{
    kpiId: string;
    ok: boolean;
    message: string;
  } | null>(null);
  const [raidFeedback, setRaidFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    setGateFeedback(null);
    setKpiFeedback(null);
    setRaidFeedback(null);
  }, [personaId]);

  useEffect(() => {
    if (!visibleGates.some((g) => g.id === selectedGateId)) {
      setSelectedGateId(visibleGates[0]?.id ?? '');
    }
  }, [visibleGates, selectedGateId]);

  const visibleTasks = useMemo(
    () => state.tasks.filter((t) => visibleInitIds.has(t.initiativeId)),
    [state.tasks, visibleInitIds]
  );

  const taskInitiatives = useMemo(() => {
    const ids = new Set(visibleTasks.map((t) => t.initiativeId));
    return visibleInitiatives.filter((i) => ids.has(i.id));
  }, [visibleTasks, visibleInitiatives]);

  const filteredTasks = useMemo(() => {
    if (timelineInitFilter === 'ALL') return visibleTasks;
    if (!visibleInitIds.has(timelineInitFilter)) return visibleTasks;
    return visibleTasks.filter((t) => t.initiativeId === timelineInitFilter);
  }, [visibleTasks, timelineInitFilter, visibleInitIds]);

  const timelineMaxDay = useMemo(() => {
    let maxD = 132;
    for (const t of filteredTasks) {
      maxD = Math.max(maxD, t.startDay + t.durationDays + 12);
      for (const bl of t.baselines) {
        maxD = Math.max(maxD, bl.startDay + bl.durationDays + 10);
      }
    }
    return maxD;
  }, [filteredTasks]);

  const handleShiftTask = (taskId: string, deltaDays: number) => {
    const res = shiftTaskStart(state, taskId, deltaDays);
    onStateChange(res.state);
    setLastShiftResult(res);
    onNotify(res.summary, res.blockedByPin ? 'warning' : 'success');
  };

  const handleTogglePin = (taskId: string) => {
    const next = toggleTaskPin(state, taskId);
    onStateChange(next);
    const updatedTask = next.tasks.find((t) => t.id === taskId);
    onNotify(
      updatedTask?.pinned
        ? `Pinned "${updatedTask.name}" — excluded from automatic cascade`
        : `Unpinned "${updatedTask?.name}" — auto-schedule restored`,
      'info'
    );
  };

  const selectedGate = useMemo(
    () => visibleGates.find((g) => g.id === selectedGateId) ?? visibleGates[0] ?? null,
    [visibleGates, selectedGateId]
  );

  const selectedGateInitiative = useMemo(
    () =>
      selectedGate
        ? visibleInitiatives.find((i) => i.id === selectedGate.initiativeId) ?? null
        : null,
    [selectedGate, visibleInitiatives]
  );

  const checklistItems = useMemo(() => {
    if (!selectedGate || !selectedGateInitiative) return [];
    return evaluateGateChecklist(selectedGateInitiative, selectedGate);
  }, [selectedGate, selectedGateInitiative]);

  const handleGateDecision = (decision: 'Approved' | 'SentBack') => {
    if (!selectedGate) return;
    const res = decideGate(
      state,
      personaId,
      selectedGate.id,
      decision,
      gateNote.trim() || `${decision} via Conductor Modern Stage Gate drawer.`
    );
    onStateChange(res.state);
    setGateFeedback({ ok: res.ok, message: res.message });
    if (res.ok) setGateNote('');
    onNotify(res.message, res.ok ? 'success' : 'error');
  };

  // Curated KPI sample prioritizing every lock state (TimeLocked, StageLocked, Draft unconfirmed, Approved)
  const displayedKpis = useMemo(() => {
    if (showAllKpis) return visibleKpis;
    const picked: KpiRecord[] = [];
    const seen = new Set<string>();
    const addMatches = (pred: (k: KpiRecord) => boolean, limit: number) => {
      let count = 0;
      for (const k of visibleKpis) {
        if (!seen.has(k.id) && pred(k)) {
          picked.push(k);
          seen.add(k.id);
          count++;
          if (count >= limit) break;
        }
      }
    };
    addMatches((k) => k.lockState === 'TimeLocked', 2);
    addMatches((k) => k.lockState === 'StageLocked', 2);
    addMatches((k) => k.lockState === 'Draft' && !k.ownerConfirmed, 2);
    addMatches((k) => k.lockState === 'Draft' && k.ownerConfirmed, 1);
    addMatches((k) => k.lockState === 'Approved', 2);
    return picked.length > 0 ? picked : visibleKpis.slice(0, 8);
  }, [visibleKpis, showAllKpis]);

  const handleAttemptKpiEdit = (kpi: KpiRecord) => {
    const res = attemptKpiUpdate(state, personaId, kpi.id, kpi.realizedUsd + 100000);
    onStateChange(res.state);
    setKpiFeedback({ kpiId: kpi.id, ok: res.ok, message: res.message });
    onNotify(res.message, res.ok ? 'success' : 'warning');
  };

  const visibleRaid = useMemo(
    () => state.risksAndIssues.filter((r) => visibleInitIds.has(r.initiativeId)),
    [state.risksAndIssues, visibleInitIds]
  );

  const handleConvertRisk = (riskId: string) => {
    const res = convertRiskToIssue(state, personaId, riskId);
    onStateChange(res.state);
    setRaidFeedback({ ok: res.ok, message: res.message });
    onNotify(res.message, res.ok ? 'success' : 'warning');
  };

  // Field permissions check helper (covers both camelCase approvalTrackType & snake_case approval_track_type)
  const getFieldPermission = (initId: string, fieldName: string) => {
    const primary = canEditField(state, personaId, initId, fieldName);
    if (fieldName === 'approvalTrackType' && primary.editable) {
      const snakeFallback = canEditField(state, personaId, initId, 'approval_track_type');
      if (!snakeFallback.editable) return snakeFallback;
    }
    return primary;
  };

  const initNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const i of state.initiatives) map[i.id] = `${i.code} · ${i.name}`;
    return map;
  }, [state.initiatives]);

  return (
    <div className="section-stack">
      {/* Page Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Workplan Timeline, Stage Gates, KPI Locks &amp; RAID</h1>
          <p className="page-subtitle">
            Auto-scheduling &amp; pinned milestones, 3 named baselines, conditional CFO stage-gate
            routing, field-level permissions, KPI time/stage locks, and Risk → Issue conversion.
          </p>
        </div>
        <div className="header-badges">
          <span className="pill pill-red">
            <Activity size={12} /> Live Drift Alerts: {liveDriftAlerts.length}
          </span>
          <span className="pill pill-plum">
            {persona.name} · {persona.role}
          </span>
        </div>
      </div>

      {/* SECTION A: INTERACTIVE GANTT TIMELINE & 3 NAMED BASELINES */}
      <div className="card" data-testid="gantt-section">
        <div className="card-header">
          <h2 className="card-title">
            <Calendar size={15} color="#0D9488" />
            Interactive Gantt Workplan &amp; Named Baselines
          </h2>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            {/* Initiative Filter Pills */}
            <div className="filter-strip">
              <button
                type="button"
                className={`chip-btn ${timelineInitFilter === 'ALL' ? 'active' : ''}`}
                onClick={() => setTimelineInitFilter('ALL')}
              >
                All Visible ({visibleTasks.length})
              </button>
              {taskInitiatives.map((init) => (
                <button
                  key={init.id}
                  type="button"
                  className={`chip-btn ${timelineInitFilter === init.id ? 'active' : ''}`}
                  onClick={() => setTimelineInitFilter(init.id)}
                >
                  {init.name.split('—')[0].trim()}
                </button>
              ))}
            </div>

            {/* 3 Baseline Checkboxes */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              {BASELINE_META.map((bl) => (
                <label
                  key={bl.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: 'var(--ink-700)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    data-testid={`baseline-toggle-${bl.id}`}
                    checked={visibleBaselines[bl.id]}
                    onChange={(e) =>
                      setVisibleBaselines((prev) => ({ ...prev, [bl.id]: e.target.checked }))
                    }
                  />
                  <span
                    style={{
                      width: 10,
                      height: 4,
                      borderRadius: 2,
                      background: bl.color,
                      display: 'inline-block',
                    }}
                  />
                  {bl.label}
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="card-body" style={{ padding: 0 }}>
          {lastShiftResult && (
            <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
              <div
                className={`callout ${
                  lastShiftResult.blockedByPin ? 'callout-amber' : 'callout-green'
                }`}
                data-testid="task-shift-feedback"
              >
                {lastShiftResult.blockedByPin ? (
                  <Pin size={16} style={{ flexShrink: 0 }} />
                ) : (
                  <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                )}
                <div>
                  <strong>{lastShiftResult.summary}</strong>
                  {lastShiftResult.affectedTaskIds.length > 0 && (
                    <span className="mono" style={{ marginLeft: 8, fontSize: 11.5 }}>
                      Moved: [{lastShiftResult.affectedTaskIds.join(', ')}]
                    </span>
                  )}
                  <span style={{ marginLeft: 8, fontSize: 11.5 }}>
                    · Live Drift Alerts recalculated ({liveDriftAlerts.length})
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Timeline Header Row */}
          <div className="gantt-header-row">
            <div>Task · Dependency · Shift Controls</div>
            <div style={{ position: 'relative', height: 16 }}>
              {MONTH_TICKS.map((tick) => {
                const leftPct = (tick.day / timelineMaxDay) * 100;
                if (leftPct > 94) return null;
                return (
                  <span
                    key={tick.label}
                    style={{
                      position: 'absolute',
                      left: `${leftPct}%`,
                      fontSize: 10.5,
                      color: 'var(--ink-500)',
                    }}
                  >
                    {tick.label}
                  </span>
                );
              })}
            </div>
            <div style={{ textAlign: 'right' }}>Slip vs BL-1</div>
          </div>

          {/* Task Rows */}
          {filteredTasks.map((task) => {
            const bl1 = task.baselines.find((b) => b.baselineId === 'BL-1');
            const slipDays = bl1 ? task.startDay - bl1.startDay : 0;
            const leftPct = Math.max(0, (task.startDay / timelineMaxDay) * 100);
            const widthPct = Math.max(
              task.durationDays <= 2 ? 2.4 : 4,
              (task.durationDays / timelineMaxDay) * 100
            );
            const barColor = task.pinned
              ? '#6D28D9'
              : task.status === 'Blocked'
                ? '#DC2626'
                : task.status === 'Closed'
                  ? '#059669'
                  : '#0D9488';

            const slipExposureActive =
              typeof task.slipSensitivityUsd === 'number' &&
              task.slipSensitivityUsd < 0 &&
              (slipDays >= 7 ||
                (typeof task.slipThresholdDay === 'number' &&
                  task.startDay > task.slipThresholdDay));

            return (
              <div key={task.id} className="gantt-row" data-testid={`gantt-task-row-${task.id}`}>
                {/* Left Task Details & Controls */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--ink-400)' }}>
                      {task.id}
                    </span>
                    <span style={{ fontWeight: 700, fontSize: 12.6, color: 'var(--ink-900)' }}>
                      {task.name}
                    </span>
                    {task.pinned && (
                      <span className="pill pill-violet" style={{ padding: '1px 6px', fontSize: 10 }}>
                        <Pin size={9} /> Pinned
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 11.2, color: 'var(--ink-500)', marginTop: 2 }}>
                    {task.owner} · Day {task.startDay}–{task.startDay + task.durationDays} ({task.durationDays}d)
                    {task.predecessorId && (
                      <span className="mono" style={{ marginLeft: 5, color: 'var(--teal-700)' }}>
                        ← {task.predecessorId}
                        {task.lagDays > 0 ? ` +${task.lagDays}d` : ''}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      data-testid={`task-shift-minus7-${task.id}`}
                      className="btn btn-xs"
                      onClick={() => handleShiftTask(task.id, -7)}
                      title="Pull task start earlier by 7 days"
                    >
                      -7d
                    </button>
                    <button
                      type="button"
                      data-testid={`task-shift-plus7-${task.id}`}
                      className="btn btn-xs"
                      onClick={() => handleShiftTask(task.id, 7)}
                      title="Delay task start by 7 days (cascades to unpinned auto-scheduled successors)"
                    >
                      +7d
                    </button>
                    <button
                      type="button"
                      data-testid={`task-shift-plus14-${task.id}`}
                      className="btn btn-xs"
                      onClick={() => handleShiftTask(task.id, 14)}
                      title="Delay task start by 14 days"
                    >
                      +14d
                    </button>
                    <button
                      type="button"
                      data-testid={`task-pin-toggle-${task.id}`}
                      className={`btn btn-xs ${task.pinned ? 'btn-violet' : ''}`}
                      onClick={() => handleTogglePin(task.id)}
                    >
                      <Pin size={10} />
                      {task.pinned ? 'Unpin' : 'Pin'}
                    </button>
                  </div>
                </div>

                {/* Middle Visual Bar + Named Baselines */}
                <div className="gantt-track">
                  <div
                    className="gantt-bar"
                    style={{
                      left: `${leftPct}%`,
                      width: `${Math.min(100 - leftPct, widthPct)}%`,
                      background: barColor,
                    }}
                    title={`${task.name}: Day ${task.startDay} → Day ${task.startDay + task.durationDays} (${task.progressPct}%)`}
                  >
                    <div
                      className="gantt-bar-progress"
                      style={{ width: `${task.progressPct}%` }}
                    />
                    <span style={{ position: 'relative', zIndex: 1 }}>
                      {task.durationDays <= 2 ? '◆' : `${task.progressPct}%`}
                    </span>
                  </div>

                  {/* Named Baseline Comparison Bars */}
                  {BASELINE_META.filter((bm) => visibleBaselines[bm.id]).map((bm) => {
                    const b = task.baselines.find((x) => x.baselineId === bm.id);
                    if (!b) return null;
                    const bLeft = Math.max(0, (b.startDay / timelineMaxDay) * 100);
                    const bWidth = Math.max(2, (b.durationDays / timelineMaxDay) * 100);
                    return (
                      <div
                        key={bm.id}
                        className="gantt-baseline"
                        style={{
                          left: `${bLeft}%`,
                          width: `${Math.min(100 - bLeft, bWidth)}%`,
                          background: bm.color,
                          opacity: 0.72,
                        }}
                        title={`${bm.label}: Day ${b.startDay} → Day ${b.startDay + b.durationDays}`}
                      />
                    );
                  })}
                </div>

                {/* Right Slip Pill */}
                <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                  <span
                    className={`pill tabular ${
                      slipDays >= 14
                        ? 'pill-red'
                        : slipDays >= 7
                          ? 'pill-amber'
                          : slipDays < 0
                            ? 'pill-teal'
                            : 'pill-green'
                    }`}
                    data-testid={`task-slip-badge-${task.id}`}
                  >
                    {slipDays > 0
                      ? `+${slipDays}d vs BL-1`
                      : slipDays < 0
                        ? `${slipDays}d ahead`
                        : 'On BL-1'}
                  </span>
                  {slipExposureActive && task.slipSensitivityUsd && (
                    <span className="pill pill-red mono" style={{ fontSize: 10 }}>
                      {formatUsdCompact(task.slipSensitivityUsd)} risk
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION B: STAGE GATE PROGRESSION + FIELD PERMISSIONS DRAWER */}
      <div className="split-2">
        {/* LEFT: Stage Gate Progression */}
        <div className="card" data-testid="stage-gates-section">
          <div className="card-header">
            <h2 className="card-title">
              <Layers size={15} color="#6D28D9" />
              Stage Gate Progression &amp; Conditional Routing
            </h2>
            <span className="pill pill-slate">{visibleGates.length} Visible Gates</span>
          </div>
          <div className="card-body">
            {visibleGates.length === 0 ? (
              <div className="callout callout-amber">
                <Lock size={15} />
                <div>No stage gates visible in your current RBAC scope.</div>
              </div>
            ) : (
              <div className="section-stack" style={{ gap: 13 }}>
                {/* Gate Selector Pills */}
                <div className="filter-strip">
                  {visibleGates.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      data-testid={`gate-select-${g.id}`}
                      className={`chip-btn ${selectedGate?.id === g.id ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedGateId(g.id);
                        setGateFeedback(null);
                      }}
                    >
                      {g.gateCode} · {g.id.replace('GATE-', '')} ({g.state})
                    </button>
                  ))}
                </div>

                {selectedGate && selectedGateInitiative && (
                  <>
                    {/* Gate Summary Header */}
                    <div
                      style={{
                        padding: '11px 13px',
                        borderRadius: 9,
                        border: '1px solid var(--border)',
                        background: 'var(--surface-subtle)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div>
                          <span className="pill pill-plum mono" style={{ marginRight: 7 }}>
                            {selectedGate.gateCode}
                          </span>
                          <strong style={{ fontSize: 14 }}>{selectedGate.gateName}</strong>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span
                            className={`pill ${
                              selectedGate.state === 'Approved'
                                ? 'pill-green'
                                : selectedGate.state === 'SentBack'
                                  ? 'pill-red'
                                  : 'pill-amber'
                            }`}
                            data-testid="selected-gate-state"
                          >
                            {selectedGate.state}
                          </span>
                          {selectedGate.state === 'Pending' && (
                            <span
                              className={`pill ${
                                selectedGate.daysPending > selectedGate.slaDays
                                  ? 'pill-red'
                                  : 'pill-slate'
                              }`}
                            >
                              <Clock size={11} />
                              {selectedGate.daysPending}d / {selectedGate.slaDays}d SLA
                            </span>
                          )}
                        </div>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ink-500)', marginTop: 5 }}>
                        {projectLabel}: <strong>{selectedGateInitiative.name}</strong> · Investment:{' '}
                        <strong className="tabular">
                          {formatUsdCompact(selectedGateInitiative.investmentUsd)}
                        </strong>{' '}
                        · IRR: <strong>{selectedGateInitiative.irrPct}%</strong> · Payback:{' '}
                        <strong>{selectedGateInitiative.paybackMonths}m</strong>
                      </div>
                    </div>

                    {/* Approver Steps */}
                    <div>
                      <div
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          color: 'var(--ink-500)',
                          marginBottom: 6,
                        }}
                      >
                        Parallel &amp; Sequential Approver Routing
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
                        {selectedGate.approvers.map((step, idx) => {
                          const cfoTriggered =
                            typeof step.conditionalMinInvestmentUsd === 'number' &&
                            selectedGateInitiative.investmentUsd >= step.conditionalMinInvestmentUsd;
                          return (
                            <div
                              key={idx}
                              style={{
                                border: cfoTriggered
                                  ? '1.5px solid var(--violet-600)'
                                  : '1px solid var(--border)',
                                borderRadius: 8,
                                padding: '8px 10px',
                                background: cfoTriggered ? '#FAF9FF' : 'var(--surface)',
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 4,
                                  marginBottom: 3,
                                }}
                              >
                                <span style={{ fontWeight: 700, fontSize: 12.5 }}>
                                  {step.approverRole}
                                </span>
                                <span
                                  className={`pill ${
                                    step.status === 'Approved'
                                      ? 'pill-green'
                                      : step.status === 'SentBack'
                                        ? 'pill-red'
                                        : 'pill-amber'
                                  }`}
                                >
                                  {step.status}
                                </span>
                              </div>
                              <div style={{ fontSize: 11.5, color: 'var(--ink-700)' }}>
                                {step.approverName}
                              </div>
                              <div style={{ fontSize: 10.8, color: 'var(--ink-500)', marginTop: 3 }}>
                                Step {step.order} · {step.mode}
                              </div>
                              {step.conditionalMinInvestmentUsd && (
                                <div style={{ marginTop: 5 }}>
                                  <span className="pill pill-violet" style={{ fontSize: 10 }}>
                                    Conditional &ge; {formatUsdCompact(step.conditionalMinInvestmentUsd)}{' '}
                                    {cfoTriggered ? '(Active)' : '(Waived)'}
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Auto-Passing & Conditional Checklist */}
                    <div>
                      <div
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          color: 'var(--ink-500)',
                          marginBottom: 6,
                        }}
                      >
                        Auto-Passing &amp; Conditional Gate Checklist
                      </div>
                      <div className="section-stack" style={{ gap: 6 }}>
                        {checklistItems.map((chk) => (
                          <div
                            key={chk.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 10,
                              padding: '7px 10px',
                              border: '1px solid var(--border)',
                              borderRadius: 7,
                              background: 'var(--surface)',
                            }}
                          >
                            <div>
                              <div style={{ fontWeight: 600, fontSize: 12.2 }}>{chk.label}</div>
                              <div style={{ fontSize: 11.2, color: 'var(--ink-500)' }}>
                                {chk.ruleDetail}
                              </div>
                            </div>
                            <span
                              className={`pill ${
                                chk.status === 'AutoPassed' || chk.status === 'Passed'
                                  ? 'pill-green'
                                  : chk.status === 'AutoFailed'
                                    ? 'pill-red'
                                    : chk.status === 'Pending'
                                      ? 'pill-amber'
                                      : 'pill-slate'
                              }`}
                            >
                              {chk.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Decision Controls */}
                    <div
                      style={{
                        borderTop: '1px solid var(--border)',
                        paddingTop: 11,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <input
                        type="text"
                        data-testid="gate-decision-note"
                        className="input-field"
                        placeholder="Decision note (recorded in gate audit history)..."
                        value={gateNote}
                        onChange={(e) => setGateNote(e.target.value)}
                      />
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          data-testid="gate-approve-btn"
                          className="btn btn-teal"
                          onClick={() => handleGateDecision('Approved')}
                        >
                          <CheckCircle2 size={14} />
                          Approve Gate
                        </button>
                        <button
                          type="button"
                          data-testid="gate-sendback-btn"
                          className="btn btn-danger-outline"
                          onClick={() => handleGateDecision('SentBack')}
                        >
                          <XCircle size={14} />
                          Send Back
                        </button>
                        <span style={{ fontSize: 11.5, color: 'var(--ink-500)' }}>
                          Active role approver scope:{' '}
                          <strong>
                            {persona.canApproveGates.length > 0
                              ? persona.canApproveGates.join(', ')
                              : 'None (View Only)'}
                          </strong>
                        </span>
                      </div>

                      {gateFeedback && (
                        <div
                          className={`callout ${
                            gateFeedback.ok ? 'callout-green' : 'callout-red'
                          }`}
                          data-testid="gate-decision-feedback"
                        >
                          {gateFeedback.ok ? <CheckCircle2 size={15} /> : <ShieldAlert size={15} />}
                          <div>{gateFeedback.message}</div>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Field Permissions Drawer */}
        <div className="card" data-testid="field-permissions-section">
          <div className="card-header">
            <h2 className="card-title">
              <Lock size={15} color="#D97706" />
              Role &amp; Stage-Gate Field Permissions
            </h2>
            {selectedGateInitiative && (
              <span className="pill pill-slate mono">{selectedGateInitiative.code}</span>
            )}
          </div>
          <div className="card-body">
            {!selectedGateInitiative ? (
              <div style={{ color: 'var(--ink-500)', fontSize: 12.5 }}>
                Select a visible gate to inspect live field-level editability and padlock tooltips.
              </div>
            ) : (
              <div className="section-stack" style={{ gap: 11 }}>
                <p style={{ margin: 0, fontSize: 12.2, color: 'var(--ink-500)' }}>
                  Evaluated live via <code className="mono">canEditField()</code> for{' '}
                  <strong>{persona.name}</strong> ({persona.title}) on{' '}
                  <strong>{selectedGateInitiative.name}</strong>. Approve or send back a pending
                  gate to watch stage-locked fields unlock live!
                </p>

                {(
                  [
                    {
                      field: 'approvalTrackType',
                      label: 'Approval Track Type',
                      value: selectedGateInitiative.approvalTrackType,
                      note: 'Admin-only governance field & locked while G3 pending',
                    },
                    {
                      field: 'stageEndDate',
                      label: 'Stage End Date',
                      value: selectedGateInitiative.stageEndDate,
                      note: 'Locked while G2 / G3 approval is pending',
                    },
                    {
                      field: 'committedAnnualBenefitUsd',
                      label: 'Committed Annual Benefit',
                      value: formatUsdCompact(selectedGateInitiative.committedAnnualBenefitUsd),
                      note: 'Locked mid-approval so business case values cannot shift',
                    },
                    {
                      field: 'task_progress',
                      label: 'Workplan Task Progress %',
                      value: 'Operational Execution Update',
                      note: 'Editable even by External Partner on assigned workplans',
                    },
                  ] as const
                ).map((item) => {
                  const perm = getFieldPermission(selectedGateInitiative.id, item.field);
                  return (
                    <div
                      key={item.field}
                      data-testid={`field-perm-${item.field}`}
                      title={perm.reason}
                      style={{
                        border: perm.editable
                          ? '1px solid var(--green-200)'
                          : '1px solid var(--amber-200)',
                        background: perm.editable ? 'var(--green-50)' : 'var(--amber-50)',
                        borderRadius: 9,
                        padding: '10px 12px',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                          {perm.editable ? (
                            <Unlock size={14} color="#059669" />
                          ) : (
                            <Lock size={14} color="#B45309" />
                          )}
                          <span style={{ fontWeight: 700, fontSize: 12.8 }}>{item.label}</span>
                          <code className="mono" style={{ fontSize: 10.8, color: 'var(--ink-500)' }}>
                            {item.field}
                          </code>
                        </div>
                        <span className={`pill ${perm.editable ? 'pill-green' : 'pill-amber'}`}>
                          {perm.editable ? 'Editable' : 'Locked Read-Only'}
                        </span>
                      </div>
                      <div
                        style={{
                          marginTop: 6,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          fontSize: 12,
                        }}
                      >
                        <span style={{ fontWeight: 600, color: 'var(--ink-900)' }}>
                          Value: {item.value}
                        </span>
                      </div>
                      <div
                        style={{
                          marginTop: 4,
                          fontSize: 11.5,
                          color: perm.editable ? '#065F46' : '#92400E',
                          fontWeight: 500,
                        }}
                      >
                        {perm.reason}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SECTION C: KPI LOCK GUARD + RISK-TO-ISSUE CONVERTER */}
      <div className="split-2-even">
        {/* LEFT: KPI Lock Guard */}
        <div className="card" data-testid="kpi-lock-section">
          <div className="card-header">
            <h2 className="card-title">
              <Lock size={15} color="#0D9488" />
              KPI Lock Guard (TimeLocked · StageLocked · Draft)
            </h2>
            <button
              type="button"
              className="btn btn-xs"
              onClick={() => setShowAllKpis((v) => !v)}
            >
              {showAllKpis ? 'Show Curated Sample' : `Show All (${visibleKpis.length})`}
            </button>
          </div>
          <div className="card-body">
            {kpiFeedback && (
              <div
                className={`callout ${kpiFeedback.ok ? 'callout-green' : 'callout-red'}`}
                style={{ marginBottom: 12 }}
                data-testid="kpi-update-feedback"
              >
                {kpiFeedback.ok ? <CheckCircle2 size={15} /> : <Lock size={15} />}
                <div>
                  <strong className="mono">{kpiFeedback.kpiId}:</strong> {kpiFeedback.message}
                </div>
              </div>
            )}

            <div className="table-wrap" style={{ maxHeight: 340, overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>KPI &amp; GL Code</th>
                    <th>Lock State</th>
                    <th>Realized / Plan</th>
                    <th>Guard Check</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedKpis.map((kpi) => (
                    <tr key={kpi.id}>
                      <td>
                        <div style={{ fontWeight: 600, fontSize: 12.2 }}>{kpi.name}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 2, flexWrap: 'wrap' }}>
                          <span
                            className={`pill mono ${
                              kpi.glCode === 'REDACTED' ? 'pill-red' : 'pill-slate'
                            }`}
                            style={{ fontSize: 10 }}
                          >
                            {kpi.glCode}
                          </span>
                          {!kpi.ownerConfirmed && (
                            <span className="pill pill-amber" style={{ fontSize: 10 }}>
                              Unconfirmed since {kpi.lastConfirmedMonth}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span
                          className={`pill ${
                            kpi.lockState === 'TimeLocked'
                              ? 'pill-red'
                              : kpi.lockState === 'StageLocked'
                                ? 'pill-amber'
                                : kpi.lockState === 'Draft'
                                  ? 'pill-violet'
                                  : 'pill-green'
                          }`}
                          title={kpi.lockReason ?? kpi.lockState}
                        >
                          {(kpi.lockState === 'TimeLocked' || kpi.lockState === 'StageLocked') && (
                            <Lock size={10} />
                          )}
                          {kpi.lockState}
                        </span>
                      </td>
                      <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                        <strong>{formatUsdCompact(kpi.realizedUsd)}</strong>
                        <span style={{ color: 'var(--ink-400)' }}>
                          {' '}
                          / {formatUsdCompact(kpi.planUsd)}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          data-testid={`kpi-edit-btn-${kpi.id}`}
                          className="btn btn-xs"
                          onClick={() => handleAttemptKpiEdit(kpi)}
                        >
                          Attempt Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* RIGHT: First-Class Risks & Issues RAID Converter */}
        <div className="card" data-testid="raid-section">
          <div className="card-header">
            <h2 className="card-title">
              <AlertTriangle size={15} color="#DC2626" />
              First-Class Risks &amp; Issues (One-Click Convert)
            </h2>
            <span className="pill pill-slate">{visibleRaid.length} Visible Items</span>
          </div>
          <div className="card-body">
            {raidFeedback && (
              <div
                className={`callout ${raidFeedback.ok ? 'callout-green' : 'callout-red'}`}
                style={{ marginBottom: 12 }}
                data-testid="raid-convert-feedback"
              >
                {raidFeedback.ok ? <CheckCircle2 size={15} /> : <ShieldAlert size={15} />}
                <div>{raidFeedback.message}</div>
              </div>
            )}

            {visibleRaid.length === 0 ? (
              <div style={{ color: 'var(--ink-500)', fontSize: 12.5 }}>
                No RAID entries visible under your active RBAC scope.
              </div>
            ) : (
              <div className="section-stack" style={{ gap: 10 }}>
                {visibleRaid.map((item) => {
                  const canConvert = item.kind === 'Risk' && item.status !== 'Retired';
                  return (
                    <div
                      key={item.id}
                      data-testid={`raid-card-${item.id}`}
                      style={{
                        border: '1px solid var(--border)',
                        borderLeft: `4px solid ${
                          item.status === 'Retired'
                            ? '#9CA3AF'
                            : item.kind === 'Issue'
                              ? '#DC2626'
                              : '#D97706'
                        }`,
                        borderRadius: 9,
                        padding: '10px 12px',
                        background:
                          item.status === 'Retired' ? 'var(--surface-muted)' : 'var(--surface)',
                        opacity: item.status === 'Retired' ? 0.8 : 1,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          marginBottom: 4,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="mono" style={{ fontWeight: 700, fontSize: 11.5 }}>
                            {item.id}
                          </span>
                          <span
                            className={`pill ${
                              item.kind === 'Issue' ? 'pill-red' : 'pill-amber'
                            }`}
                          >
                            {item.kind}
                          </span>
                          <span
                            className={`pill tabular ${
                              item.score >= 20 ? 'pill-red' : 'pill-slate'
                            }`}
                          >
                            Score {item.score} ({item.likelihood}×{item.impact})
                          </span>
                          <span
                            className={`pill ${
                              item.status === 'Retired' ? 'pill-slate' : 'pill-blue'
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                        {canConvert && (
                          <button
                            type="button"
                            data-testid={`convert-risk-btn-${item.id}`}
                            className="btn btn-sm btn-primary"
                            onClick={() => handleConvertRisk(item.id)}
                          >
                            Convert to Issue <ArrowRight size={12} />
                          </button>
                        )}
                      </div>

                      <div style={{ fontWeight: 700, fontSize: 12.8, marginBottom: 3 }}>
                        {item.title}
                      </div>
                      <div style={{ fontSize: 11.8, color: 'var(--ink-500)', marginBottom: 5 }}>
                        {item.description}
                      </div>
                      <div style={{ fontSize: 11.2, color: 'var(--ink-500)', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <span>Owner: {item.owner}</span>
                        <span>{initNameById[item.initiativeId] ?? item.initiativeId}</span>
                        {item.linkedIssueId && (
                          <span className="mono" style={{ color: 'var(--violet-700)', fontWeight: 700 }}>
                            Retired → Linked Issue: {item.linkedIssueId}
                          </span>
                        )}
                        {item.sourceRiskId && (
                          <span className="mono" style={{ color: 'var(--teal-700)', fontWeight: 700 }}>
                            Converted from Risk: {item.sourceRiskId}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
