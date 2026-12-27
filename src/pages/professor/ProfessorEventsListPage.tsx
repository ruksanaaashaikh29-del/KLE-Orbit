import { useCallback, useEffect, useState } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import {
  fetchProfessorEventsApi,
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
} from '../../shared/ui/index.ts';

export function ProfessorEventsListPage() {
  const { navigate } = useRouter();
  const [events, setEvents] = useState<WorkflowEventDto[]>([]);
  const [branchName, setBranchName] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchProfessorEventsApi();
      setEvents(data.events);
      setBranchName(data.assignedCollegeName);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Unable to load college events.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Edit Events"
        description={
          branchName
            ? `Manage drafts, pending approvals, corrections, and edit proposals for ${branchName}.`
            : 'Manage KLE College events.'
        }
        actions={
          <Button variant="primary" size="sm" onClick={() => navigate('/professor/events/new')}>
            Add Event
          </Button>
        }
      />

      {loading && <LoadingState label="Loading college events..." />}
      {!loading && errorMessage && (
        <ErrorState title="Access restricted" description={errorMessage} onRetry={() => void loadEvents()} />
      )}
      {!loading && !errorMessage && events.length === 0 && (
        <EmptyState
          title="No college events yet"
          description="Create your first event draft or submit one for Principal approval."
          action={
            <Button variant="primary" size="sm" onClick={() => navigate('/professor/events/new')}>
              Add Event
            </Button>
          }
        />
      )}

      {!loading && !errorMessage && events.length > 0 && (
        <div className="grid gap-4">
          {events.map((evt) => (
            <Card key={evt.eventId} padding="md">
              <CardHeader>
                <MetadataRow
                  items={[
                    evt.publicationStatus,
                    evt.displayCategory,
                    evt.eventType,
                    evt.pendingEditProposal?.status === 'SUBMITTED'
                      ? 'Proposed edit awaiting approval'
                      : '',
                  ]}
                />
                <CardTitle as="h2">{evt.title}</CardTitle>
                <CardDescription>
                  Venue: {evt.venue} · Organising college: {evt.hostCollegeName}
                </CardDescription>
              </CardHeader>

              {evt.reviewNote && (
                <p className="text-xs text-kle-slate">
                  <strong>Latest guidance:</strong> {evt.reviewNote}
                </p>
              )}

              <CardFooter>
                <Button
                  variant={evt.publicationStatus === 'PUBLISHED' ? 'secondary' : 'primary'}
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
                {evt.publicationStatus === 'PUBLISHED' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/events/${encodeURIComponent(evt.eventId)}`)}
                  >
                    View live event
                  </Button>
                )}
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
