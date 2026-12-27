import {
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Send,
  Users,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import {
  decideRegistrationStatusApi,
  downloadFinalListExportApi,
  fetchHomeReviewQueueApi,
  fetchOrganisingFinalListsApi,
  getRegistrationStatusLabel,
  submitFinalSelectedListApi,
  type HomeReviewEventGroup,
  type HomeReviewResponse,
  type OrganisingEventsResponse,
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

type ActiveTab = 'HOME_REVIEW' | 'ORGANISING_LISTS';

function formatTimestamp(iso: string): string {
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

function StatusLabel({ status }: { status: RegistrationStatus }) {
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
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-kle-navy">
      <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function ProfessorRegistrationsPage() {
  const { navigate } = useRouter();
  const [activeTab, setActiveTab] = useState<ActiveTab>('HOME_REVIEW');
  const [homeQueue, setHomeQueue] = useState<HomeReviewResponse | null>(null);
  const [organisingData, setOrganisingData] = useState<OrganisingEventsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorInfo, setErrorInfo] = useState<{ message: string; statusCode: number } | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmSubmitGroup, setConfirmSubmitGroup] = useState<HomeReviewEventGroup | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorInfo(null);
    try {
      const [homeRes, orgRes] = await Promise.all([
        fetchHomeReviewQueueApi(),
        fetchOrganisingFinalListsApi(),
      ]);
      setHomeQueue(homeRes);
      setOrganisingData(orgRes);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorInfo({ message: err.message, statusCode: err.statusCode });
      } else {
        setErrorInfo({
          message: err instanceof Error ? err.message : 'Unable to load registration review queues.',
          statusCode: 0,
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleDecision(
    registrationId: string,
    status: 'SELECTED' | 'NOT_SELECTED',
    displayLabel: string,
  ) {
    setBusyId(registrationId);
    setActionError(null);
    setActionSuccess(null);
    try {
      await decideRegistrationStatusApi(registrationId, status);
      await loadData();
      setActionSuccess(
        `Updated "${displayLabel}" to ${status === 'SELECTED' ? 'Selected' : 'Not Selected'} and notified the student / team leader.`,
      );
    } catch (err) {
      setActionError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Unable to update selection status.',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmSubmitFinalList() {
    if (!confirmSubmitGroup) {
      return;
    }
    const target = confirmSubmitGroup;
    setConfirmSubmitGroup(null);
    setBusyId(`submit-${target.eventId}`);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await submitFinalSelectedListApi(target.eventId);
      await loadData();
      setActionSuccess(
        `Final list submitted for "${target.eventName}" (${res.submission.selectedCount} Selected entr${res.submission.selectedCount === 1 ? 'y' : 'ies'}). Pending and Not Selected entries were NOT sent.`,
      );
    } catch (err) {
      setActionError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Unable to submit final selected list.',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleExport(eventId: string, format: 'xlsx' | 'pdf') {
    setBusyId(`export-${eventId}-${format}`);
    setActionError(null);
    try {
      await downloadFinalListExportApi(eventId, format);
    } catch (err) {
      setActionError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : `Unable to download ${format.toUpperCase()} export.`,
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manage Registrations / Shortlisting"
        description="Review student registrations, submit final selected lists, and download submitted lists for events hosted at KLE College."
        actions={
          <Button variant="outline" size="sm" onClick={() => navigate('/representative')}>
            Professor Dashboard
          </Button>
        }
      />

      <AlertBanner
        tone="info"
        title="Simulated mock workflow · Read-only student details"
        description="Student-submitted registration details cannot be edited or deleted by professors. Team decisions apply as one unified unit. Nothing is sent to the organising college until you explicitly click Submit Final List."
      />

      {actionSuccess && (
        <AlertBanner tone="success" title="Update recorded" description={actionSuccess} />
      )}
      {actionError && (
        <AlertBanner tone="error" title="Action blocked" description={actionError} />
      )}

      {loading && <LoadingState label="Loading home-college review queue and final lists..." />}

      {!loading && errorInfo && (
        <div className="space-y-4">
          <ErrorState
            title={
              errorInfo.statusCode === 401 || errorInfo.statusCode === 403
                ? 'Authorised faculty access required'
                : 'Unable to load registrations'
            }
            description={errorInfo.message}
            onRetry={
              errorInfo.statusCode === 401 || errorInfo.statusCode === 403
                ? undefined
                : () => void loadData()
            }
          />
          {(errorInfo.statusCode === 401 || errorInfo.statusCode === 403) && (
            <div className="flex justify-center">
              <Button variant="primary" onClick={() => navigate('/login/professor')}>
                Professor Sign In
              </Button>
            </div>
          )}
        </div>
      )}

      {!loading && !errorInfo && homeQueue && organisingData && (
        <>
          <div className="flex flex-wrap gap-2 border-b border-kle-border-subtle pb-3">
            <Button
              type="button"
              size="sm"
              variant={activeTab === 'HOME_REVIEW' ? 'primary' : 'outline'}
              aria-pressed={activeTab === 'HOME_REVIEW'}
              onClick={() => setActiveTab('HOME_REVIEW')}
            >
              Home-College Review ({homeQueue.eventGroups.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={activeTab === 'ORGANISING_LISTS' ? 'primary' : 'outline'}
              aria-pressed={activeTab === 'ORGANISING_LISTS'}
              onClick={() => setActiveTab('ORGANISING_LISTS')}
            >
              Organising College Final Lists ({organisingData.events.filter((e) => e.hasSubmittedFinalList).length})
            </Button>
          </div>

          {activeTab === 'HOME_REVIEW' && (
            <section aria-label="Home-college shortlisting queue" className="space-y-5">
              <p className="text-sm text-kle-muted">
                Home college scope:{' '}
                <span className="font-semibold text-kle-navy">{homeQueue.homeCollegeName}</span>
              </p>

              {homeQueue.eventGroups.length === 0 ? (
                <EmptyState
                  title="No student registrations awaiting review"
                  description="When students from your home college register for events, their entries will be routed here for shortlisting."
                />
              ) : (
                homeQueue.eventGroups.map((group) => {
                  const isLocked = group.finalSubmission !== null;
                  const canSubmitFinal = !isLocked && group.counts.selected > 0;

                  return (
                    <Card key={group.eventId} padding="lg" className="space-y-5">
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                        <div className="space-y-1">
                          <MetadataRow
                            items={[
                              `Organised by ${group.organisingCollegeName}`,
                              `${group.counts.pending} Pending`,
                              `${group.counts.selected} Selected`,
                              `${group.counts.notSelected} Not Selected`,
                            ]}
                          />
                          <CardTitle as="h2">{group.eventName}</CardTitle>
                        </div>

                        <div className="shrink-0">
                          {isLocked && group.finalSubmission ? (
                            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-kle-success-text">
                              <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                              <span>
                                Final list submitted ({group.finalSubmission.selectedCount} Selected)
                              </span>
                            </span>
                          ) : (
                            <Button
                              variant="accent"
                              size="sm"
                              disabled={!canSubmitFinal || busyId === `submit-${group.eventId}`}
                              loading={busyId === `submit-${group.eventId}`}
                              onClick={() => setConfirmSubmitGroup(group)}
                            >
                              <Send className="h-4 w-4" aria-hidden="true" />
                              Submit Final List
                            </Button>
                          )}
                        </div>
                      </div>

                      {!isLocked && group.counts.selected === 0 && (
                        <p className="text-xs text-kle-muted">
                          Select at least one student or team to enable Submit Final List. Pending
                          and Not Selected entries are never sent to the organising college.
                        </p>
                      )}

                      {isLocked && group.finalSubmission && (
                        <AlertBanner
                          tone="success"
                          title="Final list submitted and locked"
                          description={`Submitted by ${group.finalSubmission.submittedByName} on ${formatTimestamp(group.finalSubmission.submittedAt)}. Only Selected entries were sent to ${group.organisingCollegeName}.`}
                        />
                      )}

                      <div className="space-y-3">
                        {group.registrations.map((reg) => {
                          const isCancelled = reg.status === 'CANCELLED';
                          const displayLabel =
                            reg.registrationType === 'TEAM'
                              ? reg.teamName ?? reg.fullName
                              : reg.fullName;

                          return (
                            <div
                              key={reg.registrationId}
                              className="rounded-lg border border-kle-border-subtle bg-kle-soft-grey/50 p-4 space-y-3"
                            >
                              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                                <div className="space-y-1">
                                  <p className="text-sm font-semibold text-kle-navy">
                                    {reg.registrationType === 'TEAM'
                                      ? `Team: ${reg.teamName ?? 'Unnamed Team'}`
                                      : reg.fullName}
                                  </p>
                                  <p className="text-xs text-kle-slate">
                                    {reg.registrationType === 'TEAM'
                                      ? `Team Leader: ${reg.leaderName ?? reg.fullName} · Reg. No.: ${reg.leaderRegisterNumber ?? reg.registerNumber} · Sem ${reg.leaderSemester ?? reg.semester} · ${reg.leaderPhone ?? reg.phoneNumber}`
                                      : `Reg. No.: ${reg.registerNumber} · Sem ${reg.semester} · ${reg.phoneNumber}`}
                                  </p>
                                  {reg.registrationType === 'TEAM' && (
                                    <div className="pt-1 space-y-1">
                                      <p className="flex items-center gap-1.5 text-xs font-medium text-kle-navy">
                                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                                        Team decision applies as one unit — no separate member decisions.
                                      </p>
                                      <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-kle-muted">
                                        {reg.members.map((member, idx) => (
                                          <li key={`${reg.registrationId}-mem-${idx}`}>
                                            {member.fullName}
                                            {member.registerNumber
                                              ? ` (${member.registerNumber})`
                                              : ''}
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                </div>

                                <div className="flex flex-col items-start gap-2 sm:items-end">
                                  <StatusLabel status={reg.status} />
                                  {!isLocked && !isCancelled && (
                                    <div className="flex flex-wrap gap-2">
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant={reg.status === 'SELECTED' ? 'primary' : 'outline'}
                                        disabled={busyId === reg.registrationId}
                                        onClick={() =>
                                          void handleDecision(
                                            reg.registrationId,
                                            'SELECTED',
                                            displayLabel,
                                          )
                                        }
                                      >
                                        Select{reg.registrationType === 'TEAM' ? ' Team' : ''}
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant={reg.status === 'NOT_SELECTED' ? 'danger' : 'outline'}
                                        disabled={busyId === reg.registrationId}
                                        onClick={() =>
                                          void handleDecision(
                                            reg.registrationId,
                                            'NOT_SELECTED',
                                            displayLabel,
                                          )
                                        }
                                      >
                                        Reject{reg.registrationType === 'TEAM' ? ' Team' : ''}
                                      </Button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </Card>
                  );
                })
              )}
            </section>
          )}

          {activeTab === 'ORGANISING_LISTS' && (
            <section aria-label="Organising college submitted final lists" className="space-y-5">
              <p className="text-sm text-kle-muted">
                Organising college scope:{' '}
                <span className="font-semibold text-kle-navy">
                  {organisingData.organisingCollegeName}
                </span>
                . Only explicitly submitted Selected entries appear here.
              </p>

              {organisingData.events.filter((evt) => evt.hasSubmittedFinalList).length === 0 ? (
                <EmptyState
                  title="No final selected lists received yet"
                  description="Participating home colleges must review their registrations and click Submit Final List before any list appears here."
                />
              ) : (
                organisingData.events
                  .filter((evt) => evt.hasSubmittedFinalList)
                  .map((evt) => (
                    <Card key={evt.eventId} padding="lg" className="space-y-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1">
                          <MetadataRow
                            items={[
                              `${evt.totalSelectedCount} Selected`,
                              `${evt.submittedColleges.length} home college(s) submitted`,
                            ]}
                          />
                          <CardTitle as="h2">{evt.eventName}</CardTitle>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            loading={busyId === `export-${evt.eventId}-xlsx`}
                            onClick={() => void handleExport(evt.eventId, 'xlsx')}
                          >
                            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                            Download XLSX
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            loading={busyId === `export-${evt.eventId}-pdf`}
                            onClick={() => void handleExport(evt.eventId, 'pdf')}
                          >
                            <FileText className="h-4 w-4" aria-hidden="true" />
                            Download PDF
                          </Button>
                        </div>
                      </div>

                      <div className="overflow-x-auto rounded-lg border border-kle-border-subtle">
                        <table className="w-full min-w-[680px] text-left text-sm">
                          <thead className="bg-kle-soft-grey text-xs font-semibold uppercase tracking-wide text-kle-navy">
                            <tr>
                              <th className="px-4 py-3">Home College</th>
                              <th className="px-4 py-3">Type</th>
                              <th className="px-4 py-3">Participant / Team</th>
                              <th className="px-4 py-3">Register No.</th>
                              <th className="px-4 py-3">Phone</th>
                              <th className="px-4 py-3">Sem</th>
                              <th className="px-4 py-3">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-kle-border-subtle bg-kle-white">
                            {evt.selectedEntries.map((entry) => (
                              <tr key={entry.registrationId}>
                                <td className="px-4 py-3 text-kle-slate">{entry.homeCollegeName}</td>
                                <td className="px-4 py-3 text-kle-slate">
                                  {entry.registrationType === 'TEAM' ? 'Team' : 'Individual'}
                                </td>
                                <td className="px-4 py-3 font-medium text-kle-navy">
                                  {entry.registrationType === 'TEAM' ? (
                                    <div>
                                      <p>{entry.teamName}</p>
                                      <p className="text-xs font-normal text-kle-muted">
                                        Leader: {entry.leaderName ?? entry.fullName}
                                        {entry.members.length > 0
                                          ? ` + ${entry.members.map((m) => m.fullName).join(', ')}`
                                          : ''}
                                      </p>
                                    </div>
                                  ) : (
                                    entry.fullName
                                  )}
                                </td>
                                <td className="px-4 py-3 text-kle-slate tabular-nums">
                                  {entry.leaderRegisterNumber ?? entry.registerNumber}
                                </td>
                                <td className="px-4 py-3 text-kle-slate tabular-nums">
                                  {entry.leaderPhone ?? entry.phoneNumber}
                                </td>
                                <td className="px-4 py-3 text-kle-slate tabular-nums">
                                  {entry.leaderSemester ?? entry.semester}
                                </td>
                                <td className="px-4 py-3 font-semibold text-kle-success-text">
                                  Selected
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-kle-muted">
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          Submitted by:{' '}
                          {evt.submittedColleges
                            .map(
                              (col) =>
                                `${col.homeCollegeName} (${formatTimestamp(col.submittedAt)})`,
                            )
                            .join(' · ')}
                        </span>
                      </div>
                    </Card>
                  ))
              )}
            </section>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirmSubmitGroup !== null}
        onClose={() => setConfirmSubmitGroup(null)}
        onConfirm={() => void handleConfirmSubmitFinalList()}
        title="Submit final selected list?"
        description={
          confirmSubmitGroup
            ? `You are about to send ${confirmSubmitGroup.counts.selected} Selected entr${confirmSubmitGroup.counts.selected === 1 ? 'y' : 'ies'} for "${confirmSubmitGroup.eventName}" to ${confirmSubmitGroup.organisingCollegeName}. Pending (${confirmSubmitGroup.counts.pending}) and Not Selected (${confirmSubmitGroup.counts.notSelected}) entries will NOT be sent. Once submitted, this list is locked.`
            : ''
        }
        confirmLabel="Submit Final List"
        cancelLabel="Review again"
      />
    </div>
  );
}
