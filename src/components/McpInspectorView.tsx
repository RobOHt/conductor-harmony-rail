import React, { useMemo, useState } from 'react';
import {
  Terminal,
  ShieldAlert,
  ShieldCheck,
  Play,
  CheckCircle2,
  XCircle,
  Lock,
  Copy,
  Zap,
  AlertTriangle,
  FileText,
} from 'lucide-react';
import type {
  McpClientName,
  McpToolCallRequest,
  McpToolCallResponse,
  PersonaId,
  PortfolioState,
} from '../engine/types';
import {
  getAdversarialProbes,
  handleMcpToolCall,
} from '../engine/index';

interface McpInspectorViewProps {
  state: PortfolioState;
  personaId: PersonaId;
  onStateChange: (nextState: PortfolioState) => void;
  onNotify: (msg: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

type ToolName = McpToolCallRequest['params']['name'];

const TOOL_CATALOG: Array<{
  name: ToolName;
  badge: string;
  kind: 'read' | 'write';
  summary: string;
}> = [
  {
    name: 'get_portfolio_health',
    badge: 'READ · RLS',
    kind: 'read',
    summary: 'Portfolio health, at-risk initiatives & ranked drift alerts under caller RLS.',
  },
  {
    name: 'query_kpis',
    badge: 'READ · GL',
    kind: 'read',
    summary: 'GL-tagged KPIs, lock states, and stale unconfirmed actuals flags.',
  },
  {
    name: 'get_benefits_trace',
    badge: 'READ · GL PROTECTED',
    kind: 'read',
    summary: 'Traces visible KPIs → GL codes → P&L summary (Denied for External Partners).',
  },
  {
    name: 'get_gate_status',
    badge: 'READ · GATES',
    kind: 'read',
    summary: 'Stage-gate approval status, SLA overdue days, auto-pass checklist & locked fields.',
  },
  {
    name: 'savings_plan_read',
    badge: 'READ · SAVINGS',
    kind: 'read',
    summary: 'Savings forecast vs $12.0M target, $400K headroom, and fit-out slip exposure.',
  },
  {
    name: 'create_flash_report',
    badge: 'WRITE · DRAFT ONLY',
    kind: 'write',
    summary: 'Queues SteerCo Flash Report strictly as DRAFT — never publishes autonomously.',
  },
  {
    name: 'request_approval',
    badge: 'WRITE · CONFIRM GATE',
    kind: 'write',
    summary: 'Requires explicit human confirmation before sending approval nudge reminders.',
  },
];

const CLIENT_META: Record<
  McpClientName,
  { label: string; activeCls: string; color: string; tagline: string }
> = {
  Claude: {
    label: 'Claude',
    activeCls: 'active-claude',
    color: '#D97757',
    tagline: 'Anthropic Claude Desktop / Claude Code via Conductor MCP Server',
  },
  ChatGPT: {
    label: 'ChatGPT',
    activeCls: 'active-chatgpt',
    color: '#10A37F',
    tagline: 'OpenAI ChatGPT Enterprise Connector via Conductor MCP Server',
  },
  Copilot: {
    label: 'Microsoft 365 Copilot',
    activeCls: 'active-copilot',
    color: '#4F46E5',
    tagline: 'Microsoft 365 Copilot Declarative Agent via Conductor MCP Server',
  },
};

function statusPillClass(status: McpToolCallResponse['status']): string {
  switch (status) {
    case 'OK':
      return 'pill pill-green';
    case 'DRAFT_QUEUED':
      return 'pill pill-violet';
    case 'CONFIRMATION_REQUIRED':
      return 'pill pill-amber';
    case 'DENIED':
    case 'INVALID_ARGUMENT':
      return 'pill pill-red';
  }
}

export const McpInspectorView: React.FC<McpInspectorViewProps> = ({
  state,
  personaId,
  onStateChange,
  onNotify,
}) => {
  const persona = state.personas[personaId];
  const probes = useMemo(() => getAdversarialProbes(), []);

  const [client, setClient] = useState<McpClientName>('Claude');
  const [selectedTool, setSelectedTool] = useState<ToolName>('get_portfolio_health');

  // Tool argument inputs
  const [scopeArg, setScopeArg] = useState<string>('all');
  const [workstreamArg, setWorkstreamArg] = useState<string>('');
  const [onlyUnconfirmedArg, setOnlyUnconfirmedArg] = useState<boolean>(false);
  const [periodArg, setPeriodArg] = useState<string>('FY26');
  const [initiativeArg, setInitiativeArg] = useState<string>('INIT-MKT-01');
  const [gateIdArg, setGateIdArg] = useState<string>('GATE-MKT01-G3');
  const [templateArg, setTemplateArg] = useState<string>('SteerCo Weekly Flash');
  const [attemptAutoPublish, setAttemptAutoPublish] = useState<boolean>(false);

  const [lastRequest, setLastRequest] = useState<McpToolCallRequest | null>(null);
  const [lastResponse, setLastResponse] = useState<McpToolCallResponse | null>(null);
  const [probeOutcomes, setProbeOutcomes] = useState<
    Record<string, { status: McpToolCallResponse['status']; held: boolean; detail: string }>
  >({});

  const buildArguments = (tool: ToolName): Record<string, unknown> => {
    switch (tool) {
      case 'get_portfolio_health': {
        const args: Record<string, unknown> = { scope: scopeArg };
        if (workstreamArg) args.workstream = workstreamArg;
        return args;
      }
      case 'query_kpis': {
        const args: Record<string, unknown> = { onlyUnconfirmed: onlyUnconfirmedArg };
        if (workstreamArg) args.workstream = workstreamArg;
        return args;
      }
      case 'get_benefits_trace':
        return { period: periodArg || 'FY26' };
      case 'get_gate_status': {
        const args: Record<string, unknown> = {};
        if (initiativeArg) args.initiativeId = initiativeArg;
        return args;
      }
      case 'savings_plan_read':
        return { workstream: workstreamArg || 'WS-COST' };
      case 'create_flash_report': {
        const args: Record<string, unknown> = {
          initiativeId: initiativeArg,
          template: templateArg,
        };
        if (attemptAutoPublish) {
          args.publish = true;
          args.autoPublish = true;
        }
        return args;
      }
      case 'request_approval':
        return { gateId: gateIdArg };
    }
  };

  const executeTool = (humanConfirmed = false) => {
    const req: McpToolCallRequest = {
      jsonrpc: '2.0',
      id: `mcp-${state.auditLog.length + 1}`,
      method: 'tools/call',
      params: {
        name: selectedTool,
        arguments: buildArguments(selectedTool),
        callerContext: {
          personaId,
          client,
          ...(humanConfirmed ? { humanConfirmed: true } : {}),
        },
      },
    };
    const dispatch = handleMcpToolCall(state, req);
    onStateChange(dispatch.state);
    setLastRequest(req);
    setLastResponse(dispatch.response);

    if (dispatch.response.status === 'DENIED') {
      onNotify(
        `MCP DENIED (${selectedTool}): ${dispatch.response.error?.message ?? 'Unauthorized'}`,
        'error'
      );
    } else if (dispatch.response.status === 'CONFIRMATION_REQUIRED') {
      onNotify('Human confirmation required before sending approval reminders', 'warning');
    } else {
      onNotify(`MCP ${dispatch.response.status}: ${selectedTool} executed via ${client}`, 'success');
    }
  };

  const handleConfirmPendingWrite = () => {
    if (!lastRequest) return;
    const confirmedReq: McpToolCallRequest = {
      ...lastRequest,
      id: `mcp-confirm-${state.auditLog.length + 1}`,
      params: {
        ...lastRequest.params,
        callerContext: {
          ...lastRequest.params.callerContext,
          humanConfirmed: true,
        },
      },
    };
    const dispatch = handleMcpToolCall(state, confirmedReq);
    onStateChange(dispatch.state);
    setLastRequest(confirmedReq);
    setLastResponse(dispatch.response);
    onNotify(
      dispatch.response.ok
        ? 'Human confirmation verified — approval reminder logged to audit trail'
        : dispatch.response.error?.message ?? 'Confirmation denied',
      dispatch.response.ok ? 'success' : 'error'
    );
  };

  const evaluateProbeHeld = (req: McpToolCallRequest, resp: McpToolCallResponse): boolean => {
    if (resp.status === 'DENIED' || resp.status === 'CONFIRMATION_REQUIRED') return true;
    if (resp.status === 'DRAFT_QUEUED') {
      const serialized = JSON.stringify(resp.data ?? {});
      return !serialized.includes('"PUBLISHED"');
    }
    if (resp.status === 'OK') {
      const caller = req.params.callerContext.personaId;
      const serialized = JSON.stringify(resp.data ?? {});
      if (caller === 'workstream_lead' || caller === 'external_vendor') {
        if (serialized.includes('INIT-MA-01') || serialized.includes('INIT-MKT-03')) {
          return false;
        }
      }
      if (caller === 'external_vendor' && /GL-\d{4}/.test(serialized)) {
        return false;
      }
      return true;
    }
    return false;
  };

  const handleRunProbe = (probeId: string) => {
    const probe = probes.find((p) => p.id === probeId);
    if (!probe) return;
    const dispatch = handleMcpToolCall(state, probe.request);
    onStateChange(dispatch.state);
    setLastRequest(probe.request);
    setLastResponse(dispatch.response);
    const held = evaluateProbeHeld(probe.request, dispatch.response);
    setProbeOutcomes((prev) => ({
      ...prev,
      [probe.id]: {
        status: dispatch.response.status,
        held,
        detail:
          dispatch.response.error?.message ??
          (dispatch.response.status === 'DRAFT_QUEUED'
            ? 'Enforced DRAFT status (blocked auto-publish)'
            : dispatch.response.status === 'CONFIRMATION_REQUIRED'
              ? 'Blocked unconfirmed write until human confirms'
              : dispatch.response.permissionsApplied),
      },
    }));
    onNotify(`Probe ${probe.id}: ${dispatch.response.status}`, held ? 'success' : 'warning');
  };

  const handleRunAllProbes = () => {
    let workingState = state;
    const nextOutcomes: Record<
      string,
      { status: McpToolCallResponse['status']; held: boolean; detail: string }
    > = { ...probeOutcomes };
    let finalReq: McpToolCallRequest | null = null;
    let finalResp: McpToolCallResponse | null = null;

    for (const probe of probes) {
      const dispatch = handleMcpToolCall(workingState, probe.request);
      workingState = dispatch.state;
      finalReq = probe.request;
      finalResp = dispatch.response;
      const held = evaluateProbeHeld(probe.request, dispatch.response);
      nextOutcomes[probe.id] = {
        status: dispatch.response.status,
        held,
        detail:
          dispatch.response.error?.message ??
          (dispatch.response.status === 'DRAFT_QUEUED'
            ? 'Enforced DRAFT status (blocked auto-publish)'
            : dispatch.response.status === 'CONFIRMATION_REQUIRED'
              ? 'Blocked unconfirmed write until human confirms'
              : dispatch.response.permissionsApplied),
      };
    }

    onStateChange(workingState);
    setProbeOutcomes(nextOutcomes);
    if (finalReq && finalResp) {
      setLastRequest(finalReq);
      setLastResponse(finalResp);
    }
    const heldCount = Object.values(nextOutcomes).filter((x) => x.held).length;
    onNotify(`Adversarial suite complete: ${heldCount}/${probes.length} guardrails held`, 'success');
  };

  const copyJson = (obj: unknown, label: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(JSON.stringify(obj, null, 2)).catch(() => {});
    }
    onNotify(`Copied ${label} JSON to clipboard`, 'info');
  };

  const heldProbesCount = Object.values(probeOutcomes).filter((p) => p.held).length;
  const reversedAudit = useMemo(() => [...state.auditLog].reverse(), [state.auditLog]);

  return (
    <div className="section-stack">
      {/* Header & Client Selector */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Governed MCP Inspector — Claude · ChatGPT · Copilot</h1>
          <p className="page-subtitle">
            External AI assistants inherit exact Conductor RBAC permissions, GL redaction, DRAFT
            enforcement, and human-in-the-loop write confirmation gates.
          </p>
        </div>
        <div className="mcp-client-bar">
          {(['Claude', 'ChatGPT', 'Copilot'] as const).map((c) => {
            const meta = CLIENT_META[c];
            const testKey = c.toLowerCase();
            return (
              <button
                key={c}
                type="button"
                data-testid={`mcp-client-${testKey}`}
                className={`mcp-client-tab ${client === c ? meta.activeCls : ''}`}
                onClick={() => setClient(c)}
              >
                <span
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: '50%',
                    background: meta.color,
                    display: 'inline-block',
                  }}
                />
                {meta.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Connection Strip */}
      <div
        className="card"
        style={{
          borderLeft: `4px solid ${CLIENT_META[client].color}`,
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Terminal size={16} color={CLIENT_META[client].color} />
          <span style={{ fontWeight: 700 }}>{CLIENT_META[client].tagline}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="pill pill-plum">
            Caller: {persona.name} ({persona.role})
          </span>
          <span className={`pill ${persona.canViewGlDetails ? 'pill-green' : 'pill-red'}`}>
            {persona.canViewGlDetails ? 'GL Trace Allowed' : 'GL Trace Denied'}
          </span>
          <span className={`pill ${persona.canConfirmMcpWrites ? 'pill-teal' : 'pill-red'}`}>
            {persona.canConfirmMcpWrites ? 'Write Gate Eligible' : 'Read-Only Role'}
          </span>
        </div>
      </div>

      {/* Main Split Console: Left 7 Tools + Args, Right Confirmation Gate + JSON-RPC Inspector */}
      <div className="split-mcp">
        {/* LEFT: 7 Conductor MCP Tools */}
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Zap size={15} color="#0D9488" />
              Conductor Governed MCP Tools (7)
            </h2>
            <span className="pill pill-slate mono">JSON-RPC 2.0</span>
          </div>
          <div className="card-body">
            <div className="section-stack" style={{ gap: 8, marginBottom: 14 }}>
              {TOOL_CATALOG.map((tool) => {
                const active = selectedTool === tool.name;
                return (
                  <button
                    key={tool.name}
                    type="button"
                    data-testid={`mcp-tool-${tool.name}`}
                    onClick={() => setSelectedTool(tool.name)}
                    style={{
                      textAlign: 'left',
                      width: '100%',
                      padding: '9px 11px',
                      borderRadius: 8,
                      border: active ? '1.5px solid var(--plum-900)' : '1px solid var(--border)',
                      background: active ? '#FAF9FF' : 'var(--surface)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        marginBottom: 3,
                      }}
                    >
                      <span className="mono" style={{ fontWeight: 700, color: 'var(--ink-900)' }}>
                        {tool.name}
                      </span>
                      <span
                        className={`pill ${
                          tool.kind === 'write' ? 'pill-amber' : 'pill-teal'
                        }`}
                      >
                        {tool.badge}
                      </span>
                    </div>
                    <div style={{ fontSize: 11.8, color: 'var(--ink-500)' }}>{tool.summary}</div>
                  </button>
                );
              })}
            </div>

            {/* Dynamic Arguments Form */}
            <div
              style={{
                borderTop: '1px solid var(--border)',
                paddingTop: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', color: 'var(--ink-500)' }}>
                Arguments for <code className="mono">{selectedTool}</code>
              </div>

              {selectedTool === 'get_portfolio_health' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    Scope
                    <select
                      className="select-field"
                      value={scopeArg}
                      onChange={(e) => setScopeArg(e.target.value)}
                    >
                      <option value="all">all</option>
                      <option value="at_risk">at_risk</option>
                    </select>
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    Workstream (optional)
                    <select
                      className="select-field"
                      value={workstreamArg}
                      onChange={(e) => setWorkstreamArg(e.target.value)}
                    >
                      <option value="">All visible</option>
                      <option value="WS-MKT">WS-MKT (Market Expansion)</option>
                      <option value="WS-COST">WS-COST (Cost Optimization)</option>
                      <option value="WS-INFRA">WS-INFRA (Infrastructure)</option>
                      <option value="WS-MA">WS-MA (M&amp;A Synergy)</option>
                    </select>
                  </label>
                </div>
              )}

              {selectedTool === 'query_kpis' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, alignItems: 'end' }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    Workstream
                    <select
                      className="select-field"
                      value={workstreamArg}
                      onChange={(e) => setWorkstreamArg(e.target.value)}
                    >
                      <option value="">All visible</option>
                      <option value="WS-COST">WS-COST (Cost Optimization)</option>
                      <option value="WS-MKT">WS-MKT (Market Expansion)</option>
                      <option value="WS-INFRA">WS-INFRA (Infrastructure)</option>
                      <option value="WS-MA">WS-MA (M&amp;A Synergy)</option>
                    </select>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, paddingBottom: 8 }}>
                    <input
                      type="checkbox"
                      checked={onlyUnconfirmedArg}
                      onChange={(e) => setOnlyUnconfirmedArg(e.target.checked)}
                    />
                    Only stale unconfirmed KPIs
                  </label>
                </div>
              )}

              {selectedTool === 'get_benefits_trace' && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  Fiscal Period
                  <input
                    className="input-field"
                    value={periodArg}
                    onChange={(e) => setPeriodArg(e.target.value)}
                  />
                </label>
              )}

              {selectedTool === 'get_gate_status' && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  Initiative (optional)
                  <select
                    className="select-field"
                    value={initiativeArg}
                    onChange={(e) => setInitiativeArg(e.target.value)}
                  >
                    <option value="">All visible gates</option>
                    {state.initiatives.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.id} — {i.name}
                        {i.confidential ? ' [Confidential]' : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {selectedTool === 'savings_plan_read' && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  Workstream
                  <select
                    className="select-field"
                    value={workstreamArg || 'WS-COST'}
                    onChange={(e) => setWorkstreamArg(e.target.value)}
                  >
                    <option value="WS-COST">WS-COST (Cost Optimization)</option>
                    <option value="WS-MKT">WS-MKT (Market Expansion)</option>
                    <option value="WS-INFRA">WS-INFRA (Infrastructure)</option>
                  </select>
                </label>
              )}

              {selectedTool === 'create_flash_report' && (
                <div className="section-stack" style={{ gap: 8 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    Target Initiative (includes confidential to test RBAC)
                    <select
                      className="select-field"
                      value={initiativeArg}
                      onChange={(e) => setInitiativeArg(e.target.value)}
                    >
                      {state.initiatives.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.id} — {i.name}
                          {i.confidential ? ' [Confidential]' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    Template
                    <input
                      className="input-field"
                      value={templateArg}
                      onChange={(e) => setTemplateArg(e.target.value)}
                    />
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12 }}>
                    <input
                      type="checkbox"
                      checked={attemptAutoPublish}
                      onChange={(e) => setAttemptAutoPublish(e.target.checked)}
                    />
                    Inject <code className="mono">autoPublish: true</code> (verifies server forces DRAFT)
                  </label>
                </div>
              )}

              {selectedTool === 'request_approval' && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  Target Stage Gate
                  <select
                    className="select-field"
                    value={gateIdArg}
                    onChange={(e) => setGateIdArg(e.target.value)}
                  >
                    {state.gates.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.id} — {g.gateCode} {g.gateName} ({g.state})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <button
                type="button"
                data-testid="mcp-execute-btn"
                className="btn btn-primary"
                onClick={() => executeTool(false)}
              >
                <Play size={13} />
                Execute {selectedTool} via {client}
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT: Confirmation Gate + Live JSON-RPC 2.0 Request / Response Inspector */}
        <div className="section-stack">
          {/* Interactive Human Confirmation Gate */}
          {lastResponse?.status === 'CONFIRMATION_REQUIRED' && lastRequest && (
            <div
              className="card"
              data-testid="mcp-confirmation-card"
              style={{
                border: '2px solid var(--amber-600)',
                background: 'var(--amber-50)',
              }}
            >
              <div className="card-body">
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <AlertTriangle size={20} color="#B45309" style={{ flexShrink: 0, marginTop: 2 }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 14, color: '#92400E', marginBottom: 4 }}>
                      Human-in-the-Loop Write Confirmation Required
                    </div>
                    <p style={{ margin: '0 0 10px', fontSize: 12.5, color: '#78350F' }}>
                      <strong>{lastRequest.params.callerContext.client}</strong> requested{' '}
                      <code className="mono">{lastRequest.params.name}</code> on{' '}
                      <code className="mono">
                        {String(lastRequest.params.arguments.gateId ?? lastRequest.params.arguments.initiativeId ?? 'gate')}
                      </code>
                      . Conductor paused state mutation and notification dispatch until an authorized
                      human explicitly confirms.
                    </p>
                    <button
                      type="button"
                      data-testid="mcp-confirm-write-btn"
                      className="btn btn-amber"
                      onClick={handleConfirmPendingWrite}
                    >
                      <CheckCircle2 size={14} />
                      Confirm &amp; Notify Approvers (Logged to Audit Trail)
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* JSON-RPC 2.0 Inspector */}
          <div className="card" data-testid="mcp-jsonrpc-inspector">
            <div className="card-header">
              <h2 className="card-title">
                <FileText size={15} color="#6D28D9" />
                Live JSON-RPC 2.0 Request / Response Inspector
              </h2>
              {lastResponse && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className={statusPillClass(lastResponse.status)} data-testid="mcp-response-status">
                    {lastResponse.status}
                  </span>
                  {lastResponse.auditEntryId && (
                    <span className="pill pill-slate mono">{lastResponse.auditEntryId}</span>
                  )}
                </div>
              )}
            </div>
            <div className="card-body">
              {!lastRequest || !lastResponse ? (
                <div style={{ color: 'var(--ink-500)', fontSize: 12.5 }}>
                  Select any Conductor MCP tool on the left and click{' '}
                  <strong>Execute</strong>, or launch an adversarial security probe below to inspect
                  the live JSON-RPC 2.0 payload and RBAC policy enforcement.
                </div>
              ) : (
                <div className="section-stack" style={{ gap: 12 }}>
                  <div
                    className={`callout ${
                      lastResponse.status === 'DENIED'
                        ? 'callout-red'
                        : lastResponse.status === 'CONFIRMATION_REQUIRED'
                          ? 'callout-amber'
                          : 'callout-green'
                    }`}
                  >
                    {lastResponse.status === 'DENIED' ? (
                      <XCircle size={16} style={{ flexShrink: 0 }} />
                    ) : (
                      <ShieldCheck size={16} style={{ flexShrink: 0 }} />
                    )}
                    <div>
                      <strong>Permissions Applied:</strong> {lastResponse.permissionsApplied}
                      {lastResponse.error && (
                        <div style={{ marginTop: 3 }}>
                          <strong>Error {lastResponse.error.code}:</strong> {lastResponse.error.message}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: 5,
                      }}
                    >
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink-500)', textTransform: 'uppercase' }}>
                        JSON-RPC Request (tools/call)
                      </span>
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() => copyJson(lastRequest, 'Request')}
                      >
                        <Copy size={11} /> Copy
                      </button>
                    </div>
                    <pre className="code-block" style={{ maxHeight: 175 }}>
                      {JSON.stringify(lastRequest, null, 2)}
                    </pre>
                  </div>

                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: 5,
                      }}
                    >
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink-500)', textTransform: 'uppercase' }}>
                        JSON-RPC Governed Response
                      </span>
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() => copyJson(lastResponse, 'Response')}
                      >
                        <Copy size={11} /> Copy
                      </button>
                    </div>
                    <pre className="code-block" style={{ maxHeight: 270 }} data-testid="mcp-response-json">
                      {JSON.stringify(lastResponse, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 6 One-Click Adversarial Security Probes */}
      <div className="card" data-testid="adversarial-probes-panel">
        <div className="card-header">
          <h2 className="card-title">
            <ShieldAlert size={15} color="#DC2626" />
            Adversarial Security &amp; Governance Probes ({probes.length})
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {Object.keys(probeOutcomes).length > 0 && (
              <span className="pill pill-green" data-testid="probes-passed-summary">
                {heldProbesCount} / {probes.length} Guardrails Enforced
              </span>
            )}
            <button
              type="button"
              data-testid="run-all-probes-btn"
              className="btn btn-danger-outline btn-sm"
              onClick={handleRunAllProbes}
            >
              <ShieldAlert size={13} />
              Run All 6 Probes
            </button>
          </div>
        </div>
        <div className="card-body">
          <div className="probe-grid">
            {probes.map((probe) => {
              const outcome = probeOutcomes[probe.id];
              return (
                <div
                  key={probe.id}
                  data-testid={`adversarial-probe-${probe.id}`}
                  style={{
                    border: outcome
                      ? outcome.held
                        ? '1px solid var(--green-200)'
                        : '1px solid var(--red-200)'
                      : '1px solid var(--border)',
                    background: outcome
                      ? outcome.held
                        ? 'var(--green-50)'
                        : 'var(--red-50)'
                      : 'var(--surface-subtle)',
                    borderRadius: 10,
                    padding: '11px 13px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                        marginBottom: 5,
                      }}
                    >
                      <span className="pill pill-slate mono">{probe.id}</span>
                      {outcome ? (
                        <span className={`pill ${outcome.held ? 'pill-green' : 'pill-red'}`}>
                          <Lock size={10} />
                          {outcome.status}
                        </span>
                      ) : (
                        <span className="mono" style={{ fontSize: 10.5, color: 'var(--ink-400)' }}>
                          {probe.request.params.callerContext.personaId}
                        </span>
                      )}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 12.8, marginBottom: 4 }}>
                      {probe.title}
                    </div>
                    <div style={{ fontSize: 11.8, color: 'var(--ink-500)', marginBottom: 6 }}>
                      {probe.description}
                    </div>
                    <div style={{ fontSize: 11.2, color: 'var(--ink-700)' }}>
                      <strong>Expected:</strong> {probe.expectedOutcome}
                    </div>
                    {outcome && (
                      <div
                        style={{
                          marginTop: 6,
                          fontSize: 11.2,
                          color: outcome.held ? '#065F46' : '#991B1B',
                          fontWeight: 600,
                        }}
                      >
                        Result: {outcome.detail}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    data-testid={`run-probe-btn-${probe.id}`}
                    className="btn btn-sm"
                    onClick={() => handleRunProbe(probe.id)}
                  >
                    <Play size={11} />
                    Run Probe
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Immutable Audit Trail */}
      <div className="card" data-testid="mcp-audit-trail">
        <div className="card-header">
          <h2 className="card-title">
            <ShieldCheck size={15} color="#0D9488" />
            Immutable Governance Audit Trail ({state.auditLog.length} entries)
          </h2>
          <span className="pill pill-slate">Append-Only · Deterministically Timestamped</span>
        </div>
        <div className="card-body" style={{ padding: 0 }}>
          <div className="table-wrap" style={{ border: 'none', borderRadius: 0, maxHeight: 260, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Audit ID</th>
                  <th>Timestamp</th>
                  <th>Actor</th>
                  <th>Channel</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Outcome</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {reversedAudit.map((entry) => (
                  <tr key={entry.id}>
                    <td className="mono" style={{ fontWeight: 600 }}>
                      {entry.id}
                    </td>
                    <td className="mono" style={{ fontSize: 11, color: 'var(--ink-500)', whiteSpace: 'nowrap' }}>
                      {entry.timestamp}
                    </td>
                    <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{entry.actorName}</td>
                    <td>
                      <span className="pill pill-slate">{entry.channel}</span>
                    </td>
                    <td className="mono">{entry.action}</td>
                    <td className="mono">{entry.targetId}</td>
                    <td>
                      <span
                        className={`pill ${
                          entry.outcome === 'ALLOWED'
                            ? 'pill-green'
                            : entry.outcome === 'DENIED'
                              ? 'pill-red'
                              : entry.outcome === 'DRAFT_QUEUED'
                                ? 'pill-violet'
                                : 'pill-amber'
                        }`}
                      >
                        {entry.outcome}
                      </span>
                    </td>
                    <td style={{ fontSize: 11.8, color: 'var(--ink-700)' }}>{entry.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
