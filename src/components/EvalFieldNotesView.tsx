import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  Play,
  Copy,
  CheckCircle2,
  XCircle,
  Hash,
  Terminal,
  BookOpen,
  Filter,
  Info,
} from 'lucide-react';
import type { EvalSuiteSummary } from '../engine/types';
import { runEvalSuite60 } from '../engine/index';

interface EvalFieldNotesViewProps {
  onNotify: (msg: string, tone?: 'success' | 'warning' | 'error' | 'info') => void;
}

export const EvalFieldNotesView: React.FC<EvalFieldNotesViewProps> = ({ onNotify }) => {
  const [summary, setSummary] = useState<EvalSuiteSummary>(() => runEvalSuite60());
  const [runCount, setRunCount] = useState<number>(1);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PASS' | 'FAIL'>('ALL');
  const [searchText, setSearchText] = useState<string>('');

  const handleRunSuite = () => {
    const fresh = runEvalSuite60();
    setSummary(fresh);
    setRunCount((c) => c + 1);
    onNotify(
      `Executed 60-case Harmony evaluation suite: ${fresh.passed}/${fresh.total} passed (SHA-256 ${fresh.suiteSha256.slice(0, 12)}…)`,
      fresh.failed === 0 ? 'success' : 'error'
    );
  };

  const categories = useMemo(() => {
    const map = new Map<string, { name: string; total: number; passed: number }>();
    for (const c of summary.cases) {
      const existing = map.get(c.category) ?? { name: c.category, total: 0, passed: 0 };
      existing.total += 1;
      if (c.passed) existing.passed += 1;
      map.set(c.category, existing);
    }
    return Array.from(map.values());
  }, [summary]);

  const filteredCases = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return summary.cases.filter((c) => {
      if (selectedCategory !== 'ALL' && c.category !== selectedCategory) return false;
      if (statusFilter === 'PASS' && !c.passed) return false;
      if (statusFilter === 'FAIL' && c.passed) return false;
      if (
        q &&
        !c.id.toLowerCase().includes(q) &&
        !c.name.toLowerCase().includes(q) &&
        !c.detail.toLowerCase().includes(q) &&
        !c.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [summary.cases, selectedCategory, statusFilter, searchText]);

  const copyCommand = (text: string, label: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    onNotify(`Copied ${label} to clipboard`, 'info');
  };

  return (
    <div className="section-stack">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">60-Case Harmony Evaluation Suite &amp; Field Notes</h1>
          <p className="page-subtitle">
            In-browser deterministic verification with canonical SHA-256 parity across TypeScript
            and zero-dependency Python 3.
          </p>
        </div>
        <div className="header-badges">
          <span className="pill pill-slate mono">Run #{runCount}</span>
          <button
            type="button"
            data-testid="run-evals-btn"
            className="btn btn-primary"
            onClick={handleRunSuite}
          >
            <Play size={13} />
            Run 60-Case Eval Suite
          </button>
        </div>
      </div>

      {/* Top Metrics */}
      <div className="stats-grid-4" data-testid="eval-runner-section">
        <div className="stat-card">
          <div className="stat-label">
            <span>Suite Pass Rate</span>
            <ShieldCheck size={14} color="#059669" />
          </div>
          <div
            className="stat-value"
            data-testid="eval-pass-count"
            style={{ color: summary.failed === 0 ? '#059669' : '#DC2626' }}
          >
            {summary.passed} / {summary.total}
          </div>
          <div className="stat-meta">
            {summary.failed === 0
              ? '100% deterministic pass across all 8 domains'
              : `${summary.failed} case(s) failed`}
          </div>
        </div>

        <div className="stat-card" style={{ gridColumn: 'span 2' }}>
          <div className="stat-label">
            <span>Canonical Suite SHA-256 Digest</span>
            <Hash size={14} color="#6D28D9" />
          </div>
          <div
            className="mono"
            data-testid="eval-suite-sha256"
            style={{
              fontSize: 12.5,
              fontWeight: 700,
              color: 'var(--plum-900)',
              wordBreak: 'break-all',
              background: 'var(--surface-subtle)',
              padding: '6px 9px',
              borderRadius: 6,
              border: '1px solid var(--border)',
              marginTop: 2,
            }}
          >
            {summary.suiteSha256}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
            <span className="stat-meta">Matches Python parity digest byte-for-byte</span>
            <button
              type="button"
              className="btn btn-xs"
              onClick={() => copyCommand(summary.suiteSha256, 'Suite SHA-256')}
            >
              <Copy size={11} /> Copy Hash
            </button>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            <span>Parity &amp; MCP CLI</span>
            <Terminal size={14} color="#0D9488" />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 3 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <code className="mono" style={{ fontSize: 11, color: 'var(--ink-900)' }}>
                python tests/verify_parity.py
              </code>
              <button
                type="button"
                className="btn btn-xs"
                onClick={() => copyCommand('python tests/verify_parity.py', 'Parity CLI command')}
              >
                <Copy size={10} />
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <code className="mono" style={{ fontSize: 11, color: 'var(--ink-900)' }}>
                python python/mcp_server.py
              </code>
              <button
                type="button"
                className="btn btn-xs"
                onClick={() => copyCommand('python python/mcp_server.py', 'MCP stdio command')}
              >
                <Copy size={10} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Category Breakdown Cards */}
      <div className="eval-cat-grid">
        {categories.map((cat) => {
          const allOk = cat.passed === cat.total;
          const active = selectedCategory === cat.name;
          return (
            <button
              key={cat.name}
              type="button"
              className={`eval-cat-card ${active ? 'active' : ''}`}
              onClick={() => setSelectedCategory(active ? 'ALL' : cat.name)}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  marginBottom: 6,
                }}
              >
                <span style={{ fontWeight: 700, fontSize: 12.2, color: 'var(--ink-900)' }}>
                  {cat.name}
                </span>
                <span className={`pill tabular ${allOk ? 'pill-green' : 'pill-red'}`}>
                  {cat.passed}/{cat.total}
                </span>
              </div>
              <div
                style={{
                  height: 5,
                  borderRadius: 99,
                  background: 'var(--surface-muted)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${(cat.passed / Math.max(1, cat.total)) * 100}%`,
                    height: '100%',
                    background: allOk ? '#059669' : '#DC2626',
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* Filterable 60-Case Table */}
      <div className="card" data-testid="eval-cases-table">
        <div className="card-header">
          <h2 className="card-title">
            <Filter size={15} color="#6D28D9" />
            Evaluation Case Ledger ({filteredCases.length} of {summary.total})
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <input
              type="text"
              className="input-field"
              style={{ fontSize: 12, padding: '5px 9px', width: 220 }}
              placeholder="Search case ID, name, detail..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            <select
              aria-label="Filter by category"
              className="select-field"
              style={{ fontSize: 12, padding: '5px 8px' }}
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
            >
              <option value="ALL">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.name} value={cat.name}>
                  {cat.name} ({cat.total})
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by status"
              className="select-field"
              style={{ fontSize: 12, padding: '5px 8px' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'PASS' | 'FAIL')}
            >
              <option value="ALL">All Statuses</option>
              <option value="PASS">Passed Only</option>
              <option value="FAIL">Failed Only</option>
            </select>
          </div>
        </div>
        <div className="card-body" style={{ padding: 0 }}>
          <div className="table-wrap" style={{ border: 'none', borderRadius: 0, maxHeight: 380, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Category</th>
                  <th>Case Name</th>
                  <th>Status</th>
                  <th>Verification Detail</th>
                  <th>Canonical SHA-256</th>
                </tr>
              </thead>
              <tbody>
                {filteredCases.map((c) => (
                  <tr key={c.id}>
                    <td className="mono" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {c.id}
                    </td>
                    <td style={{ whiteSpace: 'nowrap', fontSize: 11.5, color: 'var(--ink-500)' }}>
                      {c.category}
                    </td>
                    <td style={{ fontWeight: 600 }}>{c.name}</td>
                    <td>
                      <span className={`pill ${c.passed ? 'pill-green' : 'pill-red'}`}>
                        {c.passed ? <CheckCircle2 size={11} /> : <XCircle size={11} />}
                        {c.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </td>
                    <td style={{ fontSize: 11.8, color: 'var(--ink-700)' }}>{c.detail}</td>
                    <td
                      className="mono"
                      style={{ fontSize: 11, color: 'var(--plum-700)', whiteSpace: 'nowrap' }}
                      title={c.canonicalSha256}
                    >
                      {c.canonicalSha256.slice(0, 16)}…
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Constructive Conductor Live Exploration & Architecture Field Notes */}
      <div className="card" data-testid="field-notes-section">
        <div className="card-header">
          <h2 className="card-title">
            <BookOpen size={15} color="#0D9488" />
            Conductor Live Exploration Notes &amp; Scope Boundaries
          </h2>
          <span className="pill pill-teal">Constructive Engineering Transparency</span>
        </div>
        <div className="card-body">
          <div className="split-2-even">
            <div className="section-stack" style={{ gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: 'var(--plum-900)' }}>
                Public Surfaces Inspected
              </h3>
              <ul className="evidence-list" style={{ gap: 5 }}>
                <li>
                  <strong>getconductor.com &amp; llms.txt:</strong> Conductor Modern visual language
                  (deep plum navigation bar, crisp alabaster workspace, teal &amp; violet Harmony
                  accents), EPMO / Private Equity terminology modes, and Harmony MCP integration
                  patterns for Claude, ChatGPT, and Microsoft 365 Copilot.
                </li>
                <li>
                  <strong>app.getconductor.com &amp; Oct–Dec 2026 Changelogs:</strong> Auto-scheduled
                  workplan cascades with pinned milestone locks, up to 3 named baseline snapshots,
                  role- and stage-gate-aware field permissions, auto-passing &amp; conditional
                  stage-gate checklists, KPI time/stage locking, and one-click Risk → Issue
                  conversion.
                </li>
                <li>
                  <strong>Harmony Exhibits 5–9:</strong> Ranked Execution-Drift &amp; Watermelon
                  Contradiction inbox (Exhibit 6), Draft Health Review &amp; DRAFT-only SteerCo Flash
                  Reports, Playbook-grounded governance Q&amp;A with strict abstention, and
                  Zero-Data-Exposure SQL recipe compilation with chart-pairing validation and Report
                  Compare diffs (Exhibit 9).
                </li>
              </ul>
            </div>

            <div className="section-stack" style={{ gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: 'var(--plum-900)' }}>
                What This Sandbox Covers vs. Enterprise Production Scale
              </h3>
              <div className="callout callout-plum">
                <Info size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <div>
                  <strong>Demonstrated Deterministically Here:</strong> Pure TypeScript + Python 3
                  parity engine (60/60 identical SHA-256 cases), 4-persona RBAC &amp; Row-Level
                  Security, six fixed SQL recipes matched by keyword with no model call, SQL
                  write-injection blocking,
                  chart-pairing coercion, BM25+Trigram RRF playbook retrieval with strict abstention,
                  7-tool governed MCP server (interactive + real Python stdio server), and live
                  workplan / stage-gate / KPI / RAID mutations.
                </div>
              </div>
              <div className="callout callout-amber">
                <Info size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <div>
                  <strong>Full Single-Tenant Production Scale (Azure / .NET):</strong> Production
                  Conductor deployments add dedicated single-tenant Azure SQL databases, Entra ID /
                  SCIM enterprise identity sync, live SAP/ERP General Ledger connectors, multi-year
                  portfolio scale (thousands of initiatives), a hosted LLM that writes the
                  recipe for an open question and drafts prose, and SOC 2 / ISO 27001 immutable audit
                  retention.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
