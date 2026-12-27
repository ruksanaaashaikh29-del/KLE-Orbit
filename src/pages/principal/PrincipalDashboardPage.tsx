import {
  Ban,
  CheckSquare,
  Copy,
  KeyRound,
  Plus,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import {
  createPrincipalInvitationApi,
  deletePrincipalStudentApi,
  fetchPrincipalDashboardApi,
  fetchPrincipalInvitationsApi,
  fetchPrincipalProfessorsApi,
  fetchPrincipalStudentsApi,
  revokePrincipalInvitationApi,
  updatePrincipalProfessorApi,
  updatePrincipalStudentApi,
  type ManagedUserDto,
  type PrincipalDashboardResponse,
  type ProfessorInvitationDto,
} from '../../modules/governance/api.ts';
import { ApiClientError } from '../../shared/api/client.ts';
import { AccountStatus } from '../../shared/types/index.ts';
import {
  AlertBanner,
  Button,
  Card,
  CardTitle,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  ResponsiveGrid,
  SectionHeader,
  TextInput,
} from '../../shared/ui/index.ts';
import { ProfessorRequestsReviewPanel } from '../admin-dashboard/ProfessorRequestsReviewPanel.tsx';
import { StudentAccountsPanel } from '../shared/StudentAccountsPanel.tsx';

type PrincipalTab = 'OVERVIEW' | 'INVITATIONS' | 'PROFESSORS' | 'STUDENTS' | 'CONTENT';

export function PrincipalDashboardPage() {
  const { navigate } = useRouter();
  const [tab, setTab] = useState<PrincipalTab>('OVERVIEW');
  const [data, setData] = useState<PrincipalDashboardResponse | null>(null);
  const [invitations, setInvitations] = useState<ProfessorInvitationDto[]>([]);
  const [professors, setProfessors] = useState<ManagedUserDto[]>([]);
  const [students, setStudents] = useState<ManagedUserDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  // Invitation form state
  const [invName, setInvName] = useState('');
  const [invEmail, setInvEmail] = useState('');
  const [invStaffId, setInvStaffId] = useState('');
  const [invBusy, setInvBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [dash, invs, profs, studs] = await Promise.all([
        fetchPrincipalDashboardApi(),
        fetchPrincipalInvitationsApi(),
        fetchPrincipalProfessorsApi(),
        fetchPrincipalStudentsApi(),
      ]);
      setData(dash);
      setInvitations(invs);
      setProfessors(profs);
      setStudents(studs);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Only the Principal may access this dashboard.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleGenerateInvite = async (e: FormEvent) => {
    e.preventDefault();
    setInvBusy(true);
    setFeedback(null);
    try {
      const created = await createPrincipalInvitationApi({
        invitedName: invName,
        invitedEmail: invEmail,
        staffId: invStaffId.trim() || undefined,
      });
      setInvName('');
      setInvEmail('');
      setInvStaffId('');
      setFeedback({
        tone: 'success',
        text: `Generated single-use code ${created.code} for ${created.invitedEmail}.`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to generate invitation.',
      });
    } finally {
      setInvBusy(false);
    }
  };

  const handleRevokeInvite = async (id: string) => {
    setFeedback(null);
    try {
      const revoked = await revokePrincipalInvitationApi(id);
      setFeedback({ tone: 'success', text: `Revoked invitation ${revoked.code}.` });
      await loadAll();
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Revoke failed.' });
    }
  };

  const handleToggleProfessor = async (prof: ManagedUserDto, status: AccountStatus) => {
    setFeedback(null);
    try {
      await updatePrincipalProfessorApi(prof.userId, { accountStatus: status });
      setFeedback({ tone: 'success', text: `${prof.email} set to ${status}.` });
      await loadAll();
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Principal Dashboard"
        description="Single-college governance: issue individual Professor invitation codes, approve Professor accounts, manage students (including permanent deletion), and review events/placements."
        actions={
          <Button variant="accent" size="sm" onClick={() => navigate('/principal/event-approvals')}>
            Event Approvals
          </Button>
        }
      />

      {loading && <LoadingState label="Verifying Principal permissions..." />}

      {!loading && errorMessage && (
        <ErrorState title="Principal access restricted" description={errorMessage} onRetry={() => void loadAll()} />
      )}

      {!loading && !errorMessage && data && (
        <>
          {feedback && (
            <AlertBanner
              tone={feedback.tone === 'success' ? 'success' : 'error'}
              title={feedback.tone === 'success' ? 'Done' : 'Error'}
              description={feedback.text}
            />
          )}

          <div className="flex flex-wrap gap-2 border-b border-kle-border-subtle pb-3" role="tablist">
            {(
              [
                ['OVERVIEW', 'Overview', CheckSquare],
                ['INVITATIONS', 'Professor Invitations', KeyRound],
                ['PROFESSORS', 'Professor Accounts', UserCheck],
                ['STUDENTS', 'Student Accounts', Users],
                ['CONTENT', 'Events & Placements', Plus],
              ] as const
            ).map(([id, label, Icon]) => {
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
                      : 'border border-kle-border-subtle bg-kle-white text-kle-slate hover:bg-kle-light-blue hover:text-kle-navy'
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
                <Card padding="md"><p className="text-xs text-kle-muted">Events awaiting approval</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{data.eventStats.awaitingApproval}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Unused invitations</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{data.invitationStats.unused}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Pending professor approvals</p><p className="mt-1 text-2xl font-bold text-kle-orange-text tabular-nums">{data.professorStats.pending}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Students (active / deact.)</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{data.studentStats.active} / {data.studentStats.deactivated}</p></Card>
              </ResponsiveGrid>
              <ProfessorRequestsReviewPanel />
            </div>
          )}

          {tab === 'INVITATIONS' && (
            <div className="space-y-6">
              <Card padding="lg">
                <CardTitle as="h2" className="mb-3">Generate Single-Use Professor Invitation</CardTitle>
                <form onSubmit={handleGenerateInvite} className="grid gap-4 md:grid-cols-4 md:items-end">
                  <TextInput label="Professor full name" value={invName} onChange={(e) => setInvName(e.target.value)} required placeholder="Dr. Full Name" />
                  <TextInput label="Official email" type="email" value={invEmail} onChange={(e) => setInvEmail(e.target.value)} required placeholder="prof@kle-sample.edu" />
                  <TextInput label="Staff ID (optional)" value={invStaffId} onChange={(e) => setInvStaffId(e.target.value)} placeholder="KLE-FAC-..." />
                  <Button type="submit" variant="primary" loading={invBusy} leftIcon={<Plus className="h-4 w-4" />}>
                    Generate Code
                  </Button>
                </form>
              </Card>

              <SectionHeader title="Issued invitations" description="Each code is strictly single-use and tracks Unused, Redeemed, Expired, or Revoked status." />
              {invitations.length === 0 ? (
                <EmptyState title="No invitations yet" description="Generate an invitation above for a selected Professor." />
              ) : (
                <Card padding="none" className="overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-sm">
                      <thead className="bg-kle-soft-grey text-xs font-semibold uppercase tracking-wide text-kle-navy">
                        <tr>
                          <th className="px-4 py-3">Invitation Code</th>
                          <th className="px-4 py-3">Invited Professor</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Expires</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-kle-border-subtle bg-kle-white">
                        {invitations.map((inv) => (
                          <tr key={inv.invitationId}>
                            <td className="px-4 py-3 font-mono text-xs font-semibold text-kle-navy">{inv.code}</td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-kle-navy">{inv.invitedName}</p>
                              <p className="text-xs text-kle-muted">{inv.invitedEmail}</p>
                            </td>
                            <td className="px-4 py-3 text-xs font-semibold">{inv.status}</td>
                            <td className="px-4 py-3 text-xs text-kle-slate tabular-nums">{new Date(inv.expiresAt).toLocaleDateString()}</td>
                            <td className="px-4 py-3">
                              <div className="flex justify-end gap-1.5">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => void navigator.clipboard?.writeText(inv.code)}
                                  leftIcon={<Copy className="h-3.5 w-3.5" />}
                                >
                                  Copy
                                </Button>
                                {inv.status === 'UNUSED' && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="border-red-300 text-red-700 hover:bg-red-50"
                                    onClick={() => void handleRevokeInvite(inv.invitationId)}
                                    leftIcon={<Ban className="h-3.5 w-3.5" />}
                                  >
                                    Revoke
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}

              <ProfessorRequestsReviewPanel />
            </div>
          )}

          {tab === 'PROFESSORS' && (
            <div className="space-y-4">
              <SectionHeader title="Professor Accounts" description="View and activate or deactivate Professor accounts." />
              <Card padding="none" className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="bg-kle-soft-grey text-xs font-semibold uppercase tracking-wide text-kle-navy">
                      <tr><th className="px-4 py-3">Professor</th><th className="px-4 py-3">Staff ID</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Action</th></tr>
                    </thead>
                    <tbody className="divide-y divide-kle-border-subtle bg-kle-white">
                      {professors.map((p) => (
                        <tr key={p.userId}>
                          <td className="px-4 py-3"><p className="font-semibold text-kle-navy">{p.fullName}</p><p className="text-xs text-kle-muted">{p.email}</p></td>
                          <td className="px-4 py-3 font-mono text-xs text-kle-slate">{p.staffId ?? '—'}</td>
                          <td className="px-4 py-3 text-xs font-semibold">{p.accountStatus}</td>
                          <td className="px-4 py-3 text-right">
                            {p.accountStatus === AccountStatus.ACTIVE ? (
                              <Button variant="outline" size="sm" leftIcon={<UserMinus className="h-3.5 w-3.5" />} onClick={() => void handleToggleProfessor(p, AccountStatus.DEACTIVATED)}>
                                Deactivate
                              </Button>
                            ) : (
                              <Button variant="secondary" size="sm" leftIcon={<UserCheck className="h-3.5 w-3.5" />} onClick={() => void handleToggleProfessor(p, AccountStatus.ACTIVE)}>
                                Activate
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {tab === 'STUDENTS' && (
            <div className="space-y-4">
              <SectionHeader
                title="Student Account Management (Principal)"
                description="View, update, deactivate, or permanently delete student accounts. Permanent deletion is restricted exclusively to the Principal."
              />
              <StudentAccountsPanel
                students={students}
                canPermanentDelete
                onUpdate={async (userId, payload) => {
                  await updatePrincipalStudentApi(userId, payload);
                  await loadAll();
                }}
                onDelete={async (userId) => {
                  const res = await deletePrincipalStudentApi(userId);
                  await loadAll();
                  return res.message;
                }}
              />
            </div>
          )}

          {tab === 'CONTENT' && (
            <ResponsiveGrid columns={3}>
              <Card padding="lg" className="space-y-3">
                <CardTitle as="h3">Event Approvals</CardTitle>
                <p className="text-sm text-kle-muted">Review Professor-submitted events before publication.</p>
                <Button variant="accent" size="sm" onClick={() => navigate('/principal/event-approvals')}>Open Event Approvals</Button>
              </Card>
              <Card padding="lg" className="space-y-3">
                <CardTitle as="h3">Manage Events</CardTitle>
                <p className="text-sm text-kle-muted">Add or update event listings and posters.</p>
                <Button variant="primary" size="sm" onClick={() => navigate('/professor/events')}>Open Events Workspace</Button>
              </Card>
              <Card padding="lg" className="space-y-3">
                <CardTitle as="h3">Manage Placements</CardTitle>
                <p className="text-sm text-kle-muted">Add or edit placement drives and authorised outcomes.</p>
                <Button variant="primary" size="sm" onClick={() => navigate('/placements/manage')}>Open Placements Manager</Button>
              </Card>
            </ResponsiveGrid>
          )}
        </>
      )}
    </div>
  );
}
