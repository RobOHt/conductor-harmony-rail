# Conductor Harmony Rail

An unofficial, interactive sandbox of the recipe, permission and MCP flow that Sensei Labs describes for Harmony, the AI layer in Conductor. It runs on sample data with deterministic rules and calls no language model.

**Live Demo:** https://roboht.github.io/conductor-harmony-rail/

![Conductor Harmony Rail — Your Inbox & Execution-Drift Workbench](docs/uat/01-inbox-drift.png)

## Why I Built This

Exploring `getconductor.com` and `app.getconductor.com` shows a clear technical evaluation gap: Conductor's production app requires an enterprise Keycloak OIDC tenant (`auth.getconductor.com/realms/SenseiLabs`), while the public site only renders static illustrations for Harmony AI and the built-in MCP server. **Harmony Rail** makes the core architecture described in *See Execution Drift Before Leadership Does* (Sep 2026) and the Oct–Dec 2026 Conductor Modern changelogs interactive and testable end to end.

## What It Does

1. **Your Inbox & Execution-Drift Engine (Harmony Recommend + Draft):**
   - Runs deterministic contradiction and drift detection over a Transformation FY26 digital twin (`10` initiatives, `41` GL-tagged KPIs across `12` GL codes totaling `$61.0M` plan / `$42.0M` realized / `$38.4M` risk-adjusted, `4` workstreams, and custom `Contract` / `Plant` / `Benefit` objects).
   - Catches Green-washing RAG contradictions (`Market Expansion` rated Green while `-23%` vs Q1 target and G3 held 12 days overdue), monthly benefit rollup shortfalls (`Revenue Growth Platform` `$2.064M` vs `$2.40M` committed, `-14.0%`), cross-workstream dependency slips (`-$620K` savings risk against `$400K` headroom), Stage 2 aging patterns (`>60` days), and stale unconfirmed Cost Optimization KPIs since March.
   - Drafts editable Project Health Reviews with deterministic RAG recommendations and queues 1-page SteerCo Flash Reports strictly as `DRAFT` until an authorized Director publishes them.
2. **Recipe & RBAC Lab (follows Exhibit 9, plus Harmony Explain):**
   - Matches a question by keyword to one of six fixed, read-only SQL recipes and refuses questions none of them covers. In Conductor a model writes the recipe, and here no model is called. The SQL is shown for reading while the same filters run in code over the sample data. A write-request guard and a Chart-Pairing Validator (no pie charts on negative CAPEX variance) sit on top.
   - Executes every recipe under the active persona's row-level security (`Program Director`, `Workstream Lead`, `Finance Lead`, `External Partner`) with a **Who Has Access** provenance inspector.
   - Includes playbook-grounded Governance Q&A powered by **BM25 + 3-gram Reciprocal Rank Fusion (RRF)** with clause citations. It abstains when the best clause covers less than half of the question, and never answers about one gate with another gate's clause.
3. **Live Governed MCP Console + Runnable Python Stdio MCP Server (`Claude` / `ChatGPT` / `Copilot`):**
   - Implements all 7 Conductor MCP tools (`get_portfolio_health`, `query_kpis`, `get_benefits_trace`, `get_gate_status`, `savings_plan_read`, `create_flash_report`, `request_approval`) with live JSON-RPC 2.0 inspection, human-confirmation write gates, `DRAFT`-only flash reports, an immutable audit trail, and 6 one-click adversarial security probes.
4. **Workplan Timeline, Stage Gates, KPI Locks & RAID:**
   - Interactive Gantt timeline with up to 3 named baselines (`BL-1`, `BL-2`, `BL-3`), automatic successor rescheduling (`-7d` / `+7d` / `+14d`), and pinned milestones that never shift automatically.
   - Parallel and conditional (`>= $2M` CFO) stage-gate approvals, auto-passing IRR/payback checklist rules, field locking while gates are pending (`stageEndDate`, `committedAnnualBenefitUsd`, `approvalTrackType`), KPI time/stage locks, and one-click `Risk -> Issue` conversion.

## Scope & Honest Boundary

This sandbox implements the deterministic governance, RBAC/RLS, recipe matching, RRF playbook retrieval, and governed MCP layers in browser TypeScript and zero-dependency Python. It calls no language model, runs no database, and deliberately does not simulate single-tenant Azure database isolation, production .NET 8 services, Keycloak OIDC federation, or live SAP/Power BI/Microsoft Teams sync at Fortune 500 scale.

## Architecture & Cross-Language Verification

- **Frontend:** Vite 6 + React 19 + TypeScript (`src/components/`, `src/engine/`)
- **Python Backend & Real Stdio MCP Server:** Zero external dependencies (`python/harmony_engine.py`, `python/mcp_server.py`, `python/server.py`)
- **60-Case TypeScript ↔ Python SHA-256 Parity Suite:** Proves identical canonical outputs across browser TypeScript and Python (`suiteSha256: 4987315ca04c82c4a7f57f95d4268fce466d7395fd14d5855c56542f4c91fb37`).

### Run Locally & Verify

```bash
# Install & run the web workbench
npm ci
npm run dev

# Production build
npm run build

# Run 60-case TypeScript evaluation suite
npm test

# Verify 60/60 TypeScript <-> Python SHA-256 parity
python tests/verify_parity.py

# Test the real stdio JSON-RPC 2.0 MCP server (Content-Length + NDJSON)
python tests/test_stdio_mcp.py

# Launch the stdio MCP server or local WSGI API directly
python python/mcp_server.py
python python/server.py
```

## Live UAT Screenshots

| View | Screenshot |
|---|---|
| Your Inbox & Draft Health Review | ![Inbox Drift](docs/uat/01-inbox-drift.png) |
| Zero-Data-Exposure Recipe, RBAC & Playbook RRF | ![Recipe RBAC](docs/uat/02-recipe-rbac.png) |
| Governed MCP Inspector & Security Probes | ![MCP Inspector](docs/uat/03-mcp-inspector.png) |
| Timeline Auto-Reschedule, Baselines & Stage Gates | ![Timeline Gates](docs/uat/04-timeline-gates.png) |
| 60-Case Eval Harness & Field Notes | ![Eval Suite](docs/uat/05-eval-suite.png) |
