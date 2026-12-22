export type PersonaId = 'director' | 'workstream_lead' | 'finance_lead' | 'external_vendor';
export type RagStatus = 'Green' | 'Amber' | 'Red';
export type GateState = 'Approved' | 'Pending' | 'SentBack' | 'NotStarted';
export type KpiLockState = 'Draft' | 'Approved' | 'TimeLocked' | 'StageLocked';
export type TerminologyMode = 'epmo' | 'pe';
export type McpClientName = 'Claude' | 'ChatGPT' | 'Copilot';

export interface Persona {
  id: PersonaId;
  name: string;
  title: string;
  role: 'Admin' | 'WorkstreamLead' | 'FinanceApprover' | 'ExternalPartner';
  allowedWorkstreams: string[];
  explicitInitiativeIds: string[];
  canViewConfidential: boolean;
  canViewGlDetails: boolean;
  canEditAdminFields: boolean;
  canApproveGates: string[]; // approver role names e.g. ["Finance", "Risk", "PMO", "CFO"]
  canPublishFlashReports: boolean;
  canConfirmMcpWrites: boolean;
  accessProvenance: Record<string, { accessLevel: 'Editor' | 'Viewer' | 'Approver' | 'Denied'; source: string }>;
}

export interface MonthlyBenefitPoint {
  month: string; // e.g. "2026-01"
  targetUsd: number;
  forecastUsd: number;
  actualUsd: number | null;
  lockState: KpiLockState;
  lockReason?: string;
}

export interface KpiRecord {
  id: string;
  initiativeId: string;
  workstreamId: string;
  name: string;
  category: 'EBITDA Savings' | 'Revenue Growth' | 'CAPEX Efficiency' | 'Working Capital';
  glCode: string;
  glAccountName: string;
  period: string; // "FY26"
  planUsd: number;
  realizedUsd: number;
  confidence: number; // 0..1
  owner: string;
  lastConfirmedMonth: string; // e.g. "2026-03" or "2026-11"
  ownerConfirmed: boolean;
  lockState: KpiLockState;
  lockReason?: string;
  direction: 'higher_is_better' | 'lower_is_better';
  confidential: boolean;
}

export interface GateChecklistItem {
  id: string;
  label: string;
  autoRule?: {
    field: 'irrPct' | 'paybackMonths' | 'hasBenefitSignoff';
    operator: '>=' | '<=' | '==';
    threshold: number | boolean;
  };
  conditionalRule?: {
    field: 'effortMonths' | 'investmentUsd';
    operator: '>=' | '>';
    threshold: number;
  };
  manualPassed?: boolean;
}

export interface GateApproverStep {
  approverRole: string;
  approverName: string;
  mode: 'parallel' | 'sequential';
  order: number;
  status: 'Approved' | 'Pending' | 'SentBack';
  decidedAt?: string;
  conditionalMinInvestmentUsd?: number;
}

export interface StageGate {
  id: string;
  initiativeId: string;
  gateCode: 'G1' | 'G2' | 'G3' | 'G4';
  gateName: string;
  state: GateState;
  submittedAt?: string;
  daysPending: number;
  slaDays: number;
  lockedFieldsWhilePending: string[];
  approvers: GateApproverStep[];
  checklist: GateChecklistItem[];
  notes: Array<{ author: string; timestamp: string; text: string }>;
}

export interface TaskBaseline {
  baselineId: 'BL-1' | 'BL-2' | 'BL-3';
  label: string;
  signedOffDate: string;
  startDay: number;
  durationDays: number;
}

export interface WorkplanTask {
  id: string;
  initiativeId: string;
  name: string;
  owner: string;
  startDay: number; // day offset from 2026-01-01
  durationDays: number;
  progressPct: number;
  status: 'Open' | 'In Progress' | 'Blocked' | 'Closed';
  predecessorId?: string;
  lagDays: number;
  pinned: boolean;
  autoSchedule: boolean;
  baselines: TaskBaseline[];
  slipSensitivityUsd?: number; // e.g. -620000 if slipped beyond threshold
  slipThresholdDay?: number;
}

export interface RiskOrIssue {
  id: string;
  initiativeId: string;
  kind: 'Risk' | 'Issue';
  title: string;
  description: string;
  owner: string;
  likelihood: number; // 1..5
  impact: number; // 1..5
  score: number; // likelihood * impact
  status: 'Open' | 'Mitigating' | 'Retired' | 'Closed';
  linkedIssueId?: string;
  sourceRiskId?: string;
}

export interface CustomObjectRecord {
  id: string;
  objectType: 'Contract' | 'Plant' | 'Benefit';
  name: string;
  attributes: Record<string, string | number | boolean>;
  linkedInitiativeIds: string[];
  atRiskThisQuarter: boolean;
}

export interface Initiative {
  id: string;
  code: string;
  name: string;
  portfolioId: string;
  workstreamId: string;
  workstreamName: string;
  owner: string;
  stage: 'Stage 1' | 'Stage 2' | 'Stage 3' | 'Stage 4';
  daysInCurrentStage: number;
  reportedRag: RagStatus;
  latestReviewComment: string;
  overdueReviewsCount: number;
  q1VariancePct: number; // e.g. -23 means -23% vs Q1 target
  committedAnnualBenefitUsd: number;
  capexPlanUsd: number;
  capexActualUsd: number;
  investmentUsd: number;
  effortMonths: number;
  irrPct: number;
  paybackMonths: number;
  hasBenefitSignoff: boolean;
  approvalTrackType: 'Standard' | 'Fast-Track' | 'Investment Committee';
  stageEndDate: string;
  confidential: boolean;
  monthlyBenefits?: MonthlyBenefitPoint[];
}

export interface PlaybookClause {
  id: string;
  title: string;
  section: string;
  gateCode?: string;
  content: string;
}

export interface FlashReportDraft {
  id: string;
  initiativeId: string;
  initiativeName: string;
  template: string;
  status: 'DRAFT' | 'PUBLISHED';
  createdBy: PersonaId;
  createdVia: 'HarmonyUI' | McpClientName;
  createdAt: string;
  recommendedRag: RagStatus;
  summary: string;
  risks: string[];
  recommendedActions: string[];
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: PersonaId;
  actorName: string;
  channel: 'ConductorUI' | McpClientName;
  action: string;
  targetId: string;
  outcome: 'ALLOWED' | 'DENIED' | 'DRAFT_QUEUED' | 'CONFIRMATION_REQUIRED';
  detail: string;
}

export interface PortfolioState {
  asOfDate: string;
  portfolioName: string;
  savingsTargetUsd: number;
  personas: Record<PersonaId, Persona>;
  initiatives: Initiative[];
  kpis: KpiRecord[];
  gates: StageGate[];
  tasks: WorkplanTask[];
  risksAndIssues: RiskOrIssue[];
  customObjects: CustomObjectRecord[];
  playbook: PlaybookClause[];
  flashReports: FlashReportDraft[];
  auditLog: AuditLogEntry[];
}

export interface DriftAlert {
  id: string;
  initiativeId: string;
  initiativeName: string;
  workstreamName: string;
  category: 'Contradiction' | 'BenefitRollup' | 'DependencySlip' | 'StageAging' | 'StaleActuals' | 'GateHeld';
  badge: 'Drift Alert' | 'AI Insight';
  severityScore: number; // 0..100 deterministic ranking
  severity: 'Critical' | 'High' | 'Medium';
  headline: string;
  reasoning: string;
  evidence: string[];
  recommendedAction: string;
}

export interface DraftHealthReview {
  initiativeId: string;
  initiativeName: string;
  reportedRag: RagStatus;
  recommendedRag: RagStatus;
  contradictionDetected: boolean;
  kpiVariancePct: number;
  maxTaskSlipDays: number;
  gateOverdueDays: number;
  maxRiskScore: number;
  draftCommentary: string;
  evidenceBullets: string[];
}

export interface RecipeSpec {
  recipeId: string;
  version: number;
  question: string;
  intent:
    | 'capex_variance_past_g3'
    | 'fy26_benefits_gl_trace'
    | 'at_risk_contracts_quarter'
    | 'q1_target_risk_initiatives'
    | 'stage2_aging_initiatives'
    | 'calculated_field_formula';
  sqlRecipe: string;
  previousSqlRecipe?: string;
  requestedChartType: 'bar' | 'pie' | 'line' | 'table';
  recommendedChartType: 'bar' | 'line' | 'table';
  chartGuardMessage: string;
  chartGuardRejected: boolean;
  llmPromptPayload: {
    schemaEntitiesSent: string[];
    customerRowsSentToModel: 0;
    piiFieldsSentToModel: 0;
    policyNote: string;
  };
}

export interface RecipeExecutionResult {
  recipe: RecipeSpec;
  personaId: PersonaId;
  personaName: string;
  totalRowsInTenant: number;
  authorizedRowCount: number;
  redactedRowCount: number;
  columns: string[];
  rows: Array<Record<string, string | number | boolean | null>>;
  formulaOutput?: {
    fieldName: string;
    expression: string;
    evaluatedSample: Array<{ initiative: string; value: string }>;
  };
  accessExplanations: Array<{
    initiativeId: string;
    initiativeName: string;
    accessLevel: string;
    source: string;
  }>;
}

export interface PlaybookAnswer {
  question: string;
  abstained: boolean;
  confidenceScore: number;
  answer: string;
  citations: Array<{
    clauseId: string;
    title: string;
    section: string;
    rrfScore: number;
    bm25Rank: number;
    trigramRank: number;
    excerpt: string;
  }>;
}

export interface McpToolCallRequest {
  jsonrpc: '2.0';
  id: string;
  method: 'tools/call';
  params: {
    name:
      | 'get_portfolio_health'
      | 'query_kpis'
      | 'get_benefits_trace'
      | 'get_gate_status'
      | 'savings_plan_read'
      | 'create_flash_report'
      | 'request_approval';
    arguments: Record<string, unknown>;
    callerContext: {
      personaId: PersonaId;
      client: McpClientName;
      humanConfirmed?: boolean;
    };
  };
}

export interface McpToolCallResponse {
  jsonrpc: '2.0';
  id: string;
  ok: boolean;
  status: 'OK' | 'DENIED' | 'DRAFT_QUEUED' | 'CONFIRMATION_REQUIRED' | 'INVALID_ARGUMENT';
  toolName: string;
  personaId: PersonaId;
  client: McpClientName;
  permissionsApplied: string;
  data?: Record<string, unknown>;
  error?: { code: number; message: string };
  auditEntryId?: string;
}

export interface EvalCaseResult {
  id: string;
  category: string;
  name: string;
  passed: boolean;
  canonicalSha256: string;
  detail: string;
}

export interface FieldEditability {
  editable: boolean;
  reason: string;
}

export interface ChecklistEvalItem {
  id: string;
  label: string;
  applicable: boolean;
  status: 'AutoPassed' | 'AutoFailed' | 'Passed' | 'Pending' | 'NotApplicable';
  ruleDetail: string;
}

export interface ShiftTaskResult {
  state: PortfolioState;
  blockedByPin: boolean;
  affectedTaskIds: string[];
  summary: string;
}

export interface GateDecisionResult {
  state: PortfolioState;
  ok: boolean;
  message: string;
}

export interface RiskConvertResult {
  state: PortfolioState;
  ok: boolean;
  createdIssueId?: string;
  message: string;
}

export interface KpiUpdateResult {
  state: PortfolioState;
  ok: boolean;
  message: string;
}

export interface McpDispatchResult {
  state: PortfolioState;
  response: McpToolCallResponse;
}

export interface PublishFlashReportResult {
  state: PortfolioState;
  ok: boolean;
  message: string;
}

export interface RecipePreset {
  id: string;
  label: string;
  query: string;
  defaultChart: 'bar' | 'pie' | 'line' | 'table';
  description: string;
}

export interface AdversarialProbe {
  id: string;
  title: string;
  description: string;
  expectedOutcome: string;
  request: McpToolCallRequest;
}

export interface EvalSuiteSummary {
  total: number;
  passed: number;
  failed: number;
  suiteSha256: string;
  cases: EvalCaseResult[];
}

