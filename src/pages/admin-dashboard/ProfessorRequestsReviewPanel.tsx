import { useCallback, useEffect, useState } from 'react';
import {
  fetchProfessorRequestsApi,
  reviewProfessorRequestApi,
} from '../../modules/identity/api.ts';
import { useAuth } from '../../modules/identity/AuthContext.tsx';
import { ApiClientError } from '../../shared/api/client.ts';
import { AccountStatus, type ProfessorAccessRequestItem } from '../../shared/types/index.ts';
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
  TextArea,
} from '../../shared/ui/index.ts';

function formatReviewTime(iso: string | null): string {
  if (!iso) return 'Not reviewed yet';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

export function ProfessorRequestsReviewPanel({ onReviewed }: { onReviewed?: () => void }) {
  const { user, canReviewProfessorRequests } = useAuth();
  const [requests, setRequests] = useState<ProfessorAccessRequestItem[]>([]);
  const [reviewerScope, setReviewerScope] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const [activeReview, setActiveReview] = useState<{
    request: ProfessorAccessRequestItem;
    decision: 'APPROVE' | 'REJECT';
  } | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchProfessorRequestsApi();
      setRequests(data.requests);
      setReviewerScope(data.reviewerScope);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'You are not authorised to view professor access requests.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const handleConfirmReview = async () => {
    if (!activeReview) return;
    setReviewSubmitting(true);
    setFeedbackBanner(null);
    try {
      const updated = await reviewProfessorRequestApi(
        activeReview.request.requestId,
        activeReview.decision,
        reviewNote,
      );
      setFeedbackBanner(
        `${updated.fullName} marked as ${updated.status} by ${updated.reviewedByName ?? 'reviewer'}.`,
      );
      setActiveReview(null);
      setReviewNote('');
      await loadRequests();
      onReviewed?.();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Failed to record review decision.',
      );
      setActiveReview(null);
    } finally {
      setReviewSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingState label="Checking permissions and loading requests..." />;
  }

  if (errorMessage) {
    return (
      <ErrorState
        title="Access restricted"
        description={errorMessage}
        onRetry={() => void loadRequests()}
      />
    );
  }

  return (
    <div className="space-y-4">
      {feedbackBanner && (
        <AlertBanner tone="success" title="Decision recorded" description={feedbackBanner} />
      )}

      <AlertBanner
        tone="info"
        title={`Signed in as ${user?.displayName ?? 'Reviewer'}`}
        description={
          reviewerScope === 'ALL_BRANCHES'
            ? 'Main Admin scope: showing all pending professor access approvals.'
            : 'Principal scope: showing professor approval requests awaiting your decision.'
        }
      />

      {requests.length === 0 ? (
        <EmptyState
          title="No professor access requests"
          description="New requests submitted through Request Professor Access will appear here."
        />
      ) : (
        <div className="grid gap-4">
          {requests.map((reqItem) => {
            const isPending = reqItem.status === AccountStatus.PENDING;
            return (
              <Card key={reqItem.requestId} padding="md">
                <CardHeader>
                  <MetadataRow
                    items={[
                      reqItem.status,
                      reqItem.collegeId,
                      reqItem.department,
                      reqItem.designation,
                    ]}
                  />
                  <CardTitle as="h3">{reqItem.fullName}</CardTitle>
                  <CardDescription>
                    {reqItem.email} · {reqItem.phone}
                  </CardDescription>
                </CardHeader>

                <p className="text-sm text-kle-slate">{reqItem.justification}</p>

                {!isPending && (
                  <p className="mt-3 text-xs text-kle-muted">
                    Reviewed by <strong>{reqItem.reviewedByName ?? 'Unknown'}</strong> on{' '}
                    <span className="tabular-nums">{formatReviewTime(reqItem.reviewedAt)}</span>
                    {reqItem.reviewNote ? ` · Note: ${reqItem.reviewNote}` : ''}
                  </p>
                )}

                {isPending && canReviewProfessorRequests && (
                  <CardFooter>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setReviewNote('');
                        setActiveReview({ request: reqItem, decision: 'APPROVE' });
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        setReviewNote('');
                        setActiveReview({ request: reqItem, decision: 'REJECT' });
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

      <Dialog
        open={Boolean(activeReview)}
        onClose={() => setActiveReview(null)}
        title={
          activeReview?.decision === 'APPROVE'
            ? 'Approve professor access'
            : 'Reject professor access'
        }
        description={
          activeReview
            ? `Applicant: ${activeReview.request.fullName} (${activeReview.request.collegeId})`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setActiveReview(null)}>
              Cancel
            </Button>
            <Button
              variant={activeReview?.decision === 'REJECT' ? 'danger' : 'primary'}
              loading={reviewSubmitting}
              onClick={() => void handleConfirmReview()}
            >
              Confirm {activeReview?.decision === 'APPROVE' ? 'approval' : 'rejection'}
            </Button>
          </>
        }
      >
        <TextArea
          label="Review note (optional)"
          placeholder="Add context for the audit record..."
          rows={3}
          value={reviewNote}
          onChange={(e) => setReviewNote(e.target.value)}
        />
      </Dialog>
    </div>
  );
}
