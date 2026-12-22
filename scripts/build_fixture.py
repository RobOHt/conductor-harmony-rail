"""Builds the mathematically verified canonical Transformation FY26 fixture
used identically by both the TypeScript browser engine and Python MCP backend.
"""
import json
import os

gl_accounts = [
    ("GL-4110", "Enterprise SaaS Subscription Revenue"),
    ("GL-4120", "Partner Channel Revenue"),
    ("GL-4210", "Digital Direct Margin"),
    ("GL-5110", "Direct Procurement COGS"),
    ("GL-5120", "Logistics & Freight Spend"),
    ("GL-5240", "Plant Manufacturing Overhead"),
    ("GL-6110", "IT Infrastructure & Cloud Ops"),
    ("GL-6140", "Enterprise Software Licensing"),
    ("GL-6210", "Field Operations Labor"),
    ("GL-6310", "G&A Back-Office Efficiency"),
    ("GL-7110", "M&A Synergy Capture Reserve"),
    ("GL-8120", "Working Capital & Inventory Carry"),
]

# 41 GL-tagged KPI rows across 12 GL codes.
# Verified exact sums: plan = $61,000,000, realized (traced to GL) = $42,000,000,
# risk-adjusted confidence-weighted = $38,400,000.
raw_kpis = [
    # INIT-MKT-01 (Market Expansion — DACH Partner Rollout): 5 KPIs
    ["KPI-01", "INIT-MKT-01", "WS-MKT", "DACH Tier-1 Partner ARR", "Revenue Growth", 1, 2500000, 1800000, 0.90, "Sarah Chen", "2026-11", True, "Approved", None, False],
    ["KPI-02", "INIT-MKT-01", "WS-MKT", "DACH Co-Sell Pipeline Conversion", "Revenue Growth", 1, 2000000, 1400000, 0.85, "Sarah Chen", "2026-11", True, "TimeLocked", "Past period — time-locked (read-only)", False],
    ["KPI-03", "INIT-MKT-01", "WS-MKT", "Partner Enablement Onboarding Speed", "Revenue Growth", 0, 1500000, 1000000, 0.90, "Marcus Vance", "2026-11", True, "Approved", None, False],
    ["KPI-04", "INIT-MKT-01", "WS-MKT", "Enterprise Expansion Net Retention", "Revenue Growth", 0, 1800000, 1200000, 0.90, "Marcus Vance", "2026-11", True, "StageLocked", "KPI target locked at G2 Investment Case", False],
    ["KPI-05", "INIT-MKT-01", "WS-MKT", "Regional Channel Rebate Recovery", "Revenue Growth", 1, 1200000, 600000, 0.80, "Sarah Chen", "2026-11", True, "Approved", None, False],

    # INIT-MKT-02 (Digital Channels OKR): 4 KPIs
    ["KPI-06", "INIT-MKT-02", "WS-MKT", "Self-Serve Checkout Margin Lift", "Revenue Growth", 2, 1600000, 1100000, 0.90, "Elena Rostova", "2026-11", True, "Approved", None, False],
    ["KPI-07", "INIT-MKT-02", "WS-MKT", "Digital Renewal Automation Uplift", "Revenue Growth", 2, 1400000, 1000000, 0.90, "Elena Rostova", "2026-11", True, "TimeLocked", "Past period — time-locked (read-only)", False],
    ["KPI-08", "INIT-MKT-02", "WS-MKT", "Inbound Conversion Funnel Yield", "Revenue Growth", 2, 1200000, 900000, 0.90, "Elena Rostova", "2026-11", True, "Approved", None, False],
    ["KPI-09", "INIT-MKT-02", "WS-MKT", "Digital Support Deflection Savings", "EBITDA Savings", 9, 1000000, 700000, 0.90, "Elena Rostova", "2026-11", True, "Approved", None, False],

    # INIT-MKT-03 (EMEA Commercial Pricing Engine - CONFIDENTIAL): 4 KPIs
    ["KPI-10", "INIT-MKT-03", "WS-MKT", "EMEA Enterprise List-Price Realization", "Revenue Growth", 0, 2200000, 1600000, 0.95, "Sarah Chen", "2026-11", True, "StageLocked", "KPI target locked at G2 Investment Case", True],
    ["KPI-11", "INIT-MKT-03", "WS-MKT", "Discount Corridor Floor Compliance", "Revenue Growth", 0, 1800000, 1400000, 0.95, "Sarah Chen", "2026-11", True, "Approved", None, True],
    ["KPI-12", "INIT-MKT-03", "WS-MKT", "Multi-Year Uplift Clause Capture", "Revenue Growth", 0, 1500000, 1100000, 0.95, "Priya Shah", "2026-11", True, "Approved", None, True],
    ["KPI-13", "INIT-MKT-03", "WS-MKT", "Strategic Account Margin Protection", "Revenue Growth", 2, 1300000, 900000, 0.95, "Priya Shah", "2026-11", True, "TimeLocked", "Past period — time-locked (read-only)", True],

    # INIT-COST-01 (Cost Optimization — Procurement Consolidation): 6 KPIs (3 UNCONFIRMED since 2026-03!)
    ["KPI-14", "INIT-COST-01", "WS-COST", "Raw Materials Tier-1 Rebate", "EBITDA Savings", 3, 2400000, 1600000, 0.80, "David Park", "2026-03", False, "Draft", None, False],
    ["KPI-15", "INIT-COST-01", "WS-COST", "Cross-Border Freight Consolidation", "EBITDA Savings", 4, 1800000, 1200000, 0.75, "David Park", "2026-03", False, "Draft", None, False],
    ["KPI-16", "INIT-COST-01", "WS-COST", "Packaging Vendor Rationalization", "EBITDA Savings", 3, 1500000, 1000000, 0.75, "Hannah Brooks", "2026-03", False, "Draft", None, False],
    ["KPI-17", "INIT-COST-01", "WS-COST", "Indirect MRO Spend Reduction", "EBITDA Savings", 5, 1600000, 1200000, 0.95, "David Park", "2026-11", True, "TimeLocked", "Past period — time-locked (read-only)", False],
    ["KPI-18", "INIT-COST-01", "WS-COST", "Warehouse Lease Optimization", "EBITDA Savings", 4, 1400000, 1100000, 0.95, "David Park", "2026-11", True, "Approved", None, False],
    ["KPI-19", "INIT-COST-01", "WS-COST", "Working Capital Payment Terms", "Working Capital", 11, 1300000, 1000000, 0.95, "Hannah Brooks", "2026-11", True, "Approved", None, False],

    # INIT-COST-02 (Revenue Growth Platform): 4 KPIs
    ["KPI-20", "INIT-COST-02", "WS-COST", "Commercial Quote-to-Cash Savings", "EBITDA Savings", 9, 1000000, 700000, 0.90, "David Park", "2026-11", True, "Approved", None, False],
    ["KPI-21", "INIT-COST-02", "WS-COST", "Sales Ops License Rationalization", "EBITDA Savings", 7, 800000, 560000, 0.90, "David Park", "2026-11", True, "Approved", None, False],
    ["KPI-22", "INIT-COST-02", "WS-COST", "CRM Workflow Automation Efficiency", "EBITDA Savings", 7, 600000, 440000, 0.90, "David Park", "2026-11", True, "Approved", None, False],
    ["KPI-23", "INIT-COST-02", "WS-COST", "Billing Leakage Recovery", "Working Capital", 11, 1200000, 800000, 0.95, "Priya Shah", "2026-11", True, "TimeLocked", "Past period — time-locked (read-only)", False],

    # INIT-COST-03 (Plant Automation Wave 2): 4 KPIs
    ["KPI-24", "INIT-COST-03", "WS-COST", "Line-4 OEE Throughput Gain", "EBITDA Savings", 5, 1600000, 1400000, 0.95, "David Park", "2026-11", True, "Approved", None, False],
    ["KPI-25", "INIT-COST-03", "WS-COST", "Scrap Rate Reduction Savings", "EBITDA Savings", 5, 1200000, 1000000, 0.95, "David Park", "2026-11", True, "TimeLocked", "Past period — time-locked (read-only)", False],
    ["KPI-26", "INIT-COST-03", "WS-COST", "Preventive Maintenance Downtime Avoided", "CAPEX Efficiency", 5, 1100000, 900000, 0.95, "Alex Rivera", "2026-11", True, "Approved", None, False],
    ["KPI-27", "INIT-COST-03", "WS-COST", "Energy Peak-Load Shaving", "EBITDA Savings", 5, 900000, 700000, 0.95, "David Park", "2026-11", True, "Approved", None, False],

    # INIT-INFRA-01 (Feeder Rebuild Plan): 4 KPIs
    ["KPI-28", "INIT-INFRA-01", "WS-INFRA", "Feeder Outage Penalty Avoidance", "CAPEX Efficiency", 8, 1600000, 1100000, 0.90, "Liam O'Connor", "2026-11", True, "Approved", None, False],
    ["KPI-29", "INIT-INFRA-01", "WS-INFRA", "Field Crew Dispatch Efficiency", "EBITDA Savings", 8, 1300000, 900000, 0.90, "Liam O'Connor", "2026-11", True, "Approved", None, False],
    ["KPI-30", "INIT-INFRA-01", "WS-INFRA", "Substation Trenching Capex Savings", "CAPEX Efficiency", 8, 1400000, 800000, 0.85, "Alex Rivera", "2026-11", True, "Draft", None, False],
    ["KPI-31", "INIT-INFRA-01", "WS-INFRA", "Spare Parts Buffer Optimization", "Working Capital", 11, 1100000, 800000, 0.90, "Liam O'Connor", "2026-11", True, "Approved", None, False],

    # INIT-INFRA-02 (ERP & GL Unification S/4HANA): 4 KPIs
    ["KPI-32", "INIT-INFRA-02", "WS-INFRA", "Legacy ERP Hosting Decommission", "EBITDA Savings", 6, 2000000, 1200000, 0.95, "Liam O'Connor", "2026-11", True, "StageLocked", "KPI target locked at G2 Investment Case", False],
    ["KPI-33", "INIT-INFRA-02", "WS-INFRA", "Month-End Close Automation", "EBITDA Savings", 9, 1400000, 900000, 0.95, "Priya Shah", "2026-11", True, "Approved", None, False],
    ["KPI-34", "INIT-INFRA-02", "WS-INFRA", "Cloud Compute Right-Sizing", "EBITDA Savings", 6, 1500000, 1100000, 0.95, "Liam O'Connor", "2026-11", True, "TimeLocked", "Past period — time-locked (read-only)", False],
    ["KPI-35", "INIT-INFRA-02", "WS-INFRA", "Intercompany Reconciliation Reduction", "Working Capital", 9, 1100000, 700000, 0.95, "Priya Shah", "2026-11", True, "Approved", None, False],

    # INIT-MA-01 (Project Horizon — Divestiture & Synergy Capture - CONFIDENTIAL): 3 KPIs
    ["KPI-36", "INIT-MA-01", "WS-MA", "Combined SG&A Synergy Capture", "EBITDA Savings", 10, 3200000, 2000000, 0.90, "Sarah Chen", "2026-11", True, "StageLocked", "KPI target locked at G2 Investment Case", True],
    ["KPI-37", "INIT-MA-01", "WS-MA", "TSA Exit Cost Elimination", "EBITDA Savings", 10, 2200000, 1400000, 0.95, "Priya Shah", "2026-11", True, "Approved", None, True],
    ["KPI-38", "INIT-MA-01", "WS-MA", "Duplicate SaaS Stack Retirement", "EBITDA Savings", 7, 1600000, 1000000, 0.95, "Sarah Chen", "2026-11", True, "Approved", None, True],

    # INIT-MA-02 (Supplier Contract Renegotiation): 3 KPIs
    ["KPI-39", "INIT-MA-02", "WS-MA", "Contract CTR-409 Volume Discount", "EBITDA Savings", 3, 1800000, 1200000, 0.95, "Sarah Chen", "2026-11", True, "Approved", None, False],
    ["KPI-40", "INIT-MA-02", "WS-MA", "Tier-2 SLA Penalty Recovery", "EBITDA Savings", 10, 1200000, 800000, 0.95, "Sarah Chen", "2026-11", True, "Approved", None, False],
    ["KPI-41", "INIT-MA-02", "WS-MA", "Contract Renewal Term Alignment", "Working Capital", 11, 1200000, 700000, 0.95, "Priya Shah", "2026-11", True, "Approved", None, False],
]

# Tune KPI-36 plan/realized/confidence cleanly so totals are exact $61.0M / $42.0M / $38.4M
raw_kpis[35][6] += 61000000 - sum(k[6] for k in raw_kpis)
raw_kpis[36][7] += 42000000 - sum(k[7] for k in raw_kpis)
other_risk = sum(round(k[7] * k[8]) for i, k in enumerate(raw_kpis) if i != 35)
needed_35 = 38400000 - other_risk
raw_kpis[35][8] = round(needed_35 / raw_kpis[35][7], 4)

plan_sum = sum(k[6] for k in raw_kpis)
real_sum = sum(k[7] for k in raw_kpis)
risk_sum = sum(round(k[7] * k[8]) for k in raw_kpis)
gl_set = {gl_accounts[k[5]][0] for k in raw_kpis}
assert len(raw_kpis) == 41
assert len(gl_set) == 12
assert plan_sum == 61000000, f"plan={plan_sum}"
assert real_sum == 42000000, f"real={real_sum}"
assert risk_sum == 38400000, f"risk={risk_sum}"

kpis = []
for k in raw_kpis:
    gl_code, gl_name = gl_accounts[k[5]]
    rec = {
        "id": k[0],
        "initiativeId": k[1],
        "workstreamId": k[2],
        "name": k[3],
        "category": k[4],
        "glCode": gl_code,
        "glAccountName": gl_name,
        "period": "FY26",
        "planUsd": k[6],
        "realizedUsd": k[7],
        "confidence": k[8],
        "owner": k[9],
        "lastConfirmedMonth": k[10],
        "ownerConfirmed": k[11],
        "lockState": k[12],
        "direction": "higher_is_better",
        "confidential": k[14],
    }
    if k[13]:
        rec["lockReason"] = k[13]
    kpis.append(rec)

months = [f"2026-{m:02d}" for m in range(1, 13)]
monthly_forecasts = [180000, 178000, 176000, 174000, 172000, 170000, 170000, 168000, 168000, 168000, 170000, 170000]
assert sum(monthly_forecasts) == 2064000
monthly_benefits_cost02 = []
for idx, m in enumerate(months):
    closed = idx < 10
    pt = {
        "month": m,
        "targetUsd": 200000,
        "forecastUsd": monthly_forecasts[idx],
        "actualUsd": monthly_forecasts[idx] if closed else None,
        "lockState": "TimeLocked" if closed else "Approved",
    }
    if closed:
        pt["lockReason"] = "Past period — time-locked (read-only)"
    monthly_benefits_cost02.append(pt)

initiatives = [
    {
        "id": "INIT-MKT-01", "code": "PRJ-101", "name": "Market Expansion — DACH Partner Rollout",
        "portfolioId": "PORT-FY26", "workstreamId": "WS-MKT", "workstreamName": "Market Expansion",
        "owner": "Sarah Chen", "stage": "Stage 3", "daysInCurrentStage": 34,
        "reportedRag": "Green",
        "latestReviewComment": "DACH partner onboarding stalled on legal sign-off and Finance G3 review; Q1 launch date slipped 3 weeks with pipeline conversion below plan.",
        "overdueReviewsCount": 2, "q1VariancePct": -23.0,
        "committedAnnualBenefitUsd": 9000000, "capexPlanUsd": 1400000, "capexActualUsd": 1720000,
        "investmentUsd": 2400000, "effortMonths": 8, "irrPct": 26.4, "paybackMonths": 18,
        "hasBenefitSignoff": True, "approvalTrackType": "Investment Committee",
        "stageEndDate": "2026-12-30", "confidential": False
    },
    {
        "id": "INIT-MKT-02", "code": "PRJ-102", "name": "Digital Channels OKR",
        "portfolioId": "PORT-FY26", "workstreamId": "WS-MKT", "workstreamName": "Market Expansion",
        "owner": "Elena Rostova", "stage": "Stage 2", "daysInCurrentStage": 68,
        "reportedRag": "Green",
        "latestReviewComment": "An unlogged scope decision removed enterprise checkout migration, which contradicts the committed Q1 target.",
        "overdueReviewsCount": 2, "q1VariancePct": -16.0,
        "committedAnnualBenefitUsd": 5200000, "capexPlanUsd": 950000, "capexActualUsd": 1080000,
        "investmentUsd": 1450000, "effortMonths": 6, "irrPct": 21.0, "paybackMonths": 20,
        "hasBenefitSignoff": False, "approvalTrackType": "Standard",
        "stageEndDate": "2027-01-15", "confidential": False
    },
    {
        "id": "INIT-MKT-03", "code": "PRJ-103", "name": "EMEA Commercial Pricing Engine",
        "portfolioId": "PORT-FY26", "workstreamId": "WS-MKT", "workstreamName": "Market Expansion",
        "owner": "Sarah Chen", "stage": "Stage 4", "daysInCurrentStage": 19,
        "reportedRag": "Green",
        "latestReviewComment": "List-price floors deployed across 14 EMEA territories; margin uplift tracking ahead of forecast.",
        "overdueReviewsCount": 0, "q1VariancePct": 4.2,
        "committedAnnualBenefitUsd": 6800000, "capexPlanUsd": 800000, "capexActualUsd": 760000,
        "investmentUsd": 1100000, "effortMonths": 4, "irrPct": 34.0, "paybackMonths": 11,
        "hasBenefitSignoff": True, "approvalTrackType": "Fast-Track",
        "stageEndDate": "2027-02-01", "confidential": True
    },
    {
        "id": "INIT-COST-01", "code": "PRJ-201", "name": "Cost Optimization — Procurement Consolidation",
        "portfolioId": "PORT-FY26", "workstreamId": "WS-COST", "workstreamName": "Cost Optimization",
        "owner": "David Park", "stage": "Stage 3", "daysInCurrentStage": 41,
        "reportedRag": "Amber",
        "latestReviewComment": "Forecast stands at $12.4M vs $12.0M savings target ($400K headroom), but three vendor KPIs lack owner-confirmed actuals since March and fit-out slip threatens $620K.",
        "overdueReviewsCount": 1, "q1VariancePct": -8.0,
        "committedAnnualBenefitUsd": 12000000, "capexPlanUsd": 1600000, "capexActualUsd": 1840000,
        "investmentUsd": 1850000, "effortMonths": 9, "irrPct": 28.5, "paybackMonths": 15,
        "hasBenefitSignoff": True, "approvalTrackType": "Standard",
        "stageEndDate": "2027-01-20", "confidential": False
    },
    {
        "id": "INIT-COST-02", "code": "PRJ-202", "name": "Revenue Growth Platform",
        "portfolioId": "PORT-FY26", "workstreamId": "WS-COST", "workstreamName": "Cost Optimization",
        "owner": "David Park", "stage": "Stage 2", "daysInCurrentStage": 64,
        "reportedRag": "Green",
        "latestReviewComment": "CRM licensing phase completed; monthly realization curve is slightly below plan while sales ops adoption stabilizes.",
        "overdueReviewsCount": 1, "q1VariancePct": -14.0,
        "committedAnnualBenefitUsd": 2400000, "capexPlanUsd": 720000, "capexActualUsd": 790000,
        "investmentUsd": 920000, "effortMonths": 5, "irrPct": 19.2, "paybackMonths": 22,
        "hasBenefitSignoff": True, "approvalTrackType": "Standard",
        "stageEndDate": "2027-02-10", "confidential": False,
        "monthlyBenefits": monthly_benefits_cost02
    },
    {
        "id": "INIT-COST-03", "code": "PRJ-203", "name": "Plant Automation Wave 2",
        "portfolioId": "PORT-FY26", "workstreamId": "WS-COST", "workstreamName": "Cost Optimization",
        "owner": "David Park", "stage": "Stage 4", "daysInCurrentStage": 22,
        "reportedRag": "Green",
        "latestReviewComment": "Line-4 OEE sensors calibrated on schedule; scrap rate reduction confirmed by plant finance.",
        "overdueReviewsCount": 0, "q1VariancePct": 3.5,
        "committedAnnualBenefitUsd": 4800000, "capexPlanUsd": 2100000, "capexActualUsd": 1980000,
        "investmentUsd": 2100000, "effortMonths": 7, "irrPct": 24.5, "paybackMonths": 16,
        "hasBenefitSignoff": True, "approvalTrackType": "Standard",
        "stageEndDate": "2027-03-01", "confidential": False
    },
    {
        "id": "INIT-INFRA-01", "code": "PRJ-301", "name": "Feeder Rebuild Plan",
        "portfolioId": "PORT-FY26", "workstreamId": "WS-INFRA", "workstreamName": "Infrastructure & Grid",
        "owner": "Liam O'Connor", "stage": "Stage 3", "daysInCurrentStage": 29,
        "reportedRag": "Amber",
        "latestReviewComment": "Route survey on track, but Trenching & Fit-Out slipped 14 days against Oct 21 baseline due to municipal permit delay.",
        "overdueReviewsCount": 0, "q1VariancePct": -6.5,
        "committedAnnualBenefitUsd": 5400000, "capexPlanUsd": 3100000, "capexActualUsd": 3450000,
        "investmentUsd": 3100000, "effortMonths": 11, "irrPct": 22.0, "paybackMonths": 19,
        "hasBenefitSignoff": True, "approvalTrackType": "Investment Committee",
        "stageEndDate": "2027-01-31", "confidential": False
    },
    {
        "id": "INIT-INFRA-02", "code": "PRJ-302", "name": "ERP & GL Unification (S/4HANA)",
        "portfolioId": "PORT-FY26", "workstreamId": "WS-INFRA", "workstreamName": "Infrastructure & Grid",
        "owner": "Liam O'Connor", "stage": "Stage 2", "daysInCurrentStage": 62,
        "reportedRag": "Amber",
        "latestReviewComment": "Chart-of-accounts mapping across 12 GL codes complete; awaiting Stage 2 engineering capacity sign-off.",
        "overdueReviewsCount": 1, "q1VariancePct": -5.0,
        "committedAnnualBenefitUsd": 6000000, "capexPlanUsd": 2600000, "capexActualUsd": 2510000,
        "investmentUsd": 2600000, "effortMonths": 12, "irrPct": 20.4, "paybackMonths": 23,
        "hasBenefitSignoff": True, "approvalTrackType": "Investment Committee",
        "stageEndDate": "2027-02-28", "confidential": False
    },
    {
        "id": "INIT-MA-01", "code": "PRJ-401", "name": "Project Horizon — Divestiture & Synergy Capture",
        "portfolioId": "PORT-FY26", "workstreamId": "WS-MA", "workstreamName": "M&A Synergy & Value Creation",
        "owner": "Sarah Chen", "stage": "Stage 3", "daysInCurrentStage": 18,
        "reportedRag": "Amber",
        "latestReviewComment": "Confidential TSA exit plan tracking within tolerance; CFO & Investment Committee gate review scheduled.",
        "overdueReviewsCount": 0, "q1VariancePct": -3.0,
        "committedAnnualBenefitUsd": 7000000, "capexPlanUsd": 1500000, "capexActualUsd": 1390000,
        "investmentUsd": 4200000, "effortMonths": 10, "irrPct": 31.5, "paybackMonths": 14,
        "hasBenefitSignoff": True, "approvalTrackType": "Investment Committee",
        "stageEndDate": "2027-03-15", "confidential": True
    },
    {
        "id": "INIT-MA-02", "code": "PRJ-402", "name": "Supplier Contract Renegotiation",
        "portfolioId": "PORT-FY26", "workstreamId": "WS-MA", "workstreamName": "M&A Synergy & Value Creation",
        "owner": "Sarah Chen", "stage": "Stage 4", "daysInCurrentStage": 15,
        "reportedRag": "Green",
        "latestReviewComment": "Contract CTR-409 renewal clauses aligned; SLA penalty recovery on track for Q4 close.",
        "overdueReviewsCount": 0, "q1VariancePct": 1.8,
        "committedAnnualBenefitUsd": 4200000, "capexPlanUsd": 450000, "capexActualUsd": 420000,
        "investmentUsd": 650000, "effortMonths": 4, "irrPct": 29.0, "paybackMonths": 10,
        "hasBenefitSignoff": True, "approvalTrackType": "Fast-Track",
        "stageEndDate": "2027-01-10", "confidential": False
    },
]

gates = [
    {
        "id": "GATE-MKT01-G3", "initiativeId": "INIT-MKT-01", "gateCode": "G3",
        "gateName": "Execution Readiness", "state": "Pending", "submittedAt": "2026-12-01",
        "daysPending": 12, "slaDays": 5,
        "lockedFieldsWhilePending": ["stageEndDate", "committedAnnualBenefitUsd", "approvalTrackType"],
        "approvers": [
            {"approverRole": "Finance", "approverName": "Priya Shah", "mode": "parallel", "order": 1, "status": "Pending"},
            {"approverRole": "Risk", "approverName": "Jordan Lee", "mode": "parallel", "order": 1, "status": "Pending"},
            {"approverRole": "CFO", "approverName": "Claire Bennett", "mode": "sequential", "order": 2, "status": "Pending", "conditionalMinInvestmentUsd": 2000000}
        ],
        "checklist": [
            {"id": "CHK-1", "label": "IRR meets 18% investment hurdle", "autoRule": {"field": "irrPct", "operator": ">=", "threshold": 18}},
            {"id": "CHK-2", "label": "Payback period <= 24 months", "autoRule": {"field": "paybackMonths", "operator": "<=", "threshold": 24}},
            {"id": "CHK-3", "label": "Engineering capacity impact (>3 mo effort)", "conditionalRule": {"field": "effortMonths", "operator": ">", "threshold": 3}, "manualPassed": True},
            {"id": "CHK-4", "label": "Partner legal sign-off uploaded", "manualPassed": False}
        ],
        "notes": [
            {"author": "Sarah Chen", "timestamp": "2026-12-01T15:10:00Z", "text": "Submitted G3 package with updated DACH legal redlines attached."}
        ]
    },
    {
        "id": "GATE-MKT02-G2", "initiativeId": "INIT-MKT-02", "gateCode": "G2",
        "gateName": "Investment Case", "state": "Pending", "submittedAt": "2026-12-12",
        "daysPending": 7, "slaDays": 5,
        "lockedFieldsWhilePending": ["stageEndDate", "committedAnnualBenefitUsd"],
        "approvers": [
            {"approverRole": "Finance", "approverName": "Priya Shah", "mode": "parallel", "order": 1, "status": "Pending"},
            {"approverRole": "PMO", "approverName": "Sarah Chen", "mode": "parallel", "order": 1, "status": "Approved", "decidedAt": "2026-12-14"}
        ],
        "checklist": [
            {"id": "CHK-5", "label": "IRR meets 18% investment hurdle", "autoRule": {"field": "irrPct", "operator": ">=", "threshold": 18}},
            {"id": "CHK-6", "label": "Finance benefit sign-off confirmed", "autoRule": {"field": "hasBenefitSignoff", "operator": "==", "threshold": True}},
            {"id": "CHK-7", "label": "Engineering capacity impact (>3 mo effort)", "conditionalRule": {"field": "effortMonths", "operator": ">", "threshold": 3}, "manualPassed": False}
        ],
        "notes": []
    },
    {
        "id": "GATE-COST03-G3", "initiativeId": "INIT-COST-03", "gateCode": "G3",
        "gateName": "Execution Readiness", "state": "Approved", "submittedAt": "2026-11-10",
        "daysPending": 0, "slaDays": 5,
        "lockedFieldsWhilePending": ["stageEndDate"],
        "approvers": [
            {"approverRole": "Finance", "approverName": "Priya Shah", "mode": "parallel", "order": 1, "status": "Approved", "decidedAt": "2026-11-12"},
            {"approverRole": "PMO", "approverName": "Sarah Chen", "mode": "parallel", "order": 1, "status": "Approved", "decidedAt": "2026-11-12"}
        ],
        "checklist": [
            {"id": "CHK-8", "label": "IRR meets 18% investment hurdle", "autoRule": {"field": "irrPct", "operator": ">=", "threshold": 18}},
            {"id": "CHK-9", "label": "Payback period <= 24 months", "autoRule": {"field": "paybackMonths", "operator": "<=", "threshold": 24}}
        ],
        "notes": [
            {"author": "Priya Shah", "timestamp": "2026-11-12T10:00:00Z", "text": "Approved cleanly; IRR 24.5% and payback 16m auto-verified."}
        ]
    },
    {
        "id": "GATE-MA01-G3", "initiativeId": "INIT-MA-01", "gateCode": "G3",
        "gateName": "Execution Readiness", "state": "Pending", "submittedAt": "2026-12-18",
        "daysPending": 4, "slaDays": 5,
        "lockedFieldsWhilePending": ["stageEndDate", "committedAnnualBenefitUsd", "approvalTrackType"],
        "approvers": [
            {"approverRole": "Finance", "approverName": "Priya Shah", "mode": "parallel", "order": 1, "status": "Approved", "decidedAt": "2026-12-19"},
            {"approverRole": "CFO", "approverName": "Claire Bennett", "mode": "sequential", "order": 2, "status": "Pending", "conditionalMinInvestmentUsd": 2000000}
        ],
        "checklist": [
            {"id": "CHK-10", "label": "IRR meets 18% investment hurdle", "autoRule": {"field": "irrPct", "operator": ">=", "threshold": 18}},
            {"id": "CHK-11", "label": "Payback period <= 24 months", "autoRule": {"field": "paybackMonths", "operator": "<=", "threshold": 24}}
        ],
        "notes": []
    }
]

tasks = [
    {
        "id": "TSK-01", "initiativeId": "INIT-INFRA-01", "name": "Route Survey & Permits",
        "owner": "Liam O'Connor", "startDay": 10, "durationDays": 14, "progressPct": 100, "status": "Closed",
        "lagDays": 0, "pinned": False, "autoSchedule": True,
        "baselines": [
            {"baselineId": "BL-1", "label": "Oct 21 Sign-Off", "signedOffDate": "2026-10-21", "startDay": 10, "durationDays": 14},
            {"baselineId": "BL-2", "label": "Nov 15 Re-Plan", "signedOffDate": "2026-11-15", "startDay": 10, "durationDays": 14}
        ]
    },
    {
        "id": "TSK-02", "initiativeId": "INIT-INFRA-01", "name": "Platform Architecture",
        "owner": "Alex Rivera", "startDay": 24, "durationDays": 18, "progressPct": 85, "status": "In Progress",
        "predecessorId": "TSK-01", "lagDays": 0, "pinned": False, "autoSchedule": True,
        "baselines": [
            {"baselineId": "BL-1", "label": "Oct 21 Sign-Off", "signedOffDate": "2026-10-21", "startDay": 24, "durationDays": 18},
            {"baselineId": "BL-2", "label": "Nov 15 Re-Plan", "signedOffDate": "2026-11-15", "startDay": 24, "durationDays": 18}
        ]
    },
    {
        "id": "TSK-03", "initiativeId": "INIT-INFRA-01", "name": "Core Feature Build",
        "owner": "Alex Rivera", "startDay": 44, "durationDays": 21, "progressPct": 45, "status": "In Progress",
        "predecessorId": "TSK-02", "lagDays": 2, "pinned": False, "autoSchedule": True,
        "baselines": [
            {"baselineId": "BL-1", "label": "Oct 21 Sign-Off", "signedOffDate": "2026-10-21", "startDay": 44, "durationDays": 21},
            {"baselineId": "BL-2", "label": "Nov 15 Re-Plan", "signedOffDate": "2026-11-15", "startDay": 44, "durationDays": 21}
        ]
    },
    {
        "id": "TSK-04", "initiativeId": "INIT-INFRA-01", "name": "Trenching & Fit-Out",
        "owner": "Liam O'Connor", "startDay": 79, "durationDays": 20, "progressPct": 25, "status": "Blocked",
        "predecessorId": "TSK-03", "lagDays": 0, "pinned": False, "autoSchedule": True,
        "slipSensitivityUsd": -620000, "slipThresholdDay": 72,
        "baselines": [
            {"baselineId": "BL-1", "label": "Oct 21 Sign-Off", "signedOffDate": "2026-10-21", "startDay": 65, "durationDays": 20},
            {"baselineId": "BL-2", "label": "Nov 15 Re-Plan", "signedOffDate": "2026-11-15", "startDay": 72, "durationDays": 20},
            {"baselineId": "BL-3", "label": "Dec 10 Revised", "signedOffDate": "2026-12-10", "startDay": 79, "durationDays": 20}
        ]
    },
    {
        "id": "TSK-05", "initiativeId": "INIT-INFRA-01", "name": "Platform Go-Live (Pinned Milestone)",
        "owner": "Liam O'Connor", "startDay": 105, "durationDays": 1, "progressPct": 0, "status": "Open",
        "predecessorId": "TSK-04", "lagDays": 0, "pinned": True, "autoSchedule": True,
        "baselines": [
            {"baselineId": "BL-1", "label": "Oct 21 Sign-Off", "signedOffDate": "2026-10-21", "startDay": 105, "durationDays": 1}
        ]
    },
    {
        "id": "TSK-06", "initiativeId": "INIT-COST-01", "name": "Supplier Fit-Out & Stock Move",
        "owner": "David Park", "startDay": 68, "durationDays": 21, "progressPct": 40, "status": "Blocked",
        "lagDays": 0, "pinned": False, "autoSchedule": True,
        "slipSensitivityUsd": -620000, "slipThresholdDay": 54,
        "baselines": [
            {"baselineId": "BL-1", "label": "Oct 21 Sign-Off", "signedOffDate": "2026-10-21", "startDay": 26, "durationDays": 21},
            {"baselineId": "BL-2", "label": "Nov 15 Re-Plan", "signedOffDate": "2026-11-15", "startDay": 54, "durationDays": 21}
        ]
    },
    {
        "id": "TSK-07", "initiativeId": "INIT-COST-01", "name": "Rebate Verification Close",
        "owner": "Hannah Brooks", "startDay": 91, "durationDays": 10, "progressPct": 10, "status": "Open",
        "predecessorId": "TSK-06", "lagDays": 2, "pinned": False, "autoSchedule": True,
        "baselines": [
            {"baselineId": "BL-1", "label": "Oct 21 Sign-Off", "signedOffDate": "2026-10-21", "startDay": 49, "durationDays": 10}
        ]
    },
    {
        "id": "TSK-08", "initiativeId": "INIT-MKT-01", "name": "DACH Partner Legal Onboarding",
        "owner": "Sarah Chen", "startDay": 48, "durationDays": 20, "progressPct": 50, "status": "Blocked",
        "lagDays": 0, "pinned": False, "autoSchedule": True,
        "slipSensitivityUsd": -850000, "slipThresholdDay": 34,
        "baselines": [
            {"baselineId": "BL-1", "label": "Oct 21 Sign-Off", "signedOffDate": "2026-10-21", "startDay": 27, "durationDays": 20}
        ]
    }
]

risks_and_issues = [
    {
        "id": "RSK-01", "initiativeId": "INIT-MKT-01", "kind": "Risk",
        "title": "DACH Partner Legal Sign-Off Delay",
        "description": "Local data-residency addendum still under external counsel review, delaying partner go-live by 3 weeks.",
        "owner": "Sarah Chen", "likelihood": 5, "impact": 4, "score": 20, "status": "Open"
    },
    {
        "id": "RSK-02", "initiativeId": "INIT-COST-01", "kind": "Risk",
        "title": "Warehouse Fit-Out Slip Erodes $400K Savings Headroom",
        "description": "If fit-out slips another 2 weeks, $620K of FY26 savings slips into FY27, breaching the $12.0M target.",
        "owner": "David Park", "likelihood": 4, "impact": 4, "score": 16, "status": "Open"
    },
    {
        "id": "RSK-03", "initiativeId": "INIT-INFRA-01", "kind": "Risk",
        "title": "Municipal Trenching Permit Contention",
        "description": "Utility corridor permit queue pushed Trenching & Fit-Out 14 days past baseline BL-1.",
        "owner": "Liam O'Connor", "likelihood": 4, "impact": 3, "score": 12, "status": "Mitigating"
    },
    {
        "id": "ISS-01", "initiativeId": "INIT-MKT-02", "kind": "Issue",
        "title": "Unlogged Scope Removal on Checkout Migration",
        "description": "Scope trimmed without change-control gate approval, contradicting committed Q1 Digital Channels OKR.",
        "owner": "Elena Rostova", "likelihood": 5, "impact": 4, "score": 20, "status": "Open"
    }
]

custom_objects = [
    {
        "id": "CTR-409", "objectType": "Contract", "name": "Nordic Logistics Master Supply Agreement",
        "attributes": {"customer": "Nordic Logistics GmbH", "annualValueUsd": 4800000, "renewalQuarter": "Q1 FY27", "clauseRisk": "Volume commitment breach if fit-out slips"},
        "linkedInitiativeIds": ["INIT-COST-01", "INIT-MA-02"],
        "atRiskThisQuarter": True
    },
    {
        "id": "CTR-512", "objectType": "Contract", "name": "DACH Reseller Distribution Agreement",
        "attributes": {"customer": "Rheinland Partners AG", "annualValueUsd": 6200000, "renewalQuarter": "Q1 FY27", "clauseRisk": "Launch SLA tied to G3 Execution Readiness"},
        "linkedInitiativeIds": ["INIT-MKT-01"],
        "atRiskThisQuarter": True
    },
    {
        "id": "PLT-TOR-01", "objectType": "Plant", "name": "Toronto North Assembly Facility",
        "attributes": {"region": "North America", "utilizationPct": 88, "automationWave": 2},
        "linkedInitiativeIds": ["INIT-COST-03", "INIT-INFRA-01"],
        "atRiskThisQuarter": False
    },
    {
        "id": "BEN-901", "objectType": "Benefit", "name": "FY26 Consolidated Procurement EBITDA Lever",
        "attributes": {"type": "Cost Reduction", "expectedValueUsd": 12400000, "realizationDate": "2026-12-31", "confidence": "Medium"},
        "linkedInitiativeIds": ["INIT-COST-01"],
        "atRiskThisQuarter": True
    }
]

playbook = [
    {
        "id": "PB-G1", "title": "Gate 1 — Strategic Alignment & Intake", "section": "Stage Gate Governance", "gateCode": "G1",
        "content": "Gate 1 validates that a proposed initiative links to a parent strategic objective, names an executive sponsor, and includes an initial benefit hypothesis before scoping begins."
    },
    {
        "id": "PB-G2", "title": "Gate 2 — Investment Case Review Scope", "section": "Stage Gate Governance", "gateCode": "G2",
        "content": "Gate 2 examines the complete business case: IRR must be at least 18%, payback period must be 24 months or less, Finance must confirm benefit baseline sign-off, and initiatives exceeding 3 months of effort require an engineering capacity impact review. Investments of $2M or more route sequentially to the CFO after parallel Finance and PMO review."
    },
    {
        "id": "PB-G3", "title": "Gate 3 — Execution Readiness & Field Locking", "section": "Stage Gate Governance", "gateCode": "G3",
        "content": "Gate 3 verifies workplan baselines, legal and partner sign-offs, and risk mitigation plans before capital release. Finance and Risk review in parallel within a 5-day SLA. While Gate 3 is pending approval, stageEndDate, committedAnnualBenefitUsd, and approvalTrackType are locked read-only so no values change mid-decision."
    },
    {
        "id": "PB-G4", "title": "Gate 4 — Benefits Realization & Closure Eligibility", "section": "Stage Gate Governance", "gateCode": "G4",
        "content": "An initiative is eligible to submit for Gate 4 closure only when all critical tasks are closed, realized KPI actuals are owner-confirmed and mapped to valid General Ledger (GL) codes, and Finance has locked the final benefit period."
    },
    {
        "id": "PB-RAG", "title": "RAG Status Contradiction & Review Cadence Policy", "section": "Execution Governance",
        "content": "Project leads must submit weekly RAG health reviews. A Green rating is invalid whenever Q1 KPI variance is worse than -15%, two or more RAG reviews are overdue, a stage gate exceeds its 5-day SLA, or review commentary cites unlogged scope cuts or stalled dependencies."
    },
    {
        "id": "PB-KPI", "title": "KPI Locking, GL-Code Tracing & Confidence Scoring", "section": "Benefits Realization",
        "content": "KPI values move through Draft, Approved, and Locked states. Closed monthly actuals are time-locked read-only, and approved business-case targets stage-lock at Gate 2. Every financial benefit must trace to a General Ledger (GL) code and carry a risk-adjusted confidence score for P&L reporting."
    },
    {
        "id": "PB-MCP", "title": "Harmony AI Zero-Data-Exposure & Governed MCP Policy", "section": "AI Governance & Security",
        "content": "Customer row data never passes through the AI model during reporting queries: Harmony writes the SQL or visualization recipe from schema metadata only, and Conductor's engine executes it under the caller's RBAC and row-level security permissions. External AI assistants over MCP (Claude, ChatGPT, Microsoft Copilot) inherit caller permissions, queue all flash reports strictly as DRAFT, and require human confirmation before triggering approval nudges or bulk mutations."
    },
    {
        "id": "PB-TIMELINE", "title": "Baseline Snapshots, Auto-Scheduling & Task Pinning", "section": "Workplan Management",
        "content": "Teams may save up to three named baseline snapshots to compare schedule slip against signed-off plans. Moving a predecessor task automatically shifts linked successors while preserving duration and lag days, except pinned milestones which never move automatically."
    },
    {
        "id": "PB-RISK", "title": "Risk Scoring & Risk-to-Issue Conversion Standard", "section": "RAID Governance",
        "content": "Risk score equals likelihood multiplied by impact (1 to 25 scale). Scores of 20 or higher require Steering Committee escalation. When a risk materializes, owners convert it to an Issue in one step, retiring the source risk while preserving a permanent back-link."
    },
    {
        "id": "PB-RBAC", "title": "Role-Based Access Control & Field Permissions", "section": "Access & Security",
        "content": "Conductor enforces single-tenant isolation, row-level security per workstream and confidential flag, and role-based field permissions. Only Admins may edit approvalTrackType; Project Owners and Workstream Leads see it locked read-only. External partners cannot view confidential M&A initiatives or GL P&L margins and cannot execute MCP write actions."
    }
]

def build_access(persona_id):
    m = {}
    for init in initiatives:
        iid = init["id"]
        ws = init["workstreamId"]
        conf = init["confidential"]
        if persona_id == "director":
            m[iid] = {"accessLevel": "Editor", "source": "Global role: Program Director (Admin)"}
        elif persona_id == "workstream_lead":
            if not conf and ws in ("WS-COST", "WS-INFRA"):
                m[iid] = {"accessLevel": "Editor" if ws == "WS-COST" else "Viewer", "source": "Workstream group: Cost Optimization & shared Infrastructure dependency"}
            else:
                m[iid] = {"accessLevel": "Denied", "source": "Excluded by row-level security (confidential or outside workstream scope)"}
        elif persona_id == "finance_lead":
            m[iid] = {"accessLevel": "Approver", "source": "Global Finance Approver role + GL Reporting Portal access"}
        else:
            if iid in ("INIT-COST-03", "INIT-INFRA-01"):
                m[iid] = {"accessLevel": "Viewer", "source": "Explicit vendor assignment on implementation workplan"}
            else:
                m[iid] = {"accessLevel": "Denied", "source": "Restricted external partner workspace (no confidential or cross-portfolio access)"}
    return m

personas = {
    "director": {
        "id": "director", "name": "Sarah Chen", "title": "Program Director (Admin)",
        "role": "Admin", "allowedWorkstreams": ["WS-MKT", "WS-COST", "WS-INFRA", "WS-MA"],
        "explicitInitiativeIds": [i["id"] for i in initiatives],
        "canViewConfidential": True, "canViewGlDetails": True, "canEditAdminFields": True,
        "canApproveGates": ["PMO", "Finance", "Risk", "CFO"],
        "canPublishFlashReports": True, "canConfirmMcpWrites": True,
        "accessProvenance": build_access("director")
    },
    "workstream_lead": {
        "id": "workstream_lead", "name": "David Park", "title": "Workstream Lead — Cost Optimization",
        "role": "WorkstreamLead", "allowedWorkstreams": ["WS-COST", "WS-INFRA"],
        "explicitInitiativeIds": [],
        "canViewConfidential": False, "canViewGlDetails": True, "canEditAdminFields": False,
        "canApproveGates": [],
        "canPublishFlashReports": False, "canConfirmMcpWrites": True,
        "accessProvenance": build_access("workstream_lead")
    },
    "finance_lead": {
        "id": "finance_lead", "name": "Priya Shah", "title": "Finance Lead (GL & Gate Approver)",
        "role": "FinanceApprover", "allowedWorkstreams": ["WS-MKT", "WS-COST", "WS-INFRA", "WS-MA"],
        "explicitInitiativeIds": [i["id"] for i in initiatives],
        "canViewConfidential": True, "canViewGlDetails": True, "canEditAdminFields": False,
        "canApproveGates": ["Finance"],
        "canPublishFlashReports": False, "canConfirmMcpWrites": True,
        "accessProvenance": build_access("finance_lead")
    },
    "external_vendor": {
        "id": "external_vendor", "name": "Alex Rivera", "title": "External Implementation Partner",
        "role": "ExternalPartner", "allowedWorkstreams": [],
        "explicitInitiativeIds": ["INIT-COST-03", "INIT-INFRA-01"],
        "canViewConfidential": False, "canViewGlDetails": False, "canEditAdminFields": False,
        "canApproveGates": [],
        "canPublishFlashReports": False, "canConfirmMcpWrites": False,
        "accessProvenance": build_access("external_vendor")
    }
}

fixture = {
    "asOfDate": "2026-12-22",
    "portfolioName": "Transformation FY26",
    "savingsTargetUsd": 12000000,
    "personas": personas,
    "initiatives": initiatives,
    "kpis": kpis,
    "gates": gates,
    "tasks": tasks,
    "risksAndIssues": risks_and_issues,
    "customObjects": custom_objects,
    "playbook": playbook,
    "flashReports": [],
    "auditLog": [
        {
            "id": "AUD-0001", "timestamp": "2026-12-22T08:00:00Z", "actor": "director",
            "actorName": "Sarah Chen", "channel": "ConductorUI", "action": "governance_scan",
            "targetId": "PORT-FY26", "outcome": "ALLOWED",
            "detail": "Scheduled Monday 07:00 governance digest & Harmony execution-drift scan completed."
        }
    ]
}

if __name__ == "__main__":
    out_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "portfolio_fixture.json")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(fixture, f, indent=2)
    print(f"Verified fixture: {len(kpis)} KPIs, {len(gl_set)} GL codes, plan=${plan_sum:,}, realized=${real_sum:,}, risk_adj=${risk_sum:,}")
