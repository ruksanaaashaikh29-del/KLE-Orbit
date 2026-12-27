import { useCallback, useEffect, useState } from 'react';
import {
  fetchPrincipalSubmissionsApi,
  reviewPrincipalEventApi,
  reviewPrincipalProposalApi,
  type WorkflowEventDto,
} from '../../modules/events/workflowApi.ts';
import { ApiClientError } from '../../shared/api/client.ts';
import {
  AlertBanner,
  Button,
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Dialog,
  EmptyState,
  ErrorState,
  LoadingState,
  MetadataRow,
  PageHeader,
  TextArea,
} from '../../shared/ui/index.ts';

type ReviewDecision = 'APPROVE' | 'REJECT' | 'NEEDS_CORRECTION';

interface ActiveReviewTarget {
  kind: 'event' | 'proposal';
  event: WorkflowEventDto;
  decision: ReviewDecision;
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Not reviewed yet';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

export function PrincipalApprovalsPage() {
  const [branchName, setBranchName] = useState('');
  const [events, setEvents] = useState<WorkflowEventDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const [activeTarget, setActiveTarget] = useState<ActiveReviewTarget | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadSubmissions = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchPrincipalSubmissionsApi();
      setBranchName(data.branchCollegeName);
      setEvents(data.events);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Only the Principal may access event approvals.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSubmissions();
  }, [loadSubmissions]);

  const handleConfirm = async () => {
    if (!activeTarget) return;
    if (
      (activeTarget.decision === 'REJECT' || activeTarget.decision === 'NEEDS_CORRECTION') &&
      !reviewNote.trim()
    ) {
      setNoteError('Please enter guidance explaining the rejection or required corrections.');
      return;
    }

    setSubmitting(true);
    setNoteError(null);
    setFeedbackBanner(null);
    try {
      if (activeTarget.kind === 'proposal') {
        await reviewPrincipalProposalApi(
          activeTarget.event.eventId,
          activeTarget.decision,
          reviewNote.trim(),
        );
        setFeedbackBanner(
          activeTarget.decision === 'APPROVE'
            ? `Proposed update to "${activeTarget.event.title}" approved and published. Submitting professor notified.`
            : `Proposed update to "${activeTarget.event.title}" marked ${activeTarget.decision}. Previously approved version remains live. Submitting professor notified.`,
        );
      } else {
        await reviewPrincipalEventApi(
          activeTarget.event.eventId,
          activeTarget.decision,
          reviewNote.trim(),
        );
        setFeedbackBanner(
          activeTarget.decision === 'APPROVE'
            ? `Event "${activeTarget.event.title}" approved and published across KLE Connect. Submitting professor notified.`
            : `Event "${activeTarget.event.title}" marked ${activeTarget.decision} with guidance. Submitting professor notified.`,
        );
      }
      setActiveTarget(null);
      setReviewNote('');
      await loadSubmissions();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Unable to record Principal review decision.',
      );
      setActiveTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Principal Event Approvals"
        description={
          branchName
            ? `Reviewing event submissions and proposed edits for ${branchName}.`
            : 'Event approval queue for the KLE College Principal.'
        }
      />

      {feedbackBanner && (
        <AlertBanner tone="success" title="Decision recorded" description={feedbackBanner} />
      )}

      {loading && <LoadingState label="Verifying Principal permissions and loading submissions..." />}

      {!loading && errorMessage && (
        <ErrorState
          title="Principal access restricted"
          description={errorMessage}
          onRetry={() => void loadSubmissions()}
        />
      )}

      {!loading && !errorMessage && (
        <>
          <AlertBanner
            tone="info"
            title="Distinct role governance"
            description="Main Admin and Principal are separate roles. Only the Principal can approve, reject, or request corrections for college events, and self-approval is blocked."
          />

          {events.length === 0 ? (
            <EmptyState
              title="No event submissions pending"
              description="Submitted events and proposed major edits from professors will appear here for review."
            />
          ) : (
            <div className="grid gap-4">
              {events.map((evt) => {
                const isPendingEvent = evt.publicationStatus === 'SUBMITTED';
                const pendingProposal =
                  evt.pendingEditProposal?.status === 'SUBMITTED'
                    ? evt.pendingEditProposal
                    : null;

                return (
                  <Card key={evt.eventId} padding="md">
                    <CardHeader>
                      <MetadataRow
                        items={[
                          evt.publicationStatus,
                          evt.displayCategory,
                          evt.eventType,
                          `Submitted by ${evt.submittedByName ?? 'Unknown'}`,
                        ]}
                      />
                      <CardTitle as="h2">{evt.title}</CardTitle>
                      <CardDescription>
                        Organising college: {evt.hostCollegeName} · Venue: {evt.venue}
                      </CardDescription>
                    </CardHeader>

                    <p className="text-sm text-kle-slate">{evt.description}</p>
                    <p className="mt-2 text-xs text-kle-muted">
                      Eligibility: {evt.eligibilityText} · Contact: {evt.organiserName} (
                      {evt.organiserContact})
                    </p>

                    {evt.reviewedByName && (
                      <p className="mt-2 text-xs text-kle-slate">
                        Last reviewed by <strong>{evt.reviewedByName}</strong> on{' '}
                        <span className="tabular-nums">{formatTimestamp(evt.reviewedAt)}</span>
                        {evt.reviewNote ? ` · Guidance: ${evt.reviewNote}` : ''}
                      </p>
                    )}

                    {/* Pending edit proposal diff on an already-published event */}
                    {pendingProposal && (
                      <div className="mt-4 space-y-2 rounded-lg border border-kle-warning-border bg-kle-warning-bg p-4 text-xs text-kle-slate">
                        <p className="font-semibold text-kle-navy">
                          Pending major edit proposal (previously approved version stays live until approved)
                        </p>
                        <p>
                          <strong>Proposed by:</strong> {pendingProposal.proposedByName} ·{' '}
                          {pendingProposal.changeSummary}
                        </p>
                        <ul className="list-disc space-y-1 pl-5">
                          {Object.entries(pendingProposal.proposedChanges).map(([key, val]) => (
                            <li key={key}>
                              <strong>{key}:</strong>{' '}
                              <span className="line-through opacity-70">
                                {String((evt as unknown as Record<string, unknown>)[key] ?? 'None')}
                              </span>{' '}
                              → <span className="font-medium text-kle-navy">{String(val ?? 'None')}</span>
                            </li>
                          ))}
                        </ul>
                        <div className="flex flex-wrap gap-2 pt-2">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              setReviewNote('');
                              setNoteError(null);
                              setActiveTarget({ kind: 'proposal', event: evt, decision: 'APPROVE' });
                            }}
                          >
                            Approve update
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setReviewNote('');
                              setNoteError(null);
                              setActiveTarget({
                                kind: 'proposal',
                                event: evt,
                                decision: 'NEEDS_CORRECTION',
                              });
                            }}
                          >
                            Request corrections
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => {
                              setReviewNote('');
                              setNoteError(null);
                              setActiveTarget({ kind: 'proposal', event: evt, decision: 'REJECT' });
                            }}
                          >
                            Reject update (keep approved version)
                          </Button>
                        </div>
                      </div>
                    )}

                    {isPendingEvent && (
                      <CardFooter>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setReviewNote('');
                            setNoteError(null);
                            setActiveTarget({ kind: 'event', event: evt, decision: 'APPROVE' });
                          }}
                        >
                          Approve & publish
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setReviewNote('');
                            setNoteError(null);
                            setActiveTarget({
                              kind: 'event',
                              event: evt,
                              decision: 'NEEDS_CORRECTION',
                            });
                          }}
                        >
                          Request corrections
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            setReviewNote('');
                            setNoteError(null);
                            setActiveTarget({ kind: 'event', event: evt, decision: 'REJECT' });
                          }}
                        >
                          Reject
                        </Button>
                      </CardFooter>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      <Dialog
        open={Boolean(activeTarget)}
        onClose={() => setActiveTarget(null)}
        title={
          activeTarget?.decision === 'APPROVE'
            ? activeTarget.kind === 'proposal'
              ? 'Approve proposed edit'
              : 'Approve & publish event'
            : activeTarget?.decision === 'NEEDS_CORRECTION'
              ? 'Request corrections'
              : 'Reject submission'
        }
        description={
          activeTarget
            ? `Event: ${activeTarget.event.title} (${activeTarget.event.hostCollegeName})`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setActiveTarget(null)}>
              Cancel
            </Button>
            <Button
              variant={activeTarget?.decision === 'REJECT' ? 'danger' : 'primary'}
              loading={submitting}
              onClick={() => void handleConfirm()}
            >
              Confirm
            </Button>
          </>
        }
      >
        <TextArea
          label={
            activeTarget?.decision === 'APPROVE'
              ? 'Approval note (optional)'
              : 'Guidance note (required)'
          }
          required={activeTarget?.decision !== 'APPROVE'}
          placeholder={
            activeTarget?.decision === 'APPROVE'
              ? 'Optional note for the submitting professor...'
              : 'Explain clearly what needs to be corrected or why this was rejected...'
          }
          rows={3}
          value={reviewNote}
          error={noteError ?? undefined}
          onChange={(e) => {
            setReviewNote(e.target.value);
            if (noteError) setNoteError(null);
          }}
        />
      </Dialog>
    </div>
  );
}
