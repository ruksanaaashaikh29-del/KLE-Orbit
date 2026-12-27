import { Bell } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import {
  fetchProfessorEventsApi,
  fetchUserNotificationsApi,
  type UserNotificationDto,
  type WorkflowEventDto,
} from '../../modules/events/workflowApi.ts';
import { ApiClientError } from '../../shared/api/client.ts';
import {
  Button,
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  LoadingState,
  MetadataRow,
  PageHeader,
  SectionHeader,
} from '../../shared/ui/index.ts';

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Not yet';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

export function ProfessorApprovalStatusPage() {
  const { navigate } = useRouter();
  const [events, setEvents] = useState<WorkflowEventDto[]>([]);
  const [notifications, setNotifications] = useState<UserNotificationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [eventsData, notifData] = await Promise.all([
        fetchProfessorEventsApi(),
        fetchUserNotificationsApi(),
      ]);
      setEvents(eventsData.events);
      setNotifications(notifData);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Unable to load approval status.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Event Approval Status"
        description="Track every draft, pending submission, rejection, correction request, edit proposal, and Principal decision notification."
      />

      {loading && <LoadingState label="Loading submission statuses and notifications..." />}
      {!loading && errorMessage && (
        <ErrorState title="Access restricted" description={errorMessage} onRetry={() => void loadData()} />
      )}

      {!loading && !errorMessage && (
        <>
          {/* Decision notifications for the submitting professor */}
          <section aria-label="Decision notifications" className="space-y-3">
            <SectionHeader
              title="Decision notifications"
              description="Principal decisions affecting your submitted events and edit proposals."
            />
            {notifications.length === 0 ? (
              <EmptyState
                title="No decision notifications yet"
                description="When the Principal approves, rejects, or requests corrections on your event, a notification will appear here."
              />
            ) : (
              <div className="grid gap-3">
                {notifications.map((note) => (
                  <Card key={note.notificationId} padding="md">
                    <div className="flex items-start gap-3">
                      <Bell className="mt-0.5 h-4 w-4 shrink-0 text-kle-navy" aria-hidden="true" />
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold text-kle-navy">{note.title}</p>
                        <p className="text-sm text-kle-slate">{note.message}</p>
                        <p className="text-xs text-kle-muted tabular-nums">
                          {note.decision} · {formatTimestamp(note.createdAt)}
                        </p>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* Event lifecycle tracking */}
          <section aria-label="College event submissions" className="space-y-3">
            <SectionHeader title="Event submissions & published status" />
            {events.length === 0 ? (
              <EmptyState
                title="No event records yet"
                description="Use Add Event to create a draft or submit a new event for Principal approval."
              />
            ) : (
              <div className="grid gap-4">
                {events.map((evt) => (
                  <Card key={evt.eventId} padding="md">
                    <CardHeader>
                      <MetadataRow
                        items={[
                          evt.publicationStatus,
                          evt.displayCategory,
                          evt.hostCollegeName,
                          evt.isSyntheticSample ? 'Sample data' : '',
                        ]}
                      />
                      <CardTitle as="h3">{evt.title}</CardTitle>
                      <CardDescription>
                        Venue: {evt.venue} · Last updated:{' '}
                        <span className="tabular-nums">{formatTimestamp(evt.lastUpdatedAt)}</span>
                      </CardDescription>
                    </CardHeader>

                    {evt.reviewedByName && (
                      <p className="text-xs text-kle-slate">
                        Reviewed by <strong>{evt.reviewedByName}</strong> on{' '}
                        <span className="tabular-nums">{formatTimestamp(evt.reviewedAt)}</span>
                        {evt.reviewNote ? ` · Guidance: ${evt.reviewNote}` : ''}
                      </p>
                    )}

                    {evt.pendingEditProposal && (
                      <div className="mt-3 rounded-lg border border-kle-border-subtle bg-kle-soft-grey/60 p-3 text-xs text-kle-slate">
                        <p className="font-semibold text-kle-navy">
                          Proposed major edit: {evt.pendingEditProposal.status}
                        </p>
                        <p className="mt-1">{evt.pendingEditProposal.changeSummary}</p>
                        {evt.pendingEditProposal.reviewNote && (
                          <p className="mt-1">
                            <strong>Principal guidance:</strong>{' '}
                            {evt.pendingEditProposal.reviewNote}
                          </p>
                        )}
                      </div>
                    )}

                    <CardFooter>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          navigate(`/professor/events/${encodeURIComponent(evt.eventId)}/edit`)
                        }
                      >
                        {evt.publicationStatus === 'PUBLISHED'
                          ? 'Propose edit'
                          : evt.publicationStatus === 'REJECTED' ||
                              evt.publicationStatus === 'NEEDS_CORRECTION'
                            ? 'Correct & resubmit'
                            : 'Edit event'}
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
