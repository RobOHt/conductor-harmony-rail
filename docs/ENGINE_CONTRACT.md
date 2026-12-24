# Harmony Rail — Shared Engine Contract (TypeScript ↔ Python SHA-256 Parity)

Both `src/engine/index.ts` (TypeScript) and `python/harmony_engine.py` (zero-dependency Python 3) MUST implement the exact same deterministic algorithms over `data/portfolio_fixture.json`, producing byte-for-byte identical canonical JSON (`sort_keys=True`, compact separators `,` and `:`, numbers rounded to at most 4 decimal places where floats occur).

## Canonical JSON & Hashing Rule
- Objects serialize with lexicographically sorted keys recursively.
- Arrays preserve deterministic order (explicit tie-breaking by `id` ascending whenever scores tie!).
- No `undefined` properties in TypeScript objects (omit optional keys if unset so TS and Python match identically).
- All timestamps for deterministic mutations/audit entries use a fixed deterministic clock helper (`state.asOfDate + "T14:00:00Z"` or explicit `timestamp` arg) so eval runs are 100% deterministic across TS and Python.

## 1. RBAC & Access Resolution (`getVisibleInitiatives`, `getVisibleKpis`, `getWhoHasAccess`, `canEditField`)
- `director`: sees all 10 initiatives and all 41 KPIs; `canEditAdminFields=true`; can approve `["PMO", "Executive"]`; can publish Flash Reports and confirm MCP writes.
- `workstream_lead`: sees initiatives where `workstreamId` is in `allowedWorkstreams` (`["WS-COST", "WS-INFRA"]`) OR `id` in `explicitInitiativeIds`, AND `!initiative.confidential`. KPIs filtered to visible initiatives and `!kpi.confidential`. Cannot edit admin fields (`approval_track_type`).
- `finance_lead`: sees all 10 initiatives (including confidential) and all 41 KPIs; can approve `["Finance"]`; cannot edit admin fields (`approval_track_type`); can confirm MCP writes only for `Finance` approvals.
- `external_vendor`: sees ONLY `explicitInitiativeIds` (`["INIT-COST-03", "INIT-INFRA-01"]`) where `!initiative.confidential`. KPIs: ONLY `canViewGlDetails=false` → sees zero confidential KPIs and `glCode` redacted to `"REDACTED"` on any returned KPI row (actually `external_vendor` has `canViewGlDetails=false`, so `get_benefits_trace` returns `DENIED` with code `-32003`!). Cannot invoke write tools (`create_flash_report`, `request_approval` → `DENIED`).
- **Field Locking (`canEditField(state, personaId, initiativeId, fieldName)`)**:
  - If `fieldName === "approval_track_type"` and `!persona.canEditAdminFields`: `{ editable: false, reason: "You can view but not edit this field (Admin role required)" }`.
  - If the initiative has any StageGate with `state === "Pending"` and `gate.lockedFieldsWhilePending.includes(fieldName)`: `{ editable: false, reason: "Locked while " + gate.gateCode + " (" + gate.gateName + ") is pending approval" }`.
  - If `persona.role === "ExternalPartner"` and `fieldName !== "task_progress"`: `{ editable: false, reason: "External partner role is read-only on governance fields" }`.
  - Otherwise `{ editable: true, reason: "Editable by " + persona.title }`.

## 2. Deterministic Execution-Drift & Contradiction Engine (`computeDriftAlerts(state, personaId)`)
Scans ONLY initiatives visible to `personaId`, emitting ranked `DriftAlert[]` sorted by `severityScore` descending, then `id` ascending:
1. **Watermelon / Green-Washing Contradiction (`Contradiction`, badge `Drift Alert`)**:
   - Fires if `reportedRag === "Green"` AND (`q1VariancePct <= -15` OR `overdueReviewsCount >= 2` OR has a `Pending` gate with `daysPending > slaDays`) AND commentary contains a caution term (`stalled`, `slipped`, `delay`, `blocker`, `at risk`, `unlogged`, `contradicts`, `below`).
   - `severityScore = min(99, 75 + abs(round(q1VariancePct * 0.5)) + overdueReviewsCount * 4)`.
2. **Benefit Rollup Drift (`BenefitRollup`, badge `AI Insight`)**:
   - Fires if `monthlyBenefits` is present and `sum(forecastUsd) < committedAnnualBenefitUsd * 0.95`.
   - Computes exact shortfall `% = round(((committed - sumForecast) / committed) * 100, 1)`.
   - `severityScore = 88` if shortfall >= 12% else `76`.
3. **Cross-Workstream Dependency & Savings Headroom Slip (`DependencySlip`, badge `Drift Alert`)**:
   - Fires for any task whose `startDay` exceeds its `BL-1` baseline `startDay` by `>= 7` days (or exceeds `slipThresholdDay`).
   - Computes exact slip days `task.startDay - bl1.startDay` and financial impact (`task.slipSensitivityUsd || 0`).
   - `severityScore = min(96, 70 + slipDays + (slipSensitivityUsd < 0 ? 10 : 0))`.
4. **Stage-Gate Held Overdue (`GateHeld`, badge `Drift Alert`)**:
   - Fires for any gate with `state === "Pending"` and `daysPending > slaDays`.
   - `severityScore = min(95, 72 + (daysPending - slaDays) * 2)`.
5. **Stage 2 Aging Pattern (`StageAging`, badge `AI Insight`)**:
   - Fires individually or as a portfolio pattern when `visibleInitiatives.filter(i => i.stage === "Stage 2" && i.daysInCurrentStage > 60).length >= 2` (emits 1 grouped portfolio insight `DRIFT-STAGE2-AGING` listing the stalled initiatives, `severityScore = 82`).
6. **Stale Unconfirmed KPI Actuals (`StaleActuals`, badge `AI Insight`)**:
   - Fires per workstream when visible KPIs have `ownerConfirmed === false` and `lastConfirmedMonth <= "2026-03"` (`severityScore = 79`).

## 3. Draft Health Review (`draftHealthReview(state, personaId, initiativeId)`)
Deterministically computes `recommendedRag`:
- `Red` if `q1VariancePct <= -20` OR `maxTaskSlipDays >= 14` OR `gateOverdueDays >= 10` OR `maxRiskScore >= 20`.
- `Amber` if `q1VariancePct <= -5` OR `maxTaskSlipDays >= 7` OR `gateOverdueDays >= 3` OR `maxRiskScore >= 12` OR `overdueReviewsCount >= 1` OR monthly benefit shortfall >= 5%.
- `Green` otherwise.
- `contradictionDetected = (reportedRag === "Green" && recommendedRag !== "Green")`.

## 4. Timeline Auto-Reschedule & Baselines (`shiftTaskStart(state, taskId, deltaDays)`)
- Immutable state transform returning updated `PortfolioState` + `affectedTasks[]`.
- Shifts target task `startDay += deltaDays` (unless `pinned`, in which case returns unchanged with `blockedByPin: true`).
- Propagates transitively to any successor task where `succ.predecessorId === cur.id` and `succ.autoSchedule === true` and `!succ.pinned`: sets `succ.startDay = cur.startDay + cur.durationDays + succ.lagDays`. Pinned tasks NEVER move.

## 5. Stage Gates & Risk-to-Issue Conversion
- `evaluateGateChecklist(initiative, gate)`: evaluates each `GateChecklistItem` (`applicable` via `conditionalRule`, `status`: `'AutoPassed' | 'AutoFailed' | 'Passed' | 'Pending'`).
- `decideGate(state, personaId, gateId, decision: 'Approved' | 'SentBack', note)`: checks persona authorization (`persona.canApproveGates` matches a pending approver step OR `persona.role === 'Admin'`), updates step(s), unlocks fields if all required applicable steps are approved, logs immutable audit entry.
- `convertRiskToIssue(state, personaId, riskId)`: turns a `Risk` into a new `Issue` (`ISS-FROM-<riskId>`), copies details, sets original risk `status = 'Retired'` and `linkedIssueId`, logs audit entry.

## 6. KPI Lock Enforcement (`attemptKpiUpdate(state, personaId, kpiId, newRealizedUsd)`)
- Rejects updates if `kpi.lockState === 'TimeLocked'` (`"Past period — time-locked (read-only)"`) or `'StageLocked'` (`"KPI target locked at stage gate"`) or if persona lacks edit rights.

## 7. Fixed Recipes & Chart-Pairing Guard (`compileAndRunRecipe(state, personaId, queryText, requestedChartType?)`)
- Matches a plain-language question by keyword to one of 6 fixed `RecipeSpec` intents. No model is called, so `customerRowsSentToModel` and `piiFieldsSentToModel` are constants of `0`. `sqlRecipe` is display text, and the rows come from the equivalent filters in code.
- **Unmatched questions** return `ok: false` with an explanation and never fall back to another recipe.
- **SQL Injection / Write Guard**: Any query containing DML/DDL keywords (`DROP`, `DELETE`, `UPDATE`, `INSERT`, `ALTER`, `TRUNCATE`, `;--`) is rejected with a safe read-only guardrail error (never executes mutation SQL!).
- **Chart-Pairing Guard**:
  - `pie` chart is REJECTED if dataset contains negative numbers (like CAPEX variance) or >6 categories or time-series/trace rows → coerced to `bar` or `table` with `chartGuardRejected: true` and explicit explanation.
  - `line` chart is REJECTED for categorical cross-workstream snapshots → coerced to `bar`.
- Executes strictly over `getVisibleInitiatives` / `getVisibleKpis` for `personaId` and returns `totalRowsInTenant`, `authorizedRowCount`, `redactedRowCount`, `rows`, and `accessExplanations` ("Who Has Access").

## 8. Playbook-Grounded Governance Q&A with BM25 + Trigram RRF & Strict Abstention (`askPlaybook(state, question)`)
- Indexes `state.playbook` using:
  1. Pure deterministic **BM25** (`k1=1.2, b=0.75`) over lowercased alphanumeric tokens.
  2. Character **3-gram cosine similarity** (semantic/lexical neighbor signal).
  3. **Reciprocal Rank Fusion (RRF)** with `k = 60`: `rrfScore = 1/(60 + bm25Rank) + 1/(60 + trigramRank)`.
- **Abstention**: returns `abstained: true` with no citations when the best clause covers less than half of the question's words (a word matches on equality or its first five letters), when the question names a gate the playbook does not have, or when `bm25Score < 0.85` and `trigramSim < 0.14`.
- **Named gates**: a question about Gate 3 is never answered with another gate's clause. `tests/question_matching.json` holds the checks both runners use.

## 9. Governed MCP Server (`handleMcpToolCall(state, req)` — 7 Tools)
All 7 tools validate caller RBAC (`personaId`) and return structured `McpToolCallResponse` + append to `auditLog` (returning updated `state` alongside `response`):
1. `get_portfolio_health` (`scope?`, `workstream?`): returns RLS-filtered portfolio health, at-risk initiatives, drift alerts, and applied permission scope.
2. `query_kpis` (`metric?`, `period?`, `workstream?`, `onlyUnconfirmed?`): returns RLS-filtered GL-tagged KPIs, totals, lock states, and flags stale unconfirmed KPIs.
3. `get_benefits_trace` (`period?`): **Denied (`-32003`) for `external_vendor` (`!canViewGlDetails`)**. Otherwise traces visible KPIs → GL codes → P&L summary (`planUsd`, `tracedToGlUsd`, `riskAdjustedUsd`, `realizationPct`, `glCodeCount`, `staleKpiCount`, `byGlCode`).
4. `get_gate_status` (`initiativeId?`, `gateCode?`): returns RLS-filtered gate status, pending approvers, overdue days, auto-pass checklist status, and locked fields.
5. `savings_plan_read` (`workstream?`): returns savings forecast vs `$12.0M` target, exact headroom (`$400K`), and fit-out slip exposure (`-$620K`) scoped to caller permissions.
6. `create_flash_report` (`initiativeId`, `template?`): **Denied (`-32003`) for `external_vendor` or invisible/confidential initiative**. Always creates status `"DRAFT"` (never `"PUBLISHED"`, even if caller passes `publish: true` or `autoPublish: true` — strictly enforces `"Nothing is published until you approve it"`!).
7. `request_approval` (`gateId` or `initiativeId`, `gateCode?`): **Denied (`-32003`) for `external_vendor` or unauthorized initiative**. If `!callerContext.humanConfirmed`: returns `status: "CONFIRMATION_REQUIRED"` without mutating state or sending reminders. Only when `humanConfirmed === true` does it log the reminder notification to the immutable audit trail and return `status: "OK"`.

## 10. 60-Case Evaluation & Cross-Language Parity Suite
- `tests/eval_60.py` and `tests/run_ts_eval.mjs` execute the exact same **60 test cases** across 8 categories:
  1. Execution Drift & Contradictions (10 cases)
  2. RBAC / Row-Level Security & Zero-Leakage Matrix (10 cases)
  3. Zero-Data-Exposure Recipe Compiler & Chart-Pairing Guard (8 cases)
  4. Playbook BM25+Trigram RRF & Strict Abstention (8 cases)
  5. Governed MCP Tools & Write Confirmation Gates (10 cases)
  6. Adversarial Security & Prompt-Injection Probes (6 cases)
  7. Stage Gates, Field Locking, KPI Locks & Risk→Issue Conversion (5 cases)
  8. Timeline Auto-Reschedule, Pinning & Baseline Slip Math (3 cases)
- `tests/verify_parity.py` runs both suites and verifies **60/60 pass** AND **60/60 identical SHA-256 hashes** between TypeScript and Python!

## 11. Exact TypeScript Exports from `src/engine/index.ts`
Both `src/App.tsx` / UI components and `tests/run_ts_eval.mjs` import ONLY these exact exports from `src/engine/index.ts`:
- `export function getInitialPortfolioState(): PortfolioState`
- `export function canonicalJson(value: unknown): string`
- `export function sha256HexSync(input: string): string` (pure JS SHA-256 so it works identically in both browser and Node with zero async/WebCrypto issues!)
- `export function getTerminologyLabel(mode: TerminologyMode, key: 'portfolio' | 'program' | 'workstream' | 'project' | 'benefit'): string`
- `export function getVisibleInitiatives(state: PortfolioState, personaId: PersonaId): Initiative[]`
- `export function getVisibleKpis(state: PortfolioState, personaId: PersonaId): KpiRecord[]`
- `export function getWhoHasAccess(state: PortfolioState, initiativeId: string): Array<{ personaId: PersonaId; name: string; title: string; accessLevel: string; source: string }>`
- `export function canEditField(state: PortfolioState, personaId: PersonaId, initiativeId: string, fieldName: string): FieldEditability`
- `export function computeDriftAlerts(state: PortfolioState, personaId: PersonaId): DriftAlert[]`
- `export function draftHealthReview(state: PortfolioState, personaId: PersonaId, initiativeId: string): DraftHealthReview | null`
- `export function shiftTaskStart(state: PortfolioState, taskId: string, deltaDays: number): ShiftTaskResult`
- `export function toggleTaskPin(state: PortfolioState, taskId: string): PortfolioState`
- `export function evaluateGateChecklist(initiative: Initiative, gate: StageGate): ChecklistEvalItem[]`
- `export function decideGate(state: PortfolioState, personaId: PersonaId, gateId: string, decision: 'Approved' | 'SentBack', note: string): GateDecisionResult`
- `export function convertRiskToIssue(state: PortfolioState, personaId: PersonaId, riskId: string): RiskConvertResult`
- `export function attemptKpiUpdate(state: PortfolioState, personaId: PersonaId, kpiId: string, newRealizedUsd: number): KpiUpdateResult`
- `export function compileAndRunRecipe(state: PortfolioState, personaId: PersonaId, queryText: string, requestedChartType?: 'bar' | 'pie' | 'line' | 'table'): { ok: boolean; error?: string; result?: RecipeExecutionResult }`
- `export function askPlaybook(state: PortfolioState, question: string): PlaybookAnswer`
- `export function handleMcpToolCall(state: PortfolioState, req: McpToolCallRequest): McpDispatchResult`
- `export function publishFlashReport(state: PortfolioState, personaId: PersonaId, reportId: string): PublishFlashReportResult`
- `export function getRecipePresets(): RecipePreset[]`
- `export function getAdversarialProbes(): AdversarialProbe[]`
- `export function runEvalSuite60(): EvalSuiteSummary`

