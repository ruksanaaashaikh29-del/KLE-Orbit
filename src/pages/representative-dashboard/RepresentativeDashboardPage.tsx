import {
  Activity,
  Briefcase,
  ClipboardCheck,
  ClipboardList,
  Edit3,
  PlusCircle,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import {
  fetchProfessorEventsApi,
  type WorkflowEventDto,
} from '../../modules/events/workflowApi.ts';
import {
  fetchProfessorActivitiesApi,
  fetchProfessorStudentsApi,
  updateProfessorStudentApi,
  type AuditLogDto,
  type ManagedUserDto,
} from '../../modules/governance/api.ts';
import { ApiClientError } from '../../shared/api/client.ts';
import {
  AlertBanner,
  Button,
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  ResponsiveGrid,
  SectionHeader,
} from '../../shared/ui/index.ts';
import { StudentAccountsPanel } from '../shared/StudentAccountsPanel.tsx';

export const PROFESSOR_DASHBOARD_NAV_ITEMS = [
  {
    id: 'add-event',
    label: 'Add Event',
    description: 'Create a new event draft or submit for Principal approval.',
    to: '/professor/events/new',
    icon: PlusCircle,
  },
  {
    id: 'edit-event',
    label: 'Edit Event',
    description: 'Edit events, posters, and details. Publishing approval stays separate.',
    to: '/professor/events',
    icon: Edit3,
  },
  {
    id: 'manage-placements',
    label: 'Manage Placements',
    description: 'Add and edit placement drives, stages, and authorised results.',
    to: '/placements/manage',
    icon: Briefcase,
  },
  {
    id: 'manage-registrations',
    label: 'Manage Registrations / Shortlisting',
    description: 'Review event registrations, shortlist entries, and export lists.',
    to: '/professor/registrations',
    icon: ClipboardList,
  },
  {
    id: 'approval-status',
    label: 'Event Approval Status',
    description: 'Track submissions, correction guidance, and decision alerts.',
    to: '/professor/approval-status',
    icon: ClipboardCheck,
  },
] as const;

type ProfTab = 'OVERVIEW' | 'STUDENTS' | 'ACTIVITIES';

export function RepresentativeDashboardPage() {
  const { navigate } = useRouter();
  const [tab, setTab] = useState<ProfTab>('OVERVIEW');
  const [loading, setLoading] = useState(true);
  const [isPrincipal, setIsPrincipal] = useState(false);
  const [events, setEvents] = useState<WorkflowEventDto[]>([]);
  const [students, setStudents] = useState<ManagedUserDto[]>([]);
  const [activities, setActivities] = useState<AuditLogDto[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [evData, studData, actData] = await Promise.all([
        fetchProfessorEventsApi(),
        fetchProfessorStudentsApi(),
        fetchProfessorActivitiesApi(),
      ]);
      setIsPrincipal(evData.isPrincipal);
      setEvents(evData.events);
      setStudents(studData);
      setActivities(actData);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'You are not authorised to access the Professor Dashboard.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const countByStatus = (status: string) =>
    events.filter((e) => e.publicationStatus === status).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Professor Dashboard"
        description="Manage events, posters, placement information, permitted student accounts (view, update, deactivate), and review your recent activities."
        actions={
          isPrincipal ? (
            <Button variant="accent" size="sm" onClick={() => navigate('/dashboard/principal')}>
              Principal Dashboard
            </Button>
          ) : undefined
        }
      />

      {loading && <LoadingState label="Loading Professor Dashboard..." />}

      {!loading && errorMessage && (
        <ErrorState title="Professor access restricted" description={errorMessage} onRetry={() => void loadWorkspace()} />
      )}

      {!loading && !errorMessage && (
        <>
          <div className="flex flex-wrap gap-2 border-b border-kle-border-subtle pb-3" role="tablist">
            {(
              [
                ['OVERVIEW', 'Workspace', Edit3],
                ['STUDENTS', 'Student Accounts', Users],
                ['ACTIVITIES', 'My Activities', Activity],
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
              <AlertBanner
                tone="info"
                title="Publishing approval stays separate"
                description="Events created or edited by Professors require Principal approval before appearing publicly. Professors can update or deactivate student accounts but cannot permanently delete them."
              />

              <ResponsiveGrid columns={4}>
                <Card padding="md"><p className="text-xs text-kle-muted">Draft events</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{countByStatus('DRAFT')}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Pending approval</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{countByStatus('SUBMITTED')}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Published events</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{countByStatus('PUBLISHED')}</p></Card>
                <Card padding="md"><p className="text-xs text-kle-muted">Students listed</p><p className="mt-1 text-2xl font-bold text-kle-navy tabular-nums">{students.length}</p></Card>
              </ResponsiveGrid>

              <ResponsiveGrid columns={2}>
                {PROFESSOR_DASHBOARD_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Card key={item.id} interactive className="flex flex-col">
                      <CardHeader>
                        <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-kle-light-blue text-kle-navy">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <CardTitle as="h3">{item.label}</CardTitle>
                        <CardDescription>{item.description}</CardDescription>
                      </CardHeader>
                      <CardFooter>
                        <Button variant="primary" size="sm" onClick={() => navigate(item.to)}>
                          Open
                        </Button>
                      </CardFooter>
                    </Card>
                  );
                })}
              </ResponsiveGrid>
            </div>
          )}

          {tab === 'STUDENTS' && (
            <div className="space-y-4">
              <SectionHeader
                title="Student Accounts (Professor Access)"
                description="View, update, or deactivate student accounts. Permanent deletion is restricted to the Principal only."
              />
              <StudentAccountsPanel
                students={students}
                canPermanentDelete={false}
                onUpdate={async (userId, payload) => {
                  await updateProfessorStudentApi(userId, payload);
                  await loadWorkspace();
                }}
              />
            </div>
          )}

          {tab === 'ACTIVITIES' && (
            <div className="space-y-4">
              <SectionHeader
                title="My Recent Activities"
                description="Account, student, event, and placement actions performed by your account."
              />
              {activities.length === 0 ? (
                <EmptyState
                  title="No activities recorded yet"
                  description="Updates you make to events, placements, or student accounts will appear here."
                />
              ) : (
                <Card padding="none" className="overflow-hidden">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-kle-soft-grey text-xs font-semibold uppercase tracking-wide text-kle-navy">
                      <tr><th className="px-4 py-2.5">Action</th><th className="px-4 py-2.5">Summary</th><th className="px-4 py-2.5">Timestamp</th></tr>
                    </thead>
                    <tbody className="divide-y divide-kle-border-subtle bg-kle-white">
                      {activities.map((a) => (
                        <tr key={a.auditId}>
                          <td className="px-4 py-2.5 font-mono text-xs font-semibold text-kle-navy">{a.action}</td>
                          <td className="px-4 py-2.5 text-xs text-kle-slate">{a.summary}</td>
                          <td className="px-4 py-2.5 text-xs text-kle-muted tabular-nums">{new Date(a.createdAt).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
