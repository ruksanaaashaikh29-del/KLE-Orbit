import {
  Ban,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Users,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import {
  cancelRegistrationApi,
  fetchMyRegistrationsApi,
  getRegistrationStatusLabel,
  type EventRegistrationDto,
  type RegistrationStatus,
} from '../../modules/events/registrationApi.ts';
import { ApiClientError } from '../../shared/api/client.ts';
import {
  AlertBanner,
  Button,
  Card,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  MetadataRow,
  PageHeader,
} from '../../shared/ui/index.ts';

function formatRegistrationDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable';
  }
  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function StatusDisplay({ status }: { status: RegistrationStatus }) {
  const label = getRegistrationStatusLabel(status);
  if (status === 'SELECTED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-kle-success-text">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  if (status === 'NOT_SELECTED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-kle-error-text">
        <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  if (status === 'CANCELLED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-kle-muted">
        <Ban className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-kle-navy">
      <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function MyRegistrationsPage() {
  const { navigate } = useRouter();
  const [registrations, setRegistrations] = useState<EventRegistrationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorInfo, setErrorInfo] = useState<{ message: string; statusCode: number } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [pendingCancel, setPendingCancel] = useState<EventRegistrationDto | null>(null);

  const loadRegistrations = useCallback(async () => {
    setLoading(true);
    setErrorInfo(null);
    try {
      const records = await fetchMyRegistrationsApi();
      setRegistrations(records);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorInfo({ message: err.message, statusCode: err.statusCode });
      } else {
        setErrorInfo({
          message: err instanceof Error ? err.message : 'Unable to load your registrations.',
          statusCode: 0,
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRegistrations();
  }, [loadRegistrations]);

  async function handleConfirmCancel() {
    if (!pendingCancel) {
      return;
    }
    const target = pendingCancel;
    setPendingCancel(null);
    setActionError(null);
    setActionSuccess(null);

    try {
      const result = await cancelRegistrationApi(target.registrationId);
      setRegistrations((prev) =>
        prev.map((item) =>
          item.registrationId === target.registrationId ? result.registration : item,
        ),
      );
      setActionSuccess(`Pending registration for "${target.eventName}" has been cancelled.`);
    } catch (err) {
      setActionError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Unable to cancel this registration.',
      );
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Registrations"
        description="Track each of your individual and team event registrations independently."
        actions={
          <Button variant="outline" size="sm" onClick={() => navigate('/events')}>
            Browse events
          </Button>
        }
      />

      <AlertBanner
        tone="info"
        title="Simulated mock persistence"
        description="Registration records shown here use simulated in-memory storage (Sample Data) and reset when the server restarts. Registrations are not dispatched directly to organising colleges."
      />

      {actionSuccess && (
        <AlertBanner tone="success" title="Registration updated" description={actionSuccess} />
      )}
      {actionError && (
        <AlertBanner tone="error" title="Action unavailable" description={actionError} />
      )}

      {loading && <LoadingState label="Loading your event registrations..." />}

      {!loading && errorInfo && (
        <div className="space-y-4">
          <ErrorState
            title={
              errorInfo.statusCode === 401 || errorInfo.statusCode === 403
                ? 'Student sign-in required'
                : 'Unable to load registrations'
            }
            description={errorInfo.message}
            onRetry={
              errorInfo.statusCode === 401 || errorInfo.statusCode === 403
                ? undefined
                : () => void loadRegistrations()
            }
          />
          {(errorInfo.statusCode === 401 || errorInfo.statusCode === 403) && (
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="accent" onClick={() => navigate('/signup/student')}>
                Student Sign Up
              </Button>
              <Button variant="primary" onClick={() => navigate('/login/student')}>
                Student Sign In
              </Button>
            </div>
          )}
        </div>
      )}

      {!loading && !errorInfo && registrations.length === 0 && (
        <EmptyState
          title="No event registrations yet"
          description="Open any upcoming approved event to submit an individual or team registration."
          action={
            <Button variant="primary" size="sm" onClick={() => navigate('/events')}>
              Browse campus events
            </Button>
          }
        />
      )}

      {!loading && !errorInfo && registrations.length > 0 && (
        <div className="space-y-4">
          {registrations.map((registration) => {
            const canCancel = registration.status === 'PENDING';
            const isDecided =
              registration.status === 'SELECTED' || registration.status === 'NOT_SELECTED';

            return (
              <Card key={registration.registrationId} padding="lg" className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5">
                    <MetadataRow
                      items={[
                        registration.registrationType === 'TEAM' ? 'Team registration' : 'Individual',
                        registration.teamName ? `Team: ${registration.teamName}` : '',
                        registration.isSyntheticSample ? 'Sample data' : '',
                      ]}
                    />
                    <CardTitle as="h2">
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/events/${encodeURIComponent(registration.eventId)}`)
                        }
                        className="text-left hover:text-kle-navy/80 hover:underline"
                      >
                        {registration.eventName}
                      </button>
                    </CardTitle>
                  </div>

                  <div className="shrink-0">
                    <StatusDisplay status={registration.status} />
                  </div>
                </div>

                <dl className="grid gap-3 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="flex items-center gap-1.5 text-xs font-medium text-kle-muted">
                      <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Organising college
                    </dt>
                    <dd className="mt-1 font-medium text-kle-navy">
                      {registration.organisingCollegeName}
                    </dd>
                  </div>

                  <div>
                    <dt className="flex items-center gap-1.5 text-xs font-medium text-kle-muted">
                      <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                      Registration date
                    </dt>
                    <dd className="mt-1 text-kle-slate tabular-nums">
                      {formatRegistrationDate(registration.registeredAt)}
                    </dd>
                  </div>

                  <div>
                    <dt className="flex items-center gap-1.5 text-xs font-medium text-kle-muted">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      Participant summary
                    </dt>
                    <dd className="mt-1 text-kle-slate">
                      {registration.registrationType === 'TEAM'
                        ? `Leader: ${registration.leaderName ?? registration.fullName} · ${registration.members.length + 1} total`
                        : `${registration.fullName} · Sem ${registration.semester}`}
                    </dd>
                  </div>
                </dl>

                {registration.registrationType === 'TEAM' && (
                  <div className="rounded-lg border border-kle-border-subtle bg-kle-soft-grey/60 p-3.5 space-y-2">
                    <p className="text-xs font-medium text-kle-navy">
                      Unified team outcome — status updates are sent to the team leader.
                    </p>
                    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-kle-slate">
                      <li>{registration.leaderName ?? registration.fullName} (Leader)</li>
                      {registration.members.map((member, idx) => (
                        <li key={`${registration.registrationId}-m-${idx}`}>
                          {member.fullName}
                          {member.registerNumber ? ` (${member.registerNumber})` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {registration.statusNote && (
                  <p className="text-xs text-kle-muted">
                    <span className="font-medium text-kle-navy">Review note:</span>{' '}
                    {registration.statusNote}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-kle-border-subtle pt-3">
                  {canCancel ? (
                    <>
                      <span className="text-xs text-kle-muted">
                        Cancellation is allowed only while status is Pending.
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPendingCancel(registration)}
                      >
                        Cancel registration
                      </Button>
                    </>
                  ) : isDecided ? (
                    <span className="text-xs text-kle-muted">
                      Cancellation is disabled after selection or rejection.
                    </span>
                  ) : (
                    <span className="text-xs text-kle-muted tabular-nums">
                      Cancelled
                      {registration.cancelledAt
                        ? ` on ${formatRegistrationDate(registration.cancelledAt)}`
                        : ''}
                      .
                    </span>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={pendingCancel !== null}
        onClose={() => setPendingCancel(null)}
        onConfirm={() => void handleConfirmCancel()}
        title="Cancel pending registration?"
        description={
          pendingCancel
            ? `Are you sure you want to cancel your pending registration for "${pendingCancel.eventName}"?`
            : ''
        }
        confirmLabel="Cancel registration"
        cancelLabel="Keep registration"
        tone="danger"
      />
    </div>
  );
}
