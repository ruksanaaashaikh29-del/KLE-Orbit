/**
 * v4.0 Simulated Role-Functionality Monitoring, Analytics & Issue Tracking Fixtures.
 * Strictly prototype-only sample data — NOT production telemetry or real database errors.
 */

export type MonitoredRoleKey = 'PRINCIPAL' | 'PROFESSORS' | 'STUDENTS';

export type OperationalStatus =
  | 'Working'
  | 'Issue Detected'
  | 'Unavailable'
  | 'Not Yet Connected'
  | 'No Recent Activity';

export interface RoleFunctionStatusRow {
  id: string;
  functionality: string;
  status: OperationalStatus;
  evidenceNote: string;
}

export interface MonitoringIssueRecord {
  issueId: string;
  affectedRole: 'Main Admin' | 'Principal' | 'Professor' | 'Student' | 'System';
  affectedFunctionality: string;
  description: string;
  occurredAt: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'NOT_CONNECTED';
  isSimulated: true;
}

export const SIMULATED_ANALYTICS_BREAKDOWN = {
  technicalEventsSample: 4,
  culturalEventsSample: 3,
  totalEventRegistrationsSample: 46, // Registrations ONLY — NOT attendance
  technicalRegistrationsSample: 29,
  culturalRegistrationsSample: 17,
  totalPlacementDrivesSample: 3,
  mostViewedEventsStatus: 'Not available — view tracking not connected',
} as const;

export const SIMULATED_MONITORING_ISSUES: readonly MonitoringIssueRecord[] = [
  {
    issueId: 'iss-sim-001',
    affectedRole: 'Student',
    affectedFunctionality: 'Login / Authentication',
    description: 'Repeated invalid password attempts detected for a deactivated demo student account.',
    occurredAt: '2026-12-26T09:15:00.000Z',
    severity: 'MEDIUM',
    status: 'OPEN',
    isSimulated: true,
  },
  {
    issueId: 'iss-sim-002',
    affectedRole: 'Principal',
    affectedFunctionality: 'Account Activation',
    description: 'Sample expired Principal activation credential check rejected during onboarding demo.',
    occurredAt: '2026-12-25T16:40:00.000Z',
    severity: 'LOW',
    status: 'RESOLVED',
    isSimulated: true,
  },
  {
    issueId: 'iss-sim-003',
    affectedRole: 'Professor',
    affectedFunctionality: 'Event Creation / Update',
    description: 'Sample event draft saved with missing venue field; validation blocked submission.',
    occurredAt: '2026-12-26T11:20:00.000Z',
    severity: 'LOW',
    status: 'OPEN',
    isSimulated: true,
  },
  {
    issueId: 'iss-sim-004',
    affectedRole: 'Professor',
    affectedFunctionality: 'Placement Information',
    description: 'Sample placement update rejected because consent flag was missing for named outcome.',
    occurredAt: '2026-12-26T13:05:00.000Z',
    severity: 'MEDIUM',
    status: 'IN_PROGRESS',
    isSimulated: true,
  },
  {
    issueId: 'iss-sim-005',
    affectedRole: 'Student',
    affectedFunctionality: 'Event Registration',
    description: 'Duplicate active event registration attempt blocked cleanly (sample demo event).',
    occurredAt: '2026-12-26T14:50:00.000Z',
    severity: 'LOW',
    status: 'RESOLVED',
    isSimulated: true,
  },
  {
    issueId: 'iss-sim-006',
    affectedRole: 'Professor',
    affectedFunctionality: 'Permissions / Access Control',
    description: 'Blocked attempt to permanently delete a student account (Principal-only action).',
    occurredAt: '2026-12-26T15:10:00.000Z',
    severity: 'HIGH',
    status: 'OPEN',
    isSimulated: true,
  },
  {
    issueId: 'iss-sim-007',
    affectedRole: 'Student',
    affectedFunctionality: 'AI Features',
    description: 'AI Event Assistance refused unauthenticated personal registration-status lookup.',
    occurredAt: '2026-12-26T16:00:00.000Z',
    severity: 'LOW',
    status: 'OPEN',
    isSimulated: true,
  },
  {
    issueId: 'iss-sim-008',
    affectedRole: 'System',
    affectedFunctionality: 'Database / Application',
    description: 'Persistent database connection deferred — running in-memory mock prototype only.',
    occurredAt: '2026-12-27T00:00:00.000Z',
    severity: 'LOW',
    status: 'NOT_CONNECTED',
    isSimulated: true,
  },
];

export function buildRoleMonitoringRows(params: {
  role: MonitoredRoleKey;
  pendingInvites: number;
  deactivatedStudents: number;
  issues: readonly MonitoringIssueRecord[];
}): RoleFunctionStatusRow[] {
  const openFor = (roleName: MonitoringIssueRecord['affectedRole']) =>
    params.issues.filter(
      (i) => i.affectedRole === roleName && (i.status === 'OPEN' || i.status === 'IN_PROGRESS'),
    ).length;

  if (params.role === 'PRINCIPAL') {
    const openCount = openFor('Principal');
    return [
      {
        id: 'prin-act',
        functionality: 'Account activation status',
        status: 'Working',
        evidenceNote: 'Mock activation credential flow verified in prototype tests.',
      },
      {
        id: 'prin-inv',
        functionality: 'Professor invitation functionality',
        status: params.pendingInvites >= 0 ? 'Working' : 'No Recent Activity',
        evidenceNote: `${params.pendingInvites} unused single-use invitation(s) currently tracked (mock).`,
      },
      {
        id: 'prin-stu',
        functionality: 'Student account-management functionality',
        status: 'Working',
        evidenceNote: 'View, update, deactivate, and Principal-only permanent delete active in mock mode.',
      },
      {
        id: 'prin-err',
        functionality: 'Errors and failed operations',
        status: openCount > 0 ? 'Issue Detected' : 'No Recent Activity',
        evidenceNote: `${openCount} unresolved Principal-related simulated issue(s).`,
      },
    ];
  }

  if (params.role === 'PROFESSORS') {
    const openCount = openFor('Professor');
    return [
      {
        id: 'prof-evt',
        functionality: 'Event creation / editing',
        status: openCount > 0 ? 'Issue Detected' : 'Working',
        evidenceNote: 'Separate from publishing approval; draft/review workflow active in mock mode.',
      },
      {
        id: 'prof-plc',
        functionality: 'Placement information management',
        status: 'Issue Detected',
        evidenceNote: '1 simulated consent-validation warning logged; edit access active.',
      },
      {
        id: 'prof-stu',
        functionality: 'Student account-management functionality',
        status: 'Working',
        evidenceNote: 'View, update, and deactivate permitted; permanent delete blocked (403).',
      },
      {
        id: 'prof-err',
        functionality: 'Errors and failed operations',
        status: openCount > 0 ? 'Issue Detected' : 'No Recent Activity',
        evidenceNote: `${openCount} unresolved Professor-related simulated issue(s).`,
      },
    ];
  }

  const openCount = openFor('Student');
  return [
    {
      id: 'stu-auth',
      functionality: 'Account registration and login',
      status: params.deactivatedStudents > 0 ? 'Working' : 'No Recent Activity',
      evidenceNote: `Unique registration number check active; ${params.deactivatedStudents} deactivated demo account(s) blocked from login.`,
    },
    {
      id: 'stu-evt',
      functionality: 'Event discovery and registration',
      status: 'Working',
      evidenceNote: 'Separate event-registration records linked to single student account (not attendance).',
    },
    {
      id: 'stu-status',
      functionality: 'Registration status',
      status: 'Working',
      evidenceNote: 'Statuses supported: Pending, Selected, Not Selected, Cancelled.',
    },
    {
      id: 'stu-err',
      functionality: 'Access and functionality errors',
      status: openCount > 0 ? 'Issue Detected' : 'No Recent Activity',
      evidenceNote: `${openCount} unresolved Student-related simulated issue(s).`,
    },
  ];
}
