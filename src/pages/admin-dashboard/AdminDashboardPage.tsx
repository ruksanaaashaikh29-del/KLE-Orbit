import {
  Activity,
  AlertTriangle,
  BarChart3,
  ClipboardList,
  KeyRound,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  fetchAdminAnalyticsApi,
  fetchAdminAuditLogsApi,
  fetchAdminErrorLogsApi,
  fetchAdminInvitationsApi,
  fetchAdminMonitoringApi,
  fetchAdminOverviewApi,
  fetchAdminSettingsApi,
  fetchAdminUsersApi,
  issuePrincipalActivationApi,
  updateAdminSettingsApi,
  updateAdminUserApi,
  type AdminAnalyticsResponse,
  type AdminMonitoringResponse,
  type AdminOverviewResponse,
  type AuditLogDto,
  type ManagedUserDto,
  type PlatformSettingsDto,
  type ProfessorInvitationDto,
  type SimulatedErrorLogDto,
} from '../../modules/governance/api.ts';
import {
  buildRoleMonitoringRows,
  SIMULATED_ANALYTICS_BREAKDOWN,
  SIMULATED_MONITORING_ISSUES,
  type MonitoredRoleKey,
  type MonitoringIssueRecord,
  type OperationalStatus,
} from '../../modules/governance/v4MonitoringFixtures.ts';
import { ApiClientError } from '../../shared/api/client.ts';
import { AccountStatus } from '../../shared/types/index.ts';
import {
  AlertBanner,
  Button,
  Card,
  CardTitle,
  CheckboxField,
  Dialog,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  ResponsiveGrid,
  SectionHeader,
  SelectField,
  TextInput,
} from '../../shared/ui/index.ts';

type AdminTab =
  | 'OVERVIEW'
  | 'USERS'
  | 'ROLES'
  | 'ANALYTICS'
  | 'MONITORING'
  | 'ERRORS'
  | 'AUDIT'
  | 'SETTINGS';

const TABS: ReadonlyArray<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'OVERVIEW', label: 'Overview', icon: LayoutDashboard },
  { id: 'USERS', label: 'User Management', icon: Users },
  { id: 'ROLES', label: 'Role Management', icon: ShieldCheck },
  { id: 'ANALYTICS', label: 'Analytics', icon: BarChart3 },
  { id: 'MONITORING', label: 'System Monitoring', icon: Activity },
  { id: 'ERRORS', label: 'Error Logs', icon: AlertTriangle },
  { id: 'AUDIT', label: 'Activity / Audit Logs', icon: ClipboardList },
  { id: 'SETTINGS', label: 'Platform Settings', icon: Settings },
];

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

export function AdminDashboardPage() {
  const [tab, setTab] = useState<AdminTab>('OVERVIEW');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [users, setUsers] = useState<ManagedUserDto[]>([]);
  const [invitations, setInvitations] = useState<ProfessorInvitationDto[]>([]);
  const [analytics, setAnalytics] = useState<AdminAnalyticsResponse | null>(null);
  const [monitoring, setMonitoring] = useState<AdminMonitoringResponse | null>(null);
  const [errorLogs, setErrorLogs] = useState<{ notice: string; logs: SimulatedErrorLogDto[] }>({
    notice: '',
    logs: [],
  });
  const [auditLogs, setAuditLogs] = useState<AuditLogDto[]>([]);
  const [settings, setSettings] = useState<PlatformSettingsDto | null>(null);

  // Filters
  const [dateRange, setDateRange] = useState('all');
  const [errorTypeFilter, setErrorTypeFilter] = useState('ALL');
  const [auditActionFilter, setAuditActionFilter] = useState('ALL');
  const [monitoredRole, setMonitoredRole] = useState<MonitoredRoleKey>('PRINCIPAL');
  const [issueRoleFilter, setIssueRoleFilter] = useState('ALL');
  const [issueSeverityFilter, setIssueSeverityFilter] = useState('ALL');
  const [issueStatusFilter, setIssueStatusFilter] = useState('ALL');
  const [issueFuncFilter, setIssueFuncFilter] = useState('ALL');
  const [unresolvedOnly, setUnresolvedOnly] = useState(false);
  const [inspectingIssue, setInspectingIssue] = useState<MonitoringIssueRecord | null>(null);

  // States
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // User edit dialog
  const [editingUser, setEditingUser] = useState<ManagedUserDto | null>(null);
  const [editStatus, setEditStatus] = useState<AccountStatus>(AccountStatus.ACTIVE);
  const [editRolePreset, setEditRolePreset] = useState<'MAIN_ADMIN' | 'PRINCIPAL' | 'PROFESSOR' | 'STUDENT'>('STUDENT');

  // Principal activation issuance dialog
  const [showActDialog, setShowActDialog] = useState(false);
  const [actName, setActName] = useState('');
  const [actEmail, setActEmail] = useState('');
  const [issuedCode, setIssuedCode] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ov, us, inv, an, mon, er, au, st] = await Promise.all([
        fetchAdminOverviewApi(),
        fetchAdminUsersApi(),
        fetchAdminInvitationsApi(),
        fetchAdminAnalyticsApi(dateRange),
        fetchAdminMonitoringApi(),
        fetchAdminErrorLogsApi(errorTypeFilter, dateRange),
        fetchAdminAuditLogsApi(auditActionFilter, dateRange),
        fetchAdminSettingsApi(),
      ]);
      setOverview(ov);
      setUsers(us);
      setInvitations(inv);
      setAnalytics(an);
      setMonitoring(mon);
      setErrorLogs(er);
      setAuditLogs(au);
      setSettings(st);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Main Admin access is required.',
      );
    } finally {
      setLoading(false);
    }
  }, [dateRange, errorTypeFilter, auditActionFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openEditUser = (u: ManagedUserDto) => {
    setEditingUser(u);
    setEditStatus(u.accountStatus);
    const preset =
      u.roleLabel === 'Main Admin'
        ? 'MAIN_ADMIN'
        : u.roleLabel === 'Principal'
          ? 'PRINCIPAL'
          : u.roleLabel === 'Professor'
            ? 'PROFESSOR'
            : 'STUDENT';
    setEditRolePreset(preset);
  };

  const handleSaveUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSaving(true);
    setFeedback(null);
    try {
      await updateAdminUserApi(editingUser.userId, {
        accountStatus: editStatus,
        rolePreset: editRolePreset,
      });
      setFeedback({ tone: 'success', text: `Updated ${editingUser.email}. Active sessions revoked.` });
      setEditingUser(null);
      await loadAll();
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleIssuePrincipalActivation = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await issuePrincipalActivationApi({ fullName: actName, email: actEmail });
      setIssuedCode(res.activationCode);
      setFeedback({ tone: 'success', text: `Issued activation credential for ${actEmail}.` });
      await loadAll();
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Failed to issue credential.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setFeedback(null);
    try {
      const next = await updateAdminSettingsApi({
        collegeName: settings.collegeName,
        allowStudentSignup: settings.allowStudentSignup,
        requirePrincipalApprovalForEvents: settings.requirePrincipalApprovalForEvents,
        requirePrincipalApprovalAfterInviteCode: settings.requirePrincipalApprovalAfterInviteCode,
        invitationExpiryDays: settings.invitationExpiryDays,
        maintenanceNotice: settings.maintenanceNotice,
      });
      setSettings(next);
      setFeedback({ tone: 'success', text: 'Platform settings saved (in-memory mock).' });
      await loadAll();
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Failed to save settings.' });
    } finally {
      setSaving(false);
    }
  };

  const statusBadgeClass = (status: OperationalStatus) => {
    switch (status) {
      case 'Working':
        return 'border-emerald-200 bg-emerald-50 text-emerald-800';
      case 'Issue Detected':
        return 'border-amber-200 bg-amber-50 text-amber-800';
      case 'Unavailable':
        return 'border-red-200 bg-red-50 text-red-800';
      default:
        return 'border-slate-200 bg-slate-100 text-slate-700';
    }
  };

  const roleMonitoringRows = overview
    ? buildRoleMonitoringRows({
        role: monitoredRole,
        pendingInvites: overview.stats.invitationsUnused,
        deactivatedStudents: overview.stats.deactivatedAccounts,
        issues: SIMULATED_MONITORING_ISSUES,
      })
    : [];

  const filteredIssues = SIMULATED_MONITORING_ISSUES.filter((issue) => {
    if (unresolvedOnly && issue.status !== 'OPEN' && issue.status !== 'IN_PROGRESS') return false;
    if (issueRoleFilter !== 'ALL' && issue.affectedRole !== issueRoleFilter) return false;
    if (issueSeverityFilter !== 'ALL' && issue.severity !== issueSeverityFilter) return false;
    if (issueStatusFilter !== 'ALL' && issue.status !== issueStatusFilter) return false;
    if (issueFuncFilter !== 'ALL' && issue.affectedFunctionality !== issueFuncFilter) return false;
    if (dateRange !== 'all') {
      const days = Number.parseInt(dateRange, 10);
      if (Number.isInteger(days) && days > 0) {
        const cutoff = Date.now() - days * 86_400_000;
        const ts = new Date(issue.occurredAt).getTime();
        if (!Number.isNaN(ts) && ts < cutoff) return false;
      }
    }
    return true;
  });

  const mostParticipatedCategory =
    SIMULATED_ANALYTICS_BREAKDOWN.technicalRegistrationsSample >=
    SIMULATED_ANALYTICS_BREAKDOWN.culturalRegistrationsSample
      ? 'Technical'
      : 'Cultural';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Main Admin Dashboard"
        description="Single-college platform administration, role governance, invitation monitoring, simulated system health, and platform settings."
        actions={
          <Button
            variant="accent"
            size="sm"
            leftIcon={<KeyRound className="h-4 w-4" />}
            onClick={() => {
              setIssuedCode(null);
              setShowActDialog(true);
            }}
          >
            Issue Principal Credential
          </Button>
        }
      />

      {loading && <LoadingState label="Loading Main Admin Dashboard..." />}

      {!loading && errorMsg && (
        <ErrorState title="Main Admin access restricted" description={errorMsg} onRetry={() => void loadAll()} />
      )}

      {!loading && !errorMsg && overview && (
        <>
          <AlertBanner
            tone="info"
            title="Prototype mode · Simulated monitoring & demonstration data"
            description="No production database or hosted identity provider is connected yet. Do not store real student personal information in this prototype. Analytics, errors, and health checks reflect simulated prototype monitoring. Permanent student account deletion is restricted to the Principal only."
          />

          {feedback && (
            <AlertBanner
              tone={feedback.tone === 'success' ? 'success' : 'error'}
              title={feedback.tone === 'success' ? 'Done' : 'Error'}
              description={feedback.text}
            />
          )}

          {/* 8 separate dashboard sections */}
          <div className="flex flex-wrap gap-2 border-b border-kle-border-subtle pb-3" role="tablist">
            {TABS.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(id)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                    active
                      ? 'bg-kle-navy text-kle-white'
                      : 'bg-kle-white text-kle-slate border border-kle-border-subtle hover:bg-kle-light-blue hover:text-kle-navy'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {tab === 'OVERVIEW' && (
            <div className="space-y-6">
              <ResponsiveGrid columns={4}>
                <Card padding="md"><p className="text-xs text-kle-muted">Total users</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{overview.stats.totalUsers}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Total students</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{overview.stats.totalStudents}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Total professors</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{overview.stats.totalProfessors}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Active / Deactivated</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{overview.stats.activeAccounts} / {overview.stats.deactivatedAccounts}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Invitations used / total</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{overview.stats.invitationsRedeemed} / {overview.stats.invitationsTotal}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Published / total events</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{overview.stats.publishedEvents} / {overview.stats.totalEvents}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Failed logins (simulated)</p><p className="mt-1 text-2xl font-bold text-kle-orange-text tabular-nums">{overview.stats.failedLogins}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">App errors / failed ops</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{overview.stats.appErrors} / {overview.stats.failedOperations}</p></Card>
              </ResponsiveGrid>

              <SectionHeader title="Invitation usage summary" description="Monitor single-use Professor invitation codes generated by the Principal." />
              <ResponsiveGrid columns={4}>
                <Card padding="md"><p className="text-xs text-kle-muted">Unused</p><p className="mt-1 text-xl font-bold text-emerald-700 tabular-nums">{overview.stats.invitationsUnused}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Redeemed</p><p className="mt-1 text-xl font-bold text-kle-navy tabular-nums">{overview.stats.invitationsRedeemed}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Expired</p><p className="mt-1 text-xl font-bold text-amber-700 tabular-nums">{overview.stats.invitationsExpired}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Revoked</p><p className="mt-1 text-xl font-bold text-slate-600 tabular-nums">{overview.stats.invitationsRevoked}</p></Card>
              </ResponsiveGrid>

              {/* v4.0 Role-based monitoring dropdown (monitoring-only; strictly 3 roles) */}
              <div className="space-y-4 rounded-2xl border border-kle-border-subtle bg-kle-white p-5 shadow-xs">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <SectionHeader
                    title="Role Functionality Monitoring"
                    description="Monitoring-only visibility into role-owned functionality and operational status. Does not impersonate the role or transfer routine Principal/Professor actions to Main Admin."
                  />
                  <div className="w-48">
                    <SelectField
                      label="Monitored role"
                      value={monitoredRole}
                      onChange={(e) => setMonitoredRole(e.target.value as MonitoredRoleKey)}
                      options={[
                        { value: 'PRINCIPAL', label: 'Principal' },
                        { value: 'PROFESSORS', label: 'Professors' },
                        { value: 'STUDENTS', label: 'Students' },
                      ]}
                    />
                  </div>
                </div>
                <div className="overflow-x-auto rounded-lg border border-kle-border-subtle">
                  <table className="w-full min-w-[600px] text-left text-sm">
                    <thead className="bg-kle-soft-grey text-xs font-semibold uppercase tracking-wide text-kle-navy">
                      <tr>
                        <th className="px-4 py-2.5">Functionality</th>
                        <th className="px-4 py-2.5">Operational Status</th>
                        <th className="px-4 py-2.5">Evidence Note (Simulated)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-kle-border-subtle bg-kle-white">
                      {roleMonitoringRows.map((row) => (
                        <tr key={row.id}>
                          <td className="px-4 py-2.5 font-medium text-kle-navy">{row.functionality}</td>
                          <td className="px-4 py-2.5">
                            <span className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${statusBadgeClass(row.status)}`}>
                              {row.status}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-kle-slate">{row.evidenceNote}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'USERS' && (
            <div className="space-y-4">
              <SectionHeader
                title="User Management"
                description="View and manage all accounts. Permanent student deletion is restricted exclusively to the Principal."
              />
              <Card padding="none" className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left text-sm">
                    <thead className="bg-kle-soft-grey text-xs font-semibold uppercase tracking-wide text-kle-navy">
                      <tr>
                        <th className="px-4 py-3">User</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3">ID / Reg No</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-kle-border-subtle bg-kle-white">
                      {users.map((u) => (
                        <tr key={u.userId}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-kle-navy">{u.fullName}</p>
                            <p className="text-xs text-kle-muted">{u.email}</p>
                          </td>
                          <td className="px-4 py-3 text-kle-navy font-medium">{u.roleLabel}</td>
                          <td className="px-4 py-3 font-mono text-xs text-kle-slate">
                            {u.registrationNumber ?? u.staffId ?? '—'}
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded-md border border-kle-border-subtle bg-kle-soft-grey px-2 py-0.5 text-xs font-semibold text-kle-navy">
                              {u.accountStatus}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button variant="outline" size="sm" onClick={() => openEditUser(u)}>
                              Manage Access
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <SectionHeader title="Invitation Log (Read-Only Monitoring)" />
              <Card padding="none" className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="bg-kle-soft-grey text-xs font-semibold uppercase tracking-wide text-kle-navy">
                      <tr>
                        <th className="px-4 py-2.5">Code</th>
                        <th className="px-4 py-2.5">Invited Professor</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5">Issued By</th>
                        <th className="px-4 py-2.5">Expires</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-kle-border-subtle bg-kle-white">
                      {invitations.map((inv) => (
                        <tr key={inv.invitationId}>
                          <td className="px-4 py-2.5 font-mono text-xs font-semibold text-kle-navy">{inv.code}</td>
                          <td className="px-4 py-2.5"><p className="font-medium text-kle-navy">{inv.invitedName}</p><p className="text-xs text-kle-muted">{inv.invitedEmail}</p></td>
                          <td className="px-4 py-2.5 text-xs font-semibold">{inv.status}</td>
                          <td className="px-4 py-2.5 text-xs text-kle-slate">{inv.createdByName}</td>
                          <td className="px-4 py-2.5 text-xs text-kle-slate tabular-nums">{new Date(inv.expiresAt).toLocaleDateString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {tab === 'ROLES' && (
            <div className="space-y-4">
              <SectionHeader
                title="Role Management & Permission Matrix"
                description="Strictly four roles for the single college. Every permission below is enforced on the Express backend."
              />
              <Card padding="none" className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] text-left text-sm">
                    <thead className="bg-kle-soft-grey text-xs font-semibold uppercase tracking-wide text-kle-navy">
                      <tr>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3">Onboarding</th>
                        <th className="px-4 py-3">Users &amp; Roles</th>
                        <th className="px-4 py-3">Student Accounts</th>
                        <th className="px-4 py-3">Events &amp; Placements</th>
                        <th className="px-4 py-3">Monitoring &amp; Settings</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-kle-border-subtle bg-kle-white">
                      {overview.roleMatrix.map((row) => (
                        <tr key={row.roleKey}>
                          <td className="px-4 py-3 font-semibold text-kle-navy">{row.label}</td>
                          <td className="px-4 py-3 text-xs text-kle-slate">{row.onboarding}</td>
                          <td className="px-4 py-3 text-xs text-kle-slate">{row.usersAndRoles}</td>
                          <td className="px-4 py-3 text-xs text-kle-slate">{row.studentManagement}</td>
                          <td className="px-4 py-3 text-xs text-kle-slate">{row.contentAndPlacements}</td>
                          <td className="px-4 py-3 text-xs text-kle-slate">{row.monitoringAndSettings}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {tab === 'ANALYTICS' && analytics && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <SectionHeader
                  title="Website Analytics (Sample Data / Simulated)"
                  description="Registrations are strictly separate from attendance. No attendance metric is reported because no attendance-tracking feature is connected."
                />
                <div className="w-44">
                  <SelectField
                    label="Date range"
                    value={dateRange}
                    onChange={(e) => setDateRange(e.target.value)}
                    options={[
                      { value: 'all', label: 'All time' },
                      { value: '7', label: 'Last 7 days' },
                      { value: '30', label: 'Last 30 days' },
                      { value: '90', label: 'Last 90 days' },
                    ]}
                  />
                </div>
              </div>
              <ResponsiveGrid columns={4}>
                <Card padding="md"><p className="text-xs text-kle-muted">Total registered students</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{analytics.accountsByRole.student}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Total Professors</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{analytics.accountsByRole.professor}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Total Principals</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{analytics.accountsByRole.principal}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Published events</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{analytics.eventActivity.published}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Technical / Cultural events (sim.)</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{SIMULATED_ANALYTICS_BREAKDOWN.technicalEventsSample} / {SIMULATED_ANALYTICS_BREAKDOWN.culturalEventsSample}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Total event registrations (NOT attendance)</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{SIMULATED_ANALYTICS_BREAKDOWN.totalEventRegistrationsSample}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Most participated category (by registrations)</p><p className="mt-1 text-xl font-bold text-kle-orange-text">{mostParticipatedCategory}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Total placement drives (sim.)</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{SIMULATED_ANALYTICS_BREAKDOWN.totalPlacementDrivesSample}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Active / Deactivated accounts</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{analytics.accountsByStatus.active} / {analytics.accountsByStatus.deactivated}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">New accounts (period)</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{analytics.periodSummary.newAccounts}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Invitations redeemed (period)</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{analytics.periodSummary.invitationsRedeemed}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Daily visits (simulated)</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{analytics.simulatedUsage.dailyVisitsMock}</p></Card>
              </ResponsiveGrid>
              <AlertBanner
                tone="info"
                title="Most viewed events"
                description={SIMULATED_ANALYTICS_BREAKDOWN.mostViewedEventsStatus}
              />

              {/* Visual Charts (Sample Data / Simulated — accessible CSS bars, zero attendance metrics) */}
              <ResponsiveGrid columns={3}>
                <Card padding="md" className="space-y-3">
                  <CardTitle as="h3" className="text-sm">Accounts by Role (Sample)</CardTitle>
                  {[
                    { label: 'Students', value: analytics.accountsByRole.student, color: 'bg-kle-navy' },
                    { label: 'Professors', value: analytics.accountsByRole.professor, color: 'bg-sky-600' },
                    { label: 'Principals', value: analytics.accountsByRole.principal, color: 'bg-kle-orange' },
                    { label: 'Main Admin', value: analytics.accountsByRole.mainAdmin, color: 'bg-slate-600' },
                  ].map((item) => {
                    const max = Math.max(
                      1,
                      analytics.accountsByRole.student,
                      analytics.accountsByRole.professor,
                      analytics.accountsByRole.principal,
                      analytics.accountsByRole.mainAdmin,
                    );
                    const pct = Math.round((item.value / max) * 100);
                    return (
                      <div key={item.label} className="space-y-1">
                        <div className="flex justify-between text-xs text-kle-slate">
                          <span>{item.label}</span>
                          <span className="font-semibold tabular-nums">{item.value}</span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded bg-kle-soft-grey">
                          <div className={`h-full rounded ${item.color}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </Card>

                <Card padding="md" className="space-y-3">
                  <CardTitle as="h3" className="text-sm">Registrations by Category (NOT Attendance)</CardTitle>
                  {[
                    {
                      label: `Technical (${SIMULATED_ANALYTICS_BREAKDOWN.technicalEventsSample} events)`,
                      value: SIMULATED_ANALYTICS_BREAKDOWN.technicalRegistrationsSample,
                      color: 'bg-kle-navy',
                    },
                    {
                      label: `Cultural (${SIMULATED_ANALYTICS_BREAKDOWN.culturalEventsSample} events)`,
                      value: SIMULATED_ANALYTICS_BREAKDOWN.culturalRegistrationsSample,
                      color: 'bg-kle-orange',
                    },
                  ].map((item) => {
                    const total =
                      SIMULATED_ANALYTICS_BREAKDOWN.technicalRegistrationsSample +
                      SIMULATED_ANALYTICS_BREAKDOWN.culturalRegistrationsSample;
                    const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
                    return (
                      <div key={item.label} className="space-y-1">
                        <div className="flex justify-between text-xs text-kle-slate">
                          <span>{item.label}</span>
                          <span className="font-semibold tabular-nums">{item.value} ({pct}%)</span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded bg-kle-soft-grey">
                          <div className={`h-full rounded ${item.color}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                  <p className="pt-1 text-[11px] text-kle-muted">
                    Most participated category: <strong className="text-kle-navy">{mostParticipatedCategory}</strong>
                  </p>
                </Card>

                <Card padding="md" className="space-y-3">
                  <CardTitle as="h3" className="text-sm">Invitation Lifecycle (Sample)</CardTitle>
                  {[
                    { label: 'Unused', value: overview.stats.invitationsUnused, color: 'bg-emerald-600' },
                    { label: 'Redeemed', value: overview.stats.invitationsRedeemed, color: 'bg-kle-navy' },
                    { label: 'Expired', value: overview.stats.invitationsExpired, color: 'bg-amber-600' },
                    { label: 'Revoked', value: overview.stats.invitationsRevoked, color: 'bg-slate-500' },
                  ].map((item) => {
                    const max = Math.max(1, overview.stats.invitationsTotal);
                    const pct = Math.round((item.value / max) * 100);
                    return (
                      <div key={item.label} className="space-y-1">
                        <div className="flex justify-between text-xs text-kle-slate">
                          <span>{item.label}</span>
                          <span className="font-semibold tabular-nums">{item.value}</span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded bg-kle-soft-grey">
                          <div className={`h-full rounded ${item.color}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </Card>
              </ResponsiveGrid>
            </div>
          )}

          {tab === 'MONITORING' && monitoring && (
            <div className="space-y-4">
              <SectionHeader title="System Monitoring" description={monitoring.environmentLabel} />
              <ResponsiveGrid columns={3}>
                <Card padding="md"><p className="text-xs text-kle-muted">Prototype status</p><p className="mt-1 text-xl font-bold text-emerald-700">{monitoring.overallStatus}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Process uptime</p><p className="mt-1 text-xl font-bold text-kle-navy tabular-nums">{monitoring.uptimeSeconds}s</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Memory RSS (dev container)</p><p className="mt-1 text-xl font-bold text-kle-navy tabular-nums">{monitoring.memoryRssMb} MB</p></Card>
              </ResponsiveGrid>
              <Card padding="none" className="overflow-hidden">
                <table className="w-full text-left text-sm">
                  <thead className="bg-kle-soft-grey text-xs font-semibold uppercase tracking-wide text-kle-navy">
                    <tr><th className="px-4 py-3">Subsystem</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Simulated Latency</th></tr>
                  </thead>
                  <tbody className="divide-y divide-kle-border-subtle bg-kle-white">
                    {monitoring.checks.map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-3 font-medium text-kle-navy">{c.name}</td>
                        <td className="px-4 py-3 text-xs font-semibold">{c.status}</td>
                        <td className="px-4 py-3 text-xs text-kle-slate tabular-nums">{c.latencyMs} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>

              <div className="space-y-3 rounded-2xl border border-kle-border-subtle bg-kle-white p-5 shadow-xs">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <SectionHeader
                    title="Role-Owned Functionality Status"
                    description="Monitoring view only — does not impersonate or execute role-owned tasks."
                  />
                  <div className="w-48">
                    <SelectField
                      label="Select role"
                      value={monitoredRole}
                      onChange={(e) => setMonitoredRole(e.target.value as MonitoredRoleKey)}
                      options={[
                        { value: 'PRINCIPAL', label: 'Principal' },
                        { value: 'PROFESSORS', label: 'Professors' },
                        { value: 'STUDENTS', label: 'Students' },
                      ]}
                    />
                  </div>
                </div>
                <div className="overflow-x-auto rounded-lg border border-kle-border-subtle">
                  <table className="w-full min-w-[600px] text-left text-sm">
                    <thead className="bg-kle-soft-grey text-xs font-semibold uppercase tracking-wide text-kle-navy">
                      <tr>
                        <th className="px-4 py-2.5">Functionality</th>
                        <th className="px-4 py-2.5">Operational Status</th>
                        <th className="px-4 py-2.5">Evidence Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-kle-border-subtle bg-kle-white">
                      {roleMonitoringRows.map((row) => (
                        <tr key={row.id}>
                          <td className="px-4 py-2.5 font-medium text-kle-navy">{row.functionality}</td>
                          <td className="px-4 py-2.5">
                            <span className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${statusBadgeClass(row.status)}`}>
                              {row.status}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-kle-slate">{row.evidenceNote}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'ERRORS' && (
            <div className="space-y-5">
              <SectionHeader
                title="Error Logs & Issue Monitoring (Simulated Sample Data)"
                description="Covers failed logins, activation failures, event/placement updates, registration failures, permission denials, AI feature failures, and unconnected database sources. Not production server incidents."
              />

              <Card padding="md" className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <SelectField
                    label="Role"
                    value={issueRoleFilter}
                    onChange={(e) => setIssueRoleFilter(e.target.value)}
                    options={[
                      { value: 'ALL', label: 'All roles' },
                      { value: 'Main Admin', label: 'Main Admin' },
                      { value: 'Principal', label: 'Principal' },
                      { value: 'Professor', label: 'Professor' },
                      { value: 'Student', label: 'Student' },
                      { value: 'System', label: 'System' },
                    ]}
                  />
                  <SelectField
                    label="Severity"
                    value={issueSeverityFilter}
                    onChange={(e) => setIssueSeverityFilter(e.target.value)}
                    options={[
                      { value: 'ALL', label: 'All severities' },
                      { value: 'CRITICAL', label: 'Critical' },
                      { value: 'HIGH', label: 'High' },
                      { value: 'MEDIUM', label: 'Medium' },
                      { value: 'LOW', label: 'Low' },
                    ]}
                  />
                  <SelectField
                    label="Status"
                    value={issueStatusFilter}
                    onChange={(e) => setIssueStatusFilter(e.target.value)}
                    options={[
                      { value: 'ALL', label: 'All statuses' },
                      { value: 'OPEN', label: 'Open' },
                      { value: 'IN_PROGRESS', label: 'In Progress' },
                      { value: 'RESOLVED', label: 'Resolved' },
                      { value: 'NOT_CONNECTED', label: 'Not Connected' },
                    ]}
                  />
                  <SelectField
                    label="Functionality"
                    value={issueFuncFilter}
                    onChange={(e) => setIssueFuncFilter(e.target.value)}
                    options={[
                      { value: 'ALL', label: 'All functionalities' },
                      { value: 'Login / Authentication', label: 'Login / Auth' },
                      { value: 'Account Activation', label: 'Account Activation' },
                      { value: 'Event Creation / Update', label: 'Event Create / Update' },
                      { value: 'Placement Information', label: 'Placement Info' },
                      { value: 'Event Registration', label: 'Event Registration' },
                      { value: 'Permissions / Access Control', label: 'Permissions' },
                      { value: 'AI Features', label: 'AI Features' },
                      { value: 'Database / Application', label: 'Database / App' },
                    ]}
                  />
                  <SelectField
                    label="Date range"
                    value={dateRange}
                    onChange={(e) => setDateRange(e.target.value)}
                    options={[
                      { value: 'all', label: 'All time' },
                      { value: '7', label: 'Last 7 days' },
                      { value: '30', label: 'Last 30 days' },
                    ]}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <CheckboxField
                    label="Show unresolved issues only (Open / In Progress)"
                    checked={unresolvedOnly}
                    onChange={(e) => setUnresolvedOnly(e.target.checked)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setIssueRoleFilter('ALL');
                      setIssueSeverityFilter('ALL');
                      setIssueStatusFilter('ALL');
                      setIssueFuncFilter('ALL');
                      setDateRange('all');
                      setUnresolvedOnly(false);
                    }}
                  >
                    Clear filters
                  </Button>
                </div>
              </Card>

              {filteredIssues.length === 0 ? (
                <EmptyState title="No simulated issues match your filters" description="Clear filters to inspect all sample issue records." />
              ) : (
                <Card padding="none" className="overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[820px] text-left text-sm">
                      <thead className="bg-kle-soft-grey text-xs font-semibold uppercase tracking-wide text-kle-navy">
                        <tr>
                          <th className="px-4 py-2.5">Affected Role</th>
                          <th className="px-4 py-2.5">Functionality</th>
                          <th className="px-4 py-2.5">Description</th>
                          <th className="px-4 py-2.5">Date / Time</th>
                          <th className="px-4 py-2.5">Severity</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5 text-right">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-kle-border-subtle bg-kle-white">
                        {filteredIssues.map((issue) => (
                          <tr key={issue.issueId}>
                            <td className="px-4 py-2.5 text-xs font-semibold text-kle-navy">{issue.affectedRole}</td>
                            <td className="px-4 py-2.5 text-xs font-medium text-kle-slate">{issue.affectedFunctionality}</td>
                            <td className="px-4 py-2.5 text-xs text-kle-slate">{issue.description}</td>
                            <td className="px-4 py-2.5 text-xs text-kle-muted tabular-nums">{fmtDate(issue.occurredAt)}</td>
                            <td className="px-4 py-2.5 text-xs font-semibold">{issue.severity}</td>
                            <td className="px-4 py-2.5 text-xs font-semibold text-kle-navy">{issue.status}</td>
                            <td className="px-4 py-2.5 text-right">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setInspectingIssue(issue)}
                              >
                                Inspect
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}

              <div className="space-y-3 pt-2">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <SectionHeader title="Live Prototype Request Log" description={errorLogs.notice} />
                  <div className="w-48">
                    <SelectField
                      label="Error type"
                      value={errorTypeFilter}
                      onChange={(e) => setErrorTypeFilter(e.target.value)}
                      options={[
                        { value: 'ALL', label: 'All types' },
                        { value: 'FAILED_LOGIN', label: 'Failed logins' },
                        { value: 'FAILED_OPERATION', label: 'Failed operations' },
                        { value: 'APP_ERROR', label: 'Application errors' },
                      ]}
                    />
                  </div>
                </div>
                {errorLogs.logs.length > 0 && (
                  <Card padding="none" className="overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[680px] text-left text-sm">
                        <thead className="bg-kle-soft-grey text-xs font-semibold uppercase tracking-wide text-kle-navy">
                          <tr><th className="px-4 py-2.5">Type</th><th className="px-4 py-2.5">Severity</th><th className="px-4 py-2.5">Route</th><th className="px-4 py-2.5">Message</th><th className="px-4 py-2.5">Time</th></tr>
                        </thead>
                        <tbody className="divide-y divide-kle-border-subtle bg-kle-white">
                          {errorLogs.logs.map((log) => (
                            <tr key={log.errorId}>
                              <td className="px-4 py-2.5 text-xs font-semibold text-kle-navy">{log.type}</td>
                              <td className="px-4 py-2.5 text-xs">{log.severity}</td>
                              <td className="px-4 py-2.5 font-mono text-xs text-kle-slate">{log.route}</td>
                              <td className="px-4 py-2.5 text-xs text-kle-slate">{log.message}</td>
                              <td className="px-4 py-2.5 text-xs text-kle-muted tabular-nums">{fmtDate(log.occurredAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                )}
              </div>
            </div>
          )}

          {tab === 'AUDIT' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <SectionHeader title="Activity / Audit Logs" description="Append-only trail of account, invitation, settings, and governance events." />
                <div className="flex gap-3">
                  <SelectField
                    label="Activity type"
                    value={auditActionFilter}
                    onChange={(e) => setAuditActionFilter(e.target.value)}
                    options={[
                      { value: 'ALL', label: 'All activities' },
                      { value: 'STUDENT_SIGNUP', label: 'Student signup' },
                      { value: 'CREATE_PROFESSOR_INVITATION', label: 'Invitation created' },
                      { value: 'PROFESSOR_INVITATION_REDEEMED', label: 'Invitation redeemed' },
                      { value: 'PRINCIPAL_ACTIVATED', label: 'Principal activated' },
                      { value: 'DEACTIVATE_STUDENT', label: 'Student deactivated' },
                      { value: 'PERMANENT_DELETE_STUDENT', label: 'Student deleted' },
                      { value: 'UPDATE_PLATFORM_SETTINGS', label: 'Settings updated' },
                    ]}
                  />
                </div>
              </div>
              {auditLogs.length === 0 ? (
                <EmptyState title="No audit records found" description="Try another activity filter." />
              ) : (
                <Card padding="none" className="overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-sm">
                      <thead className="bg-kle-soft-grey text-xs font-semibold uppercase tracking-wide text-kle-navy">
                        <tr><th className="px-4 py-2.5">Action</th><th className="px-4 py-2.5">Summary</th><th className="px-4 py-2.5">Timestamp</th></tr>
                      </thead>
                      <tbody className="divide-y divide-kle-border-subtle bg-kle-white">
                        {auditLogs.map((log) => (
                          <tr key={log.auditId}>
                            <td className="px-4 py-2.5 font-mono text-xs font-semibold text-kle-navy">{log.action}</td>
                            <td className="px-4 py-2.5 text-xs text-kle-slate">{log.summary}</td>
                            <td className="px-4 py-2.5 text-xs text-kle-muted tabular-nums">{fmtDate(log.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
            </div>
          )}

          {tab === 'SETTINGS' && settings && (
            <Card padding="lg" className="max-w-2xl">
              <CardTitle as="h2" className="mb-4">Platform Settings</CardTitle>
              <form onSubmit={handleSaveSettings} className="space-y-4">
                <TextInput
                  label="College display name"
                  value={settings.collegeName}
                  onChange={(e) => setSettings({ ...settings, collegeName: e.target.value })}
                />
                <TextInput
                  label="Default invitation expiry (days)"
                  type="number"
                  min={1}
                  max={90}
                  value={String(settings.invitationExpiryDays)}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      invitationExpiryDays: Number.parseInt(e.target.value || '14', 10),
                    })
                  }
                />
                <TextInput
                  label="Platform notice (optional)"
                  value={settings.maintenanceNotice}
                  onChange={(e) => setSettings({ ...settings, maintenanceNotice: e.target.value })}
                  placeholder="Optional notice banner"
                />
                <CheckboxField
                  label="Allow independent student account signup"
                  checked={settings.allowStudentSignup}
                  onChange={(e) => setSettings({ ...settings, allowStudentSignup: e.target.checked })}
                />
                <CheckboxField
                  label="Require Principal approval before publishing events"
                  checked={settings.requirePrincipalApprovalForEvents}
                  onChange={(e) =>
                    setSettings({ ...settings, requirePrincipalApprovalForEvents: e.target.checked })
                  }
                />
                <CheckboxField
                  label="Require Principal approval after Professor redeems invitation code"
                  checked={settings.requirePrincipalApprovalAfterInviteCode}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      requirePrincipalApprovalAfterInviteCode: e.target.checked,
                    })
                  }
                />
                <div className="pt-2">
                  <Button type="submit" variant="primary" loading={saving}>Save Platform Settings</Button>
                </div>
              </form>
            </Card>
          )}
        </>
      )}

      {/* User Access Edit Dialog */}
      <Dialog open={Boolean(editingUser)} onClose={() => setEditingUser(null)} title="Manage User Access">
        {editingUser && (
          <form onSubmit={handleSaveUser} className="space-y-4">
            <p className="text-sm text-kle-slate">
              Account: <strong className="text-kle-navy">{editingUser.email}</strong>
            </p>
            <SelectField
              label="Role"
              value={editRolePreset}
              disabled={editingUser.roleLabel === 'Main Admin'}
              onChange={(e) =>
                setEditRolePreset(e.target.value as 'MAIN_ADMIN' | 'PRINCIPAL' | 'PROFESSOR' | 'STUDENT')
              }
              options={
                editingUser.roleLabel === 'Main Admin'
                  ? [{ value: 'MAIN_ADMIN', label: 'Main Admin (Sole Account)' }]
                  : [
                      { value: 'PRINCIPAL', label: 'Principal' },
                      { value: 'PROFESSOR', label: 'Professor' },
                      { value: 'STUDENT', label: 'Student' },
                    ]
              }
            />
            <SelectField
              label="Account status"
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as AccountStatus)}
              options={[
                { value: AccountStatus.ACTIVE, label: 'ACTIVE' },
                { value: AccountStatus.PENDING, label: 'PENDING' },
                { value: AccountStatus.DEACTIVATED, label: 'DEACTIVATED' },
                { value: AccountStatus.REJECTED, label: 'REJECTED' },
              ]}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEditingUser(null)}>Cancel</Button>
              <Button type="submit" variant="primary" loading={saving}>Save Access</Button>
            </div>
          </form>
        )}
      </Dialog>

      {/* Issue Principal Activation Credential Dialog */}
      <Dialog
        open={showActDialog}
        onClose={() => setShowActDialog(false)}
        title="Issue Principal Activation Credential"
      >
        <form onSubmit={handleIssuePrincipalActivation} className="space-y-4">
          <p className="text-sm text-kle-slate">
            Creates or resets a Principal account to pending activation. Share the generated credential privately so they can activate through <strong>Professor Sign In</strong> and set a personal password.
          </p>
          <TextInput label="Principal full name" value={actName} onChange={(e) => setActName(e.target.value)} required />
          <TextInput label="Official email" type="email" value={actEmail} onChange={(e) => setActEmail(e.target.value)} required />
          {issuedCode && (
            <AlertBanner
              tone="success"
              title="One-time activation credential generated"
              description={`Credential: ${issuedCode} — share privately with ${actEmail}.`}
            />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setShowActDialog(false)}>Close</Button>
            <Button type="submit" variant="accent" loading={saving}>Generate Credential</Button>
          </div>
        </form>
      </Dialog>

      {/* Functional Issue Detail Inspection Dialog */}
      <Dialog
        open={Boolean(inspectingIssue)}
        onClose={() => setInspectingIssue(null)}
        title="Simulated Issue Details"
      >
        {inspectingIssue && (
          <div className="space-y-4 text-sm">
            <AlertBanner
              tone="info"
              title="Sample / Simulated Monitoring Record"
              description="This is a simulated prototype issue record, not a production server incident."
            />
            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-kle-muted">Issue ID</dt>
                <dd className="font-mono text-xs font-semibold text-kle-navy">{inspectingIssue.issueId}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-kle-muted">Date / Time</dt>
                <dd className="text-xs text-kle-slate tabular-nums">{fmtDate(inspectingIssue.occurredAt)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-kle-muted">Affected Role</dt>
                <dd className="font-semibold text-kle-navy">{inspectingIssue.affectedRole}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-kle-muted">Affected Functionality</dt>
                <dd className="font-medium text-kle-slate">{inspectingIssue.affectedFunctionality}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-kle-muted">Severity</dt>
                <dd className="font-semibold text-kle-navy">{inspectingIssue.severity}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-kle-muted">Resolution Status</dt>
                <dd className="font-semibold text-kle-navy">{inspectingIssue.status}</dd>
              </div>
            </dl>
            <div className="rounded-lg border border-kle-border-subtle bg-kle-soft-grey/60 p-3">
              <p className="text-xs font-semibold text-kle-navy">Description</p>
              <p className="mt-1 text-xs leading-relaxed text-kle-slate">{inspectingIssue.description}</p>
            </div>
            <div className="flex justify-end">
              <Button variant="primary" onClick={() => setInspectingIssue(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
