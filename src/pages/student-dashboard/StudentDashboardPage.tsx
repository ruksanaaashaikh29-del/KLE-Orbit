import {
  Bell,
  Bot,
  Briefcase,
  Calendar,
  CalendarDays,
  ClipboardList,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import { fetchEventsApi, type EventSummary } from '../../modules/events/api.ts';
import {
  fetchStudentDashboardApi,
  type StudentDashboardData,
} from '../../modules/identity/api.ts';
import { useAuth } from '../../modules/identity/AuthContext.tsx';
import { fetchPlacementsApi, type PlacementDriveDto } from '../../modules/placements/api.ts';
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
  LoadingState,
  MetadataRow,
  PageHeader,
  ResponsiveGrid,
  SectionHeader,
} from '../../shared/ui/index.ts';

/**
 * Student Dashboard navigation items.
 * Scope discipline: strictly excludes marks, attendance, academic records, or unrelated services.
 */
export const STUDENT_DASHBOARD_NAV_ITEMS = [
  {
    id: 'events',
    label: 'Events',
    description: 'Browse technical and cultural events hosted by the college.',
    to: '/events',
    icon: CalendarDays,
  },
  {
    id: 'placements',
    label: 'Placements',
    description: 'Explore drives, hiring stages, and aggregate outcomes.',
    to: '/placements',
    icon: Briefcase,
  },
  {
    id: 'my-registrations',
    label: 'My Registrations',
    description: 'View your event registrations, statuses, and pending cancellations.',
    to: '/my-registrations',
    icon: ClipboardList,
  },
  {
    id: 'event-calendar',
    label: 'Event Calendar',
    description: 'Chronological schedule of upcoming campus events.',
    to: '/calendar',
    icon: Calendar,
  },
  {
    id: 'notifications',
    label: 'Notifications',
    description: 'Website alerts for published updates.',
    to: '/notifications',
    icon: Bell,
  },
  {
    id: 'ai-chatbot',
    label: 'AI Chatbot',
    description: 'Campus Events and Placement assistants.',
    to: '/assistants',
    icon: Bot,
  },
] as const;

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Date TBD';
  }
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function StudentDashboardPage() {
  const { navigate } = useRouter();
  const { isAuthenticated } = useAuth();
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [publicEvents, setPublicEvents] = useState<EventSummary[]>([]);
  const [publicDrives, setPublicDrives] = useState<PlacementDriveDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setProfileNotice(null);
    try {
      if (isAuthenticated) {
        try {
          const result = await fetchStudentDashboardApi();
          setData(result);
          return;
        } catch (err) {
          setData(null);
          setProfileNotice(
            err instanceof ApiClientError || err instanceof Error
              ? err.message
              : 'Sign in with a student account to view your personal profile details.',
          );
        }
      } else {
        setData(null);
      }

      // Public student-permitted preview: real published events & placement drives
      const [evtRes, plcRes] = await Promise.allSettled([
        fetchEventsApi({ category: 'ALL', collegeId: 'ALL' }),
        fetchPlacementsApi({ search: '', collegeId: 'ALL' }),
      ]);
      if (evtRes.status === 'fulfilled') setPublicEvents(evtRes.value.events.slice(0, 4));
      if (plcRes.status === 'fulfilled') setPublicDrives(plcRes.value.drives.slice(0, 4));
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const upcomingEvents = data
    ? data.upcomingEvents
    : publicEvents.map((e) => ({
        eventId: e.eventId,
        title: e.title,
        category: e.displayCategory === 'CULTURAL' ? 'CULTURAL' : 'TECHNICAL',
        eventType: e.eventType,
        hostCollegeName: e.hostCollegeName,
        startAt: e.startAt,
        venue: e.venue ?? 'Venue TBD',
      }));

  const recentPlacements = data
    ? data.recentPlacements
    : publicDrives.map((d) => ({
        driveId: d.driveId,
        companyName: d.companyName,
        hostCollegeName: d.hostCollegeName,
        stageCount: d.stages.length,
        roleTitle: d.roleTitle,
        driveStatus: d.driveStatus,
        lastUpdatedAt: d.lastUpdatedAt,
      }));

  return (
    <div className="space-y-8">
      <PageHeader
        title="Student Dashboard"
        description={
          data
            ? `Welcome, ${data.student.displayName}${data.student.collegeName ? ` · ${data.student.collegeName}` : ''}.`
            : 'Central access to campus events, placements, calendar, notifications, and assistants.'
        }
        actions={
          !data ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="accent" size="sm" onClick={() => navigate('/signup/student')}>
                Student Sign Up
              </Button>
              <Button variant="primary" size="sm" onClick={() => navigate('/login/student')}>
                Student Sign In
              </Button>
            </div>
          ) : undefined
        }
      />

      {loading && <LoadingState label="Loading Student Dashboard..." />}

      {!loading && (
        <>
          <AlertBanner
            tone="info"
            title={data ? 'Mock data preview' : 'Public student view · Sign up to register'}
            description={
              data
                ? 'Events and placement records shown below are clearly labelled synthetic placeholders until official KLE College data is connected.'
                : profileNotice ||
                  'You are browsing student-permitted sections as a visitor. Sign up or sign in as a student to register for events and view personal profile details.'
            }
          />

          {/* Student Profile Card (visible when signed in as a student) */}
          {data && (
            <Card padding="md" className="space-y-3">
              <SectionHeader title="Student profile" />
              <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <dt className="text-xs font-medium text-kle-muted">Full name</dt>
                  <dd className="mt-0.5 font-semibold text-kle-navy">{data.student.displayName}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-kle-muted">College reg. no.</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-kle-navy">
                    {data.student.registrationNumber || 'Not recorded'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-kle-muted">Course</dt>
                  <dd className="mt-0.5 text-kle-slate">{data.student.course || 'Not recorded'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-kle-muted">Email</dt>
                  <dd className="mt-0.5 break-all text-kle-slate">{data.student.email || 'Not recorded'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-kle-muted">Account status</dt>
                  <dd className="mt-0.5 font-semibold text-kle-navy">
                    {data.student.accountStatus || 'ACTIVE'}
                  </dd>
                </div>
              </dl>
            </Card>
          )}

          {/* 6 Documented Navigation Items */}
          <section aria-labelledby="student-nav-heading" className="space-y-4">
            <SectionHeader title="Quick access" />
            <nav aria-label="Student Dashboard navigation">
              <ResponsiveGrid columns={3}>
                {STUDENT_DASHBOARD_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.to)}
                      className="flex items-start gap-3.5 rounded-xl border border-kle-border-subtle bg-kle-white p-5 text-left shadow-xs transition-colors duration-150 hover:border-kle-navy/40 hover:bg-kle-light-blue/50"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-kle-light-blue text-kle-navy">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-kle-navy">
                          {item.label}
                        </span>
                        <span className="mt-1 block text-xs leading-relaxed text-kle-muted">
                          {item.description}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </ResponsiveGrid>
            </nav>
          </section>

          {/* Upcoming Events */}
          <section aria-labelledby="upcoming-events-heading" className="space-y-4">
            <SectionHeader
              title="Upcoming events"
              description="Approved technical and cultural event fixtures hosted at KLE College."
              action={
                <Button variant="outline" size="sm" onClick={() => navigate('/events')}>
                  View all events
                </Button>
              }
            />
            {upcomingEvents.length === 0 ? (
              <EmptyState
                title="No upcoming events available"
                description="Approved campus events will appear here once published."
              />
            ) : (
              <ResponsiveGrid columns={2}>
                {upcomingEvents.map((event) => (
                  <Card key={event.eventId} interactive>
                    <CardHeader>
                      <MetadataRow
                        items={[
                          event.category === 'TECHNICAL' ? 'Technical' : 'Cultural',
                          event.eventType,
                          'Sample data',
                        ]}
                      />
                      <CardTitle as="h3">{event.title}</CardTitle>
                      <CardDescription>
                        <span className="tabular-nums">{formatShortDate(event.startAt)}</span> ·{' '}
                        {event.venue}
                      </CardDescription>
                    </CardHeader>
                    <CardFooter>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(`/events/${encodeURIComponent(event.eventId)}`)}
                      >
                        View details
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </ResponsiveGrid>
            )}
          </section>

          {/* Recent Placement Updates */}
          <section aria-labelledby="recent-placements-heading" className="space-y-4">
            <SectionHeader
              title="Recent placement updates"
              description="Privacy-safe drive summaries from approved placement cell updates."
              action={
                <Button variant="outline" size="sm" onClick={() => navigate('/placements')}>
                  View placements
                </Button>
              }
            />
            {recentPlacements.length === 0 ? (
              <EmptyState
                title="No placement updates available"
                description="Verified placement drives and aggregate outcomes will appear here once published."
              />
            ) : (
              <ResponsiveGrid columns={2}>
                {recentPlacements.map((drive) => (
                  <Card key={drive.driveId} interactive>
                    <CardHeader>
                      <MetadataRow
                        items={[
                          drive.companyName,
                          `${drive.stageCount} stages`,
                          'Sample data',
                        ]}
                      />
                      <CardTitle as="h3">{drive.roleTitle}</CardTitle>
                      <CardDescription>
                        Status: {drive.driveStatus} · Updated{' '}
                        <span className="tabular-nums">{formatShortDate(drive.lastUpdatedAt)}</span>
                      </CardDescription>
                    </CardHeader>
                    <CardFooter>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(`/placements/${encodeURIComponent(drive.driveId)}`)}
                      >
                        View drive
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </ResponsiveGrid>
            )}
          </section>
        </>
      )}
    </div>
  );
}
