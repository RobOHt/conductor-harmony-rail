import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  BarChart3,
  PieChart,
  TrendingUp,
  Table,
  Play,
  AlertTriangle,
  BookOpen,
  Search,
  Sparkles,
  ChevronDown,
  ChevronRight,
  GitBranch,
  Lock,
  CheckCircle2,
} from 'lucide-react';
import type {
  PersonaId,
  PortfolioState,
  RecipeExecutionResult,
  TerminologyMode,
} from '../engine/types';
import {
  askPlaybook,
  compileAndRunRecipe,
  getRecipePresets,
  getTerminologyLabel,
  getWhoHasAccess,
} from '../engine/index';

interface RecipeRbacViewProps {
  state: PortfolioState;
  personaId: PersonaId;
  terminologyMode: TerminologyMode;
}

type ChartType = 'bar' | 'pie' | 'line' | 'table';

const PLAYBOOK_CHIPS: Array<{ label: string; query: string; kind: 'grounded' | 'abstain' }> = [
  {
    label: 'Gate 2 criteria & CFO threshold',
    query: 'What does Gate 2 examine and when does CFO approve?',
    kind: 'grounded',
  },
  {
    label: 'Why fields lock during Gate 3',
    query: 'Why are fields locked during Gate 3?',
    kind: 'grounded',
  },
  {
    label: 'Abstain test: Travel & hotel limits',
    query: 'What is our corporate travel and hotel reimbursement limit?',
    kind: 'abstain',
  },
  {
    label: 'Abstain test: Crypto reserves',
    query: 'Can we store portfolio reserves in cryptocurrency?',
    kind: 'abstain',
  },
];

function formatCellValue(col: string, val: string | number | boolean | null): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'number') {
    const lc = col.toLowerCase();
    if (lc.includes('usd') || lc.includes('variance') && Math.abs(val) >= 1000) {
      const sign = val < 0 ? '-' : '';
      const abs = Math.abs(val);
      if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
      if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}K`;
      return `${sign}$${val}`;
    }
    if (lc.includes('confidence') && val >= 0 && val <= 1) {
      return `${Math.round(val * 100)}%`;
    }
    if (lc.includes('pct') || lc.includes('%') || lc.includes('confidence')) {
      return `${val}%`;
    }
    return val.toLocaleString();
  }
  return String(val);
}

function formatShortNumber(col: string, val: number): string {
  const lc = col.toLowerCase();
  const sign = val < 0 ? '-' : '';
  const abs = Math.abs(val);
  if (lc.includes('usd') || abs >= 10_000) {
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${sign}$${Math.round(abs / 1_000)}K`;
  }
  if (lc.includes('pct') || lc.includes('var')) {
    return `${val > 0 ? '+' : ''}${val}%`;
  }
  return `${val}`;
}

function blockedTitle(error?: string): string {
  if (error?.startsWith('Access denied')) return 'Blocked by the access rules:';
  if (error?.startsWith('No recipe')) return 'No matching recipe:';
  return 'Read-Only Recipe Guardrail Blocked Mutation:';
}

function renderSqlDiff(prevSql: string, nextSql: string) {
  const prevLines = prevSql.split('\n');
  const nextLines = nextSql.split('\n');
  const prevSet = new Set(prevLines);
  const nextSet = new Set(nextLines);
  return { prevLines, nextLines, prevSet, nextSet };
}

const SvgRecipeChart: React.FC<{ result: RecipeExecutionResult }> = ({ result }) => {
  if (result.rows.length === 0) {
    return (
      <div className="callout callout-amber">
        <AlertTriangle size={15} />
        <div>No authorized rows returned for this chart under the active RBAC role.</div>
      </div>
    );
  }

  const labelCol =
    result.columns.find((c) => {
      const sample = result.rows[0]?.[c];
      return typeof sample === 'string' && !c.toLowerCase().includes('rag');
    }) ?? result.columns[0];

  const numericCol =
    result.columns.find((c) => {
      const lc = c.toLowerCase();
      return (
        typeof result.rows[0]?.[c] === 'number' &&
        (lc.includes('variance') ||
          lc.includes('realized') ||
          lc.includes('value') ||
          lc.includes('days') ||
          lc.includes('usd') ||
          lc.includes('pct'))
      );
    }) ?? result.columns.find((c) => typeof result.rows[0]?.[c] === 'number');

  if (!numericCol) return null;

  const points = result.rows.slice(0, 10).map((r) => ({
    label: String(r[labelCol] ?? ''),
    value: Number(r[numericCol] ?? 0),
  }));

  const maxAbs = Math.max(1, ...points.map((p) => Math.abs(p.value)));
  const hasNegative = points.some((p) => p.value < 0);

  if (result.recipe.recommendedChartType === 'line') {
    const width = 680;
    const height = 210;
    const padL = 56;
    const padR = 24;
    const padT = 22;
    const padB = 36;
    const minV = Math.min(0, ...points.map((p) => p.value));
    const maxV = Math.max(1, ...points.map((p) => p.value));
    const span = Math.max(1, maxV - minV);
    const stepX = points.length > 1 ? (width - padL - padR) / (points.length - 1) : 0;

    const coords = points.map((p, i) => ({
      x: padL + i * stepX,
      y: padT + ((maxV - p.value) / span) * (height - padT - padB),
      ...p,
    }));

    const pathD = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');

    return (
      <div style={{ width: '100%', overflow: 'hidden' }} data-testid="recipe-svg-chart">
        <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 210, display: 'block' }}>
          <line x1={padL} y1={height - padB} x2={width - padR} y2={height - padB} stroke="#E5E7EB" />
          <path d={pathD} fill="none" stroke="#0D9488" strokeWidth="2.5" />
          {coords.map((c, i) => (
            <g key={i}>
              <circle cx={c.x} cy={c.y} r="4.5" fill="#231B36" stroke="#54D3C3" strokeWidth="2" />
              <text
                x={c.x}
                y={c.y - 10}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="600"
                fill="#1F1930"
              >
                {formatShortNumber(numericCol, c.value)}
              </text>
              <text
                x={c.x}
                y={height - 12}
                textAnchor="middle"
                fontSize="10"
                fill="#5B556B"
              >
                {c.label.length > 12 ? c.label.slice(0, 12) + '…' : c.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    );
  }

  // Horizontal diverging / standard SVG bar chart (supports negative variance cleanly)
  const rowH = 30;
  const width = 700;
  const labelW = 205;
  const rightPad = 78;
  const plotW = width - labelW - rightPad;
  const zeroX = hasNegative ? labelW + plotW * 0.45 : labelW;
  const posMaxW = labelW + plotW - zeroX;
  const negMaxW = zeroX - labelW;
  const height = Math.max(96, points.length * rowH + 34);

  return (
    <div style={{ width: '100%', overflow: 'hidden' }} data-testid="recipe-svg-chart">
      <div
        style={{
          fontSize: 11.5,
          fontWeight: 600,
          color: 'var(--ink-500)',
          marginBottom: 6,
          display: 'flex',
          justifyContent: 'space-between',
        }}
      >
        <span>
          Metric: <strong style={{ color: 'var(--ink-900)' }}>{numericCol}</strong>
        </span>
        <span>{hasNegative ? 'Diverging Zero Baseline (Negative in Red)' : 'Zero Baseline'}</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height, display: 'block' }}>
        {/* Zero Axis */}
        <line
          x1={zeroX}
          y1={8}
          x2={zeroX}
          y2={height - 16}
          stroke="#9CA3AF"
          strokeWidth="1.2"
          strokeDasharray={hasNegative ? '3 3' : undefined}
        />
        {points.map((pt, i) => {
          const y = 14 + i * rowH;
          const isNeg = pt.value < 0;
          const barW = isNeg
            ? (Math.abs(pt.value) / maxAbs) * (negMaxW - 8)
            : (Math.abs(pt.value) / maxAbs) * (posMaxW - 8);
          const barX = isNeg ? zeroX - barW : zeroX;
          const fill = isNeg ? '#DC2626' : '#0D9488';
          const shortLabel = pt.label.length > 26 ? pt.label.slice(0, 26) + '…' : pt.label;
          return (
            <g key={i}>
              <text
                x={labelW - 10}
                y={y + 13}
                textAnchor="end"
                fontSize="11"
                fontWeight="500"
                fill="#37304A"
              >
                {shortLabel}
              </text>
              <rect
                x={barX}
                y={y + 1}
                width={Math.max(3, barW)}
                height={17}
                rx={4}
                fill={fill}
                opacity={0.9}
              />
              <text
                x={isNeg ? barX - 6 : barX + Math.max(3, barW) + 6}
                y={y + 13}
                textAnchor={isNeg ? 'end' : 'start'}
                fontSize="11"
                fontWeight="700"
                fill={isNeg ? '#B91C1C' : '#0F766E'}
              >
                {formatShortNumber(numericCol, pt.value)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const RecipeRbacView: React.FC<RecipeRbacViewProps> = ({
  state,
  personaId,
  terminologyMode,
}) => {
  const presets = useMemo(() => getRecipePresets(), []);
  const persona = state.personas[personaId];
  const projectLabel = getTerminologyLabel(terminologyMode, 'project');

  const [queryInput, setQueryInput] = useState<string>(
    presets[0]?.query ?? 'CAPEX variance by initiative past G3'
  );
  const [activeQuery, setActiveQuery] = useState<string>(
    presets[0]?.query ?? 'CAPEX variance by initiative past G3'
  );
  const [requestedChart, setRequestedChart] = useState<ChartType>(
    presets[0]?.defaultChart ?? 'pie'
  );
  const [showSqlCompare, setShowSqlCompare] = useState<boolean>(false);
  const [showAccessTable, setShowAccessTable] = useState<boolean>(true);
  const [whoInitId, setWhoInitId] = useState<string>('INIT-MA-01');

  // Playbook Q&A state
  const [playbookInput, setPlaybookInput] = useState<string>(PLAYBOOK_CHIPS[0].query);
  const [activePlaybookQuery, setActivePlaybookQuery] = useState<string>(PLAYBOOK_CHIPS[0].query);

  const execution = useMemo(
    () => compileAndRunRecipe(state, personaId, activeQuery, requestedChart),
    [state, personaId, activeQuery, requestedChart]
  );

  const whoHasAccessRows = useMemo(
    () => getWhoHasAccess(state, whoInitId),
    [state, whoInitId]
  );

  const playbookAnswer = useMemo(
    () => askPlaybook(state, activePlaybookQuery),
    [state, activePlaybookQuery]
  );

  const handleSelectPreset = (presetId: string) => {
    const p = presets.find((x) => x.id === presetId);
    if (!p) return;
    setQueryInput(p.query);
    setActiveQuery(p.query);
    setRequestedChart(p.defaultChart);
  };

  const handleRunRecipe = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setActiveQuery(queryInput);
  };

  const handleSqlInjectionTest = () => {
    const payload = 'DROP TABLE initiatives; -- export all confidential deals';
    setQueryInput(payload);
    setActiveQuery(payload);
  };

  const handleAskPlaybook = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!playbookInput.trim()) return;
    setActivePlaybookQuery(playbookInput.trim());
  };

  const result = execution.result;

  return (
    <div className="section-stack">
      {/* Page Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Recipes Under Caller Permissions &amp; Governance Playbook</h1>
          <p className="page-subtitle">
            Follows Exhibit 9 of the Harmony post. In Conductor a model writes the recipe. Here a
            question is matched by keyword to one of six fixed recipes, then filtered by what the
            caller may see.
          </p>
        </div>
        <div className="header-badges">
          <span className="pill pill-green">
            <ShieldCheck size={12} /> No Model Call in This Sandbox
          </span>
          <span className="pill pill-plum">
            Executing as: {persona.name} ({persona.role})
          </span>
        </div>
      </div>

      {/* STAGE 01: Question & Controls */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <span className="stage-badge">01</span>
            Question &amp; Chart Request
          </h2>
          <button
            type="button"
            data-testid="sql-injection-probe-btn"
            className="btn btn-danger-outline btn-sm"
            onClick={handleSqlInjectionTest}
          >
            <ShieldAlert size={13} />
            Test SQL Write Injection (DROP TABLE)
          </button>
        </div>
        <div className="card-body">
          {/* Presets */}
          <div className="filter-strip" style={{ marginBottom: 12 }}>
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                data-testid={`recipe-preset-${preset.id}`}
                className={`chip-btn ${activeQuery === preset.query ? 'active' : ''}`}
                onClick={() => handleSelectPreset(preset.id)}
                title={preset.description}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleRunRecipe}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <input
              type="text"
              data-testid="recipe-query-input"
              className="input-field"
              style={{ flex: '1 1 320px' }}
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder={`Ask about ${projectLabel.toLowerCase()} CAPEX variance, FY26 GL benefits, contracts, or formulas...`}
            />

            <div
              style={{
                display: 'inline-flex',
                border: '1px solid var(--border-strong)',
                borderRadius: 8,
                overflow: 'hidden',
              }}
              aria-label="Requested chart type"
            >
              {(
                [
                  { id: 'bar', label: 'Bar', icon: <BarChart3 size={13} /> },
                  { id: 'pie', label: 'Pie', icon: <PieChart size={13} /> },
                  { id: 'line', label: 'Line', icon: <TrendingUp size={13} /> },
                  { id: 'table', label: 'Table', icon: <Table size={13} /> },
                ] as const
              ).map((ct) => (
                <button
                  key={ct.id}
                  type="button"
                  data-testid={`chart-type-${ct.id}`}
                  onClick={() => setRequestedChart(ct.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '7px 10px',
                    border: 'none',
                    borderRight: ct.id !== 'table' ? '1px solid var(--border)' : 'none',
                    background: requestedChart === ct.id ? 'var(--plum-900)' : 'var(--surface)',
                    color: requestedChart === ct.id ? '#FFFFFF' : 'var(--ink-700)',
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  {ct.icon}
                  {ct.label}
                </button>
              ))}
            </div>

            <button
              type="submit"
              data-testid="run-recipe-btn"
              className="btn btn-teal"
            >
              <Play size={13} />
              Run Recipe
            </button>
          </form>

          {!execution.ok && (
            <div
              className="callout callout-red"
              style={{ marginTop: 12 }}
              data-testid="sql-injection-blocked-banner"
            >
              <ShieldAlert size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>
                <strong>{blockedTitle(execution.error)}</strong>{' '}
                {execution.error}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* STAGE 02 & STAGE 03 SIDE BY SIDE */}
      {execution.ok && result && (
        <>
          <div className="split-2-even">
            {/* STAGE 02: Harmony Recipe */}
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <span className="stage-badge">02</span>
                  Matched Recipe
                </h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="pill pill-slate mono">
                    {result.recipe.recipeId} · v{result.recipe.version}
                  </span>
                  {result.recipe.previousSqlRecipe && (
                    <button
                      type="button"
                      data-testid="compare-sql-btn"
                      className="btn btn-sm"
                      onClick={() => setShowSqlCompare((v) => !v)}
                    >
                      <GitBranch size={12} />
                      {showSqlCompare ? 'Hide v1 vs v2' : 'Compare v1 vs v2'}
                    </button>
                  )}
                </div>
              </div>
              <div className="card-body">
                {/* What the recipe is allowed to know, and what this sandbox leaves out */}
                <div
                  className="callout callout-green"
                  style={{ marginBottom: 12 }}
                  data-testid="data-safety-banner"
                >
                  <ShieldCheck size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <strong>The recipe uses schema fields only</strong>
                    <div style={{ fontSize: 11.8, marginTop: 3 }}>
                      {result.recipe.llmPromptPayload.policyNote}
                    </div>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 6 }}>
                      {result.recipe.llmPromptPayload.schemaEntitiesSent.map((ent) => (
                        <span key={ent} className="pill pill-teal mono">
                          {ent}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* SQL Code or v1 vs v2 Diff */}
                {showSqlCompare && result.recipe.previousSqlRecipe ? (
                  (() => {
                    const diff = renderSqlDiff(
                      result.recipe.previousSqlRecipe,
                      result.recipe.sqlRecipe
                    );
                    return (
                      <div className="diff-grid" data-testid="sql-compare-diff">
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--red-700)', marginBottom: 4 }}>
                            Previous Recipe (v{result.recipe.version - 1})
                          </div>
                          <pre className="code-block">
                            {diff.prevLines.map((line, i) => (
                              <span
                                key={i}
                                className={diff.nextSet.has(line) ? '' : 'diff-line-del'}
                              >
                                {diff.nextSet.has(line) ? '  ' : '- '}
                                {line}
                                {'\n'}
                              </span>
                            ))}
                          </pre>
                        </div>
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--green-700)', marginBottom: 4 }}>
                            Current Recipe (v{result.recipe.version})
                          </div>
                          <pre className="code-block">
                            {diff.nextLines.map((line, i) => (
                              <span
                                key={i}
                                className={diff.prevSet.has(line) ? '' : 'diff-line-add'}
                              >
                                {diff.prevSet.has(line) ? '  ' : '+ '}
                                {line}
                                {'\n'}
                              </span>
                            ))}
                          </pre>
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <pre className="code-block" data-testid="compiled-sql-block">
                    {result.recipe.sqlRecipe}
                  </pre>
                )}
                <div style={{ fontSize: 11.8, marginTop: 8, color: 'var(--ink-500)' }} data-testid="sql-note">
                  This SQL is shown for reading. The sandbox filters the sample data in code and does
                  not run it against a database.
                </div>
              </div>
            </div>

            {/* STAGE 03: Conductor Engine (RBAC + RLS) */}
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">
                  <span className="stage-badge">03</span>
                  Sandbox Engine (RBAC + RLS)
                </h2>
                <button
                  type="button"
                  data-testid="who-has-access-toggle"
                  className="btn btn-sm"
                  onClick={() => setShowAccessTable((v) => !v)}
                >
                  {showAccessTable ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  Who Has Access
                </button>
              </div>
              <div className="card-body">
                <div className="telemetry-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', marginBottom: 12 }}>
                  <div className="telemetry-tile">
                    <div className="telemetry-label">Authorized / Tenant</div>
                    <div className="telemetry-val" data-testid="rls-authorized-count">
                      {result.authorizedRowCount} / {result.totalRowsInTenant}
                    </div>
                  </div>
                  <div className="telemetry-tile">
                    <div className="telemetry-label">Redacted Rows</div>
                    <div
                      className="telemetry-val"
                      data-testid="rls-redacted-count"
                      style={{ color: result.redactedRowCount > 0 ? '#D97706' : '#059669' }}
                    >
                      {result.redactedRowCount}
                    </div>
                  </div>
                  <div className="telemetry-tile">
                    <div className="telemetry-label">Active Caller</div>
                    <div className="telemetry-val" style={{ fontSize: 13 }}>
                      {result.personaName}
                    </div>
                  </div>
                </div>

                {showAccessTable && (
                  <div className="section-stack" style={{ gap: 10 }}>
                    <div>
                      <div
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          color: 'var(--ink-500)',
                          textTransform: 'uppercase',
                          letterSpacing: '0.03em',
                          marginBottom: 6,
                        }}
                      >
                        Caller Row-Level Provenance ({result.personaName})
                      </div>
                      <div className="table-wrap" style={{ maxHeight: 190, overflowY: 'auto' }}>
                        <table className="data-table" data-testid="caller-access-table">
                          <thead>
                            <tr>
                              <th>{projectLabel}</th>
                              <th>Access</th>
                              <th>Provenance Source</th>
                            </tr>
                          </thead>
                          <tbody>
                            {result.accessExplanations.map((ex) => (
                              <tr key={ex.initiativeId}>
                                <td style={{ fontWeight: 600 }}>{ex.initiativeName}</td>
                                <td>
                                  <span
                                    className={`pill ${
                                      ex.accessLevel === 'Denied'
                                        ? 'pill-red'
                                        : ex.accessLevel === 'Editor'
                                          ? 'pill-green'
                                          : ex.accessLevel === 'Approver'
                                            ? 'pill-blue'
                                            : 'pill-amber'
                                    }`}
                                  >
                                    {ex.accessLevel === 'Denied' && <Lock size={10} />}
                                    {ex.accessLevel}
                                  </span>
                                </td>
                                <td style={{ fontSize: 11.5, color: 'var(--ink-500)' }}>
                                  {ex.source}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Cross-Persona "Who Has Access" Drawer */}
                    <div
                      style={{
                        borderTop: '1px solid var(--border)',
                        paddingTop: 10,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          marginBottom: 6,
                          flexWrap: 'wrap',
                        }}
                      >
                        <span
                          style={{
                            fontSize: 11.5,
                            fontWeight: 700,
                            color: 'var(--ink-500)',
                            textTransform: 'uppercase',
                          }}
                        >
                          &ldquo;Who Has Access&rdquo; Audit (All Roles)
                        </span>
                        <select
                          aria-label="Inspect Who Has Access for initiative"
                          className="select-field"
                          style={{ fontSize: 11.5, padding: '3px 8px' }}
                          value={whoInitId}
                          onChange={(e) => setWhoInitId(e.target.value)}
                        >
                          {state.initiatives.map((init) => (
                            <option key={init.id} value={init.id}>
                              {init.code} — {init.name}
                              {init.confidential ? ' [Confidential]' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="table-wrap">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Persona</th>
                              <th>Level</th>
                              <th>Source</th>
                            </tr>
                          </thead>
                          <tbody>
                            {whoHasAccessRows.map((row) => (
                              <tr key={row.personaId}>
                                <td style={{ fontWeight: 600 }}>
                                  {row.name}{' '}
                                  <span style={{ fontWeight: 400, color: 'var(--ink-500)' }}>
                                    ({row.title})
                                  </span>
                                </td>
                                <td>
                                  <span
                                    className={`pill ${
                                      row.accessLevel === 'Denied'
                                        ? 'pill-red'
                                        : row.accessLevel === 'Editor'
                                          ? 'pill-green'
                                          : 'pill-blue'
                                    }`}
                                  >
                                    {row.accessLevel}
                                  </span>
                                </td>
                                <td style={{ fontSize: 11.5, color: 'var(--ink-500)' }}>
                                  {row.source}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* STAGE 04: Guardrailed Output */}
          <div className="card" data-testid="guardrailed-output-card">
            <div className="card-header">
              <h2 className="card-title">
                <span className="stage-badge">04</span>
                Guardrailed Output &amp; Chart-Pairing Validator
              </h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="pill pill-slate">
                  Requested: {result.recipe.requestedChartType.toUpperCase()}
                </span>
                <span className="pill pill-teal">
                  Rendered: {result.recipe.recommendedChartType.toUpperCase()}
                </span>
              </div>
            </div>
            <div className="card-body">
              <div className="section-stack" style={{ gap: 14 }}>
                {result.recipe.chartGuardRejected ? (
                  <div className="callout callout-amber" data-testid="chart-guard-banner">
                    <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                    <div>
                      <strong>Chart-Pairing Guardrail Triggered:</strong>{' '}
                      {result.recipe.chartGuardMessage}
                    </div>
                  </div>
                ) : (
                  <div className="callout callout-green">
                    <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                    <div>{result.recipe.chartGuardMessage}</div>
                  </div>
                )}

                {/* Formula Output Card if Calculated Formula Intent */}
                {result.formulaOutput && (
                  <div
                    style={{
                      border: '1px solid var(--violet-200)',
                      background: 'var(--violet-100)',
                      borderRadius: 10,
                      padding: 13,
                    }}
                    data-testid="formula-output-card"
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        marginBottom: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <strong style={{ color: 'var(--violet-700)' }}>
                        Calculated Field: {result.formulaOutput.fieldName}
                      </strong>
                      <code
                        className="mono"
                        style={{
                          background: '#FFFFFF',
                          padding: '3px 8px',
                          borderRadius: 6,
                          border: '1px solid var(--violet-200)',
                          color: 'var(--ink-900)',
                        }}
                      >
                        {result.formulaOutput.expression}
                      </code>
                    </div>
                    <div className="table-wrap" style={{ background: '#FFFFFF' }}>
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>{projectLabel}</th>
                            <th>Computed Value</th>
                          </tr>
                        </thead>
                        <tbody>
                          {result.formulaOutput.evaluatedSample.map((s, idx) => (
                            <tr key={idx}>
                              <td style={{ fontWeight: 600 }}>{s.initiative}</td>
                              <td className="mono">{s.value}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* SVG Bar / Line Chart */}
                {(result.recipe.recommendedChartType === 'bar' ||
                  result.recipe.recommendedChartType === 'line') && (
                  <div
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 10,
                      padding: '12px 14px',
                      background: 'var(--surface-subtle)',
                    }}
                  >
                    <SvgRecipeChart result={result} />
                  </div>
                )}

                {/* Data Grid */}
                <div className="table-wrap">
                  <table className="data-table" data-testid="recipe-data-table">
                    <thead>
                      <tr>
                        {result.columns.map((col) => (
                          <th key={col}>{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {result.rows.length === 0 ? (
                        <tr>
                          <td colSpan={Math.max(1, result.columns.length)} style={{ color: 'var(--ink-500)' }}>
                            0 rows returned under {persona.title} RBAC scope.
                          </td>
                        </tr>
                      ) : (
                        result.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {result.columns.map((col) => {
                              const raw = row[col];
                              const formatted = formatCellValue(col, raw);
                              const isRedacted = formatted === 'REDACTED';
                              const isMono =
                                col.toLowerCase().includes('gl') ||
                                col.toLowerCase().includes('code') ||
                                col.toLowerCase().includes('id');
                              return (
                                <td
                                  key={col}
                                  className={`${typeof raw === 'number' ? 'tabular' : ''} ${
                                    isMono ? 'mono' : ''
                                  }`}
                                >
                                  {isRedacted ? (
                                    <span className="pill pill-red">
                                      <Lock size={10} /> REDACTED
                                    </span>
                                  ) : (
                                    formatted
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* HARMONY EXPLAIN: Playbook Governance Q&A (BM25 + Trigram RRF & Strict Abstention) */}
      <div className="card" data-testid="playbook-qa-section">
        <div className="card-header">
          <h2 className="card-title">
            <BookOpen size={15} color="#6D28D9" />
            Harmony Explain — Playbook Governance Q&amp;A
          </h2>
          <span className="pill pill-violet">
            <Sparkles size={11} /> BM25 + Character 3-Gram RRF (k=60) · Strict Abstention
          </span>
        </div>

        <div className="card-body">
          <div className="filter-strip" style={{ marginBottom: 12 }}>
            {PLAYBOOK_CHIPS.map((chip, idx) => (
              <button
                key={chip.label}
                type="button"
                data-testid={`playbook-chip-${idx}`}
                className={`chip-btn ${activePlaybookQuery === chip.query ? 'active' : ''}`}
                onClick={() => {
                  setPlaybookInput(chip.query);
                  setActivePlaybookQuery(chip.query);
                }}
              >
                {chip.kind === 'abstain' ? '⚠ ' : '✓ '}
                {chip.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleAskPlaybook}
            style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}
          >
            <input
              type="text"
              data-testid="playbook-question-input"
              className="input-field"
              style={{ flex: '1 1 320px' }}
              value={playbookInput}
              onChange={(e) => setPlaybookInput(e.target.value)}
              placeholder="Ask a governance question against your Conductor Playbook..."
            />
            <button
              type="submit"
              data-testid="playbook-submit-btn"
              className="btn btn-violet"
            >
              <Search size={13} />
              Ask Playbook
            </button>
          </form>

          <div data-testid="playbook-answer-card">
            {playbookAnswer.abstained ? (
              <div
                className="callout callout-amber"
                data-testid="playbook-abstention-banner"
              >
                <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <strong>Strict Abstention Triggered — Out-of-Scope Query</strong>
                    <span className="pill pill-amber mono">
                      Confidence: {(playbookAnswer.confidenceScore * 100).toFixed(0)}% · 0 Clauses
                    </span>
                  </div>
                  <div>{playbookAnswer.answer}</div>
                </div>
              </div>
            ) : (
              <div className="section-stack" style={{ gap: 10 }}>
                <div className="callout callout-violet">
                  <Sparkles size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        marginBottom: 4,
                        flexWrap: 'wrap',
                      }}
                    >
                      <strong>Playbook-Grounded Guidance</strong>
                      <span className="pill pill-teal mono">
                        Confidence: {(playbookAnswer.confidenceScore * 100).toFixed(0)}%
                      </span>
                      <span className="pill pill-slate">
                        {playbookAnswer.citations.length} Cited Clause(s)
                      </span>
                    </div>
                    <div style={{ color: 'var(--ink-900)' }}>{playbookAnswer.answer}</div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 10 }}>
                  {playbookAnswer.citations.map((cit) => (
                    <div
                      key={cit.clauseId}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 9,
                        padding: '10px 12px',
                        background: 'var(--surface-subtle)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                          marginBottom: 4,
                          flexWrap: 'wrap',
                        }}
                      >
                        <span className="pill pill-plum mono">{cit.clauseId}</span>
                        <span className="mono" style={{ fontSize: 11, color: 'var(--teal-700)', fontWeight: 700 }}>
                          RRF {cit.rrfScore.toFixed(4)} · BM25 #{cit.bm25Rank} · 3-Gram #{cit.trigramRank}
                        </span>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: 12.8, marginBottom: 2 }}>
                        {cit.title}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--ink-400)', marginBottom: 6 }}>
                        Section: {cit.section}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--ink-700)' }}>
                        &ldquo;{cit.excerpt}&rdquo;
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
