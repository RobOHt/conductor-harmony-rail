import React from 'react';
import {
  Inbox,
  Database,
  Terminal,
  Calendar,
  ShieldCheck,
  RotateCcw,
} from 'lucide-react';
import type { Persona, PersonaId, TerminologyMode } from '../engine/types';
import { getTerminologyLabel } from '../engine/index';

export type NavTab = 'inbox' | 'recipe' | 'mcp' | 'timeline' | 'eval';

interface TopBarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  personaId: PersonaId;
  personas: Record<PersonaId, Persona>;
  onChangePersona: (id: PersonaId) => void;
  terminologyMode: TerminologyMode;
  onChangeTerminology: (mode: TerminologyMode) => void;
  onResetState: () => void;
  driftAlertCount: number;
}

const PERSONA_ORDER: PersonaId[] = [
  'director',
  'workstream_lead',
  'finance_lead',
  'external_vendor',
];

const PERSONA_SHORT_LABELS: Record<PersonaId, string> = {
  director: 'Sarah Chen · Program Director',
  workstream_lead: 'David Park · Workstream Lead',
  finance_lead: 'Priya Shah · Finance Lead',
  external_vendor: 'Alex Rivera · External Partner',
};

const ROLE_BADGE_MAP: Record<Persona['role'], { label: string; cls: string }> = {
  Admin: { label: 'Admin', cls: 'admin' },
  WorkstreamLead: { label: 'Workstream', cls: 'workstream' },
  FinanceApprover: { label: 'Finance', cls: 'finance' },
  ExternalPartner: { label: 'External', cls: 'external' },
};

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  personaId,
  personas,
  onChangePersona,
  terminologyMode,
  onChangeTerminology,
  onResetState,
  driftAlertCount,
}) => {
  const activePersona = personas[personaId];
  const roleBadge = ROLE_BADGE_MAP[activePersona.role];
  const termHint = `${getTerminologyLabel(terminologyMode, 'portfolio')} / ${getTerminologyLabel(
    terminologyMode,
    'project'
  )}`;

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'inbox',
      label: 'Your Inbox',
      icon: <Inbox size={14} />,
      badge: driftAlertCount,
    },
    {
      id: 'recipe',
      label: 'Recipe & RBAC',
      icon: <Database size={14} />,
    },
    {
      id: 'mcp',
      label: 'MCP Inspector',
      icon: <Terminal size={14} />,
    },
    {
      id: 'timeline',
      label: 'Timeline & Gates',
      icon: <Calendar size={14} />,
    },
    {
      id: 'eval',
      label: 'Eval & Notes',
      icon: <ShieldCheck size={14} />,
    },
  ];

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 12C4 7.58172 7.58172 4 12 4C14.7 4 17.08 5.34 18.52 7.39"
                stroke="#54D3C3"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M20 12C20 16.4183 16.4183 20 12 20C9.3 20 6.92 18.66 5.48 16.61"
                stroke="#A78BFA"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <circle cx="12" cy="12" r="3" fill="#54D3C3" />
            </svg>
          </div>
          <div className="brand-text">
            <span className="brand-title">
              CONDUCTOR <span className="brand-dot">·</span> HARMONY RAIL
            </span>
            <span className="brand-sub">Unofficial sandbox · sample data</span>
          </div>
        </div>

        <nav className="topnav" aria-label="Primary navigation">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`nav-tab-${item.id}`}
              className={`nav-pill ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => onSelectTab(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="nav-badge">{item.badge}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="topbar-controls">
          <div
            className="term-toggle"
            data-testid="terminology-toggle"
            title={`Active terminology: ${termHint}`}
          >
            <button
              type="button"
              data-testid="terminology-epmo"
              className={`term-btn ${terminologyMode === 'epmo' ? 'active' : ''}`}
              onClick={() => onChangeTerminology('epmo')}
            >
              EPMO
            </button>
            <button
              type="button"
              data-testid="terminology-pe"
              className={`term-btn ${terminologyMode === 'pe' ? 'active' : ''}`}
              onClick={() => onChangeTerminology('pe')}
            >
              PE Mode
            </button>
          </div>

          <div className="persona-box" title={`Active RBAC role: ${activePersona.title}`}>
            <span className={`role-chip ${roleBadge.cls}`}>{roleBadge.label}</span>
            <select
              aria-label="Switch active RBAC persona"
              data-testid="persona-switcher"
              className="persona-select"
              value={personaId}
              onChange={(e) => onChangePersona(e.target.value as PersonaId)}
            >
              {PERSONA_ORDER.map((id) => (
                <option key={id} value={id}>
                  {PERSONA_SHORT_LABELS[id]}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            data-testid="reset-state-btn"
            className="reset-btn"
            onClick={onResetState}
            title="Reset portfolio state to initial Dec 22, 2026 baseline"
          >
            <RotateCcw size={13} />
            <span className="reset-label">Reset</span>
          </button>
        </div>
      </div>
    </header>
  );
};
