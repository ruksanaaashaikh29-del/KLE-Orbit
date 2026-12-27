import { ImagePlus } from 'lucide-react';
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import type { EventDisplayCategory } from '../../modules/events/api.ts';
import {
  createProfessorEventApi,
  fetchProfessorEventByIdApi,
  fetchProfessorEventsApi,
  proposePublishedEventEditApi,
  updateProfessorEventApi,
  uploadEventPosterApi,
  type EventFormInput,
  type WorkflowPublicationStatus,
} from '../../modules/events/workflowApi.ts';
import { ApiClientError } from '../../shared/api/client.ts';
import {
  AlertBanner,
  Button,
  Card,
  ErrorState,
  LoadingState,
  PageHeader,
  SelectField,
  TextArea,
  TextInput,
} from '../../shared/ui/index.ts';

function toLocalDateTimeInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function ProfessorEventFormPage({
  mode,
  eventId,
}: {
  mode: 'create' | 'edit';
  eventId?: string;
}) {
  const { navigate } = useRouter();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [assignedBranchName, setAssignedBranchName] = useState('');
  const [currentStatus, setCurrentStatus] = useState<WorkflowPublicationStatus | null>(null);
  const [reviewNote, setReviewNote] = useState<string | null>(null);

  const [form, setForm] = useState<EventFormInput>({
    title: '',
    displayCategory: 'TECHNICAL',
    eventType: '',
    description: '',
    startAt: '',
    endAt: '',
    venue: '',
    eligibilityText: '',
    organiserName: '',
    organiserContact: '',
    posterUrl: null,
    participationInstructions: '',
    seatInfo: '',
    teamSizeRule: '',
    changeSummary: '',
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [posterError, setPosterError] = useState<string | null>(null);

  const loadContext = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const overview = await fetchProfessorEventsApi();
      setAssignedBranchName(overview.assignedCollegeName);

      if (mode === 'edit') {
        if (!eventId) {
          setLoadError('Event identifier is missing.');
          return;
        }
        const existing = await fetchProfessorEventByIdApi(eventId);
        setCurrentStatus(existing.publicationStatus);
        setReviewNote(existing.reviewNote);
        setForm({
          title: existing.title,
          displayCategory: existing.displayCategory,
          eventType: existing.eventType,
          description: existing.description,
          startAt: toLocalDateTimeInput(existing.startAt),
          endAt: toLocalDateTimeInput(existing.endAt),
          venue: existing.venue,
          eligibilityText: existing.eligibilityText,
          organiserName: existing.organiserName,
          organiserContact: existing.organiserContact,
          posterUrl: existing.posterUrl,
          participationInstructions: existing.participationInstructions ?? '',
          seatInfo: existing.seatInfo ?? '',
          teamSizeRule: existing.teamSizeRule ?? '',
          changeSummary: '',
        });
      }
    } catch (err) {
      setLoadError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Unable to load the event form.',
      );
    } finally {
      setLoading(false);
    }
  }, [mode, eventId]);

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  const isPublished = currentStatus === 'PUBLISHED';
  const isResubmission = currentStatus === 'REJECTED' || currentStatus === 'NEEDS_CORRECTION';

  const handlePosterChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPosterError(null);
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setPosterError('Please upload a PNG, JPEG, or WEBP image file.');
      return;
    }
    if (file.size > 500 * 1024) {
      setPosterError('Poster file must be 500 KB or smaller in this mock stage.');
      return;
    }

    setUploadingPoster(true);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const uploaded = await uploadEventPosterApi({
        mimeType: file.type,
        dataBase64,
      });
      setForm((prev) => ({ ...prev, posterUrl: uploaded.posterUrl }));
    } catch (err) {
      setPosterError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Failed to upload event poster.',
      );
    } finally {
      setUploadingPoster(false);
    }
  };

  const handleSubmit = async (e: FormEvent, submitForApproval: boolean) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);
    setSuccessMessage(null);
    setFieldErrors({});

    const payload: EventFormInput = {
      ...form,
      startAt: form.startAt ? new Date(form.startAt).toISOString() : '',
      endAt: form.endAt ? new Date(form.endAt).toISOString() : '',
      submitForApproval,
    };

    try {
      if (mode === 'create') {
        const created = await createProfessorEventApi(payload);
        setSuccessMessage(
          submitForApproval
            ? `"${created.title}" submitted for Principal approval.`
            : `"${created.title}" saved as a private draft (not visible to students).`,
        );
        setTimeout(() => navigate('/professor/approval-status'), 500);
      } else if (isPublished && eventId) {
        const res = await proposePublishedEventEditApi(eventId, payload);
        setSuccessMessage(res.message);
      } else if (eventId) {
        const updated = await updateProfessorEventApi(eventId, payload);
        setCurrentStatus(updated.publicationStatus);
        setSuccessMessage(
          updated.publicationStatus === 'SUBMITTED'
            ? `"${updated.title}" saved and queued for Principal approval.`
            : `"${updated.title}" draft updated.`,
        );
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.details) {
        setFieldErrors(err.details);
      }
      setSubmitError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Unable to save the event.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingState label="Loading event editor..." />;
  }
  if (loadError) {
    return (
      <ErrorState title="Unable to open event form" description={loadError} onRetry={() => void loadContext()} />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          mode === 'create'
            ? 'Add Event'
            : isPublished
              ? 'Propose Changes to Published Event'
              : isResubmission
                ? 'Correct and Resubmit Event'
                : 'Edit Event'
        }
        description={`Organising college is set to ${assignedBranchName}.`}
        actions={
          <Button variant="outline" size="sm" onClick={() => navigate('/professor/approval-status')}>
            Approval status
          </Button>
        }
      />

      {isPublished && (
        <AlertBanner
          tone="warning"
          title="Major changes require Principal approval"
          description="Submitting changes here creates a pending edit proposal. Students will continue seeing the previously approved version until the Principal approves the update. If rejected, the approved version stays preserved."
        />
      )}

      {isResubmission && reviewNote && (
        <AlertBanner
          tone="error"
          title={`Previous review feedback (${currentStatus})`}
          description={reviewNote}
        />
      )}

      {currentStatus === 'SUBMITTED' && (
        <AlertBanner
          tone="info"
          title="Awaiting Principal approval"
          description="You can still edit this event while it awaits Principal review. Changes remain unpublished until approved."
        />
      )}

      {submitError && (
        <AlertBanner tone="error" title="Could not save event" description={submitError} />
      )}
      {successMessage && (
        <AlertBanner tone="success" title="Saved" description={successMessage} />
      )}

      <Card padding="lg">
        <form onSubmit={(e) => void handleSubmit(e, true)} className="space-y-5" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput
              label="Event name"
              required
              value={form.title}
              error={fieldErrors.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
            />
            <TextInput
              label="Organising college (locked)"
              value={assignedBranchName}
              disabled
              hint="Events are published under KLE College."
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Event category"
              required
              value={form.displayCategory}
              error={fieldErrors.displayCategory}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  displayCategory: e.target.value as EventDisplayCategory,
                }))
              }
              options={[
                { value: 'HACKATHON', label: 'Hackathons' },
                { value: 'TECHNICAL', label: 'Technical' },
                { value: 'CULTURAL', label: 'Cultural' },
              ]}
            />
            <TextInput
              label="Event type"
              required
              placeholder={form.displayCategory === 'HACKATHON' ? 'Hackathon' : 'Workshop, Seminar, Festival...'}
              value={form.eventType}
              error={fieldErrors.eventType}
              onChange={(e) => setForm((prev) => ({ ...prev, eventType: e.target.value }))}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput
              label="Start date and time"
              type="datetime-local"
              required
              value={form.startAt}
              error={fieldErrors.startAt}
              onChange={(e) => setForm((prev) => ({ ...prev, startAt: e.target.value }))}
            />
            <TextInput
              label="End date and time (optional)"
              type="datetime-local"
              value={form.endAt}
              error={fieldErrors.endAt}
              onChange={(e) => setForm((prev) => ({ ...prev, endAt: e.target.value }))}
            />
          </div>

          <TextInput
            label="Event venue"
            required
            hint="Keep the physical or online venue separate from the organising college."
            value={form.venue}
            error={fieldErrors.venue}
            onChange={(e) => setForm((prev) => ({ ...prev, venue: e.target.value }))}
          />

          <TextArea
            label="Description"
            required
            rows={4}
            value={form.description}
            error={fieldErrors.description}
            onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
          />

          <TextArea
            label="Eligibility / participation scope"
            required
            rows={2}
            value={form.eligibilityText}
            error={fieldErrors.eligibilityText}
            onChange={(e) => setForm((prev) => ({ ...prev, eligibilityText: e.target.value }))}
          />

          <TextArea
            label="Participation instructions (optional)"
            rows={3}
            value={form.participationInstructions}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, participationInstructions: e.target.value }))
            }
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput
              label="Seat information (optional)"
              value={form.seatInfo}
              onChange={(e) => setForm((prev) => ({ ...prev, seatInfo: e.target.value }))}
            />
            <TextInput
              label="Team-size rule (optional)"
              value={form.teamSizeRule}
              onChange={(e) => setForm((prev) => ({ ...prev, teamSizeRule: e.target.value }))}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput
              label="Organiser name"
              required
              value={form.organiserName}
              error={fieldErrors.organiserName}
              onChange={(e) => setForm((prev) => ({ ...prev, organiserName: e.target.value }))}
            />
            <TextInput
              label="Approved contact details"
              required
              value={form.organiserContact}
              error={fieldErrors.organiserContact}
              onChange={(e) => setForm((prev) => ({ ...prev, organiserContact: e.target.value }))}
            />
          </div>

          {/* Safe Poster Upload */}
          <div className="space-y-2 rounded-lg border border-kle-border-subtle bg-kle-soft-grey/50 p-4">
            <label
              htmlFor="event-poster-upload"
              className="flex items-center gap-2 text-sm font-medium text-kle-navy"
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              Event poster upload (PNG, JPEG, or WEBP · max 500 KB)
            </label>
            <input
              id="event-poster-upload"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void handlePosterChange(e)}
              disabled={uploadingPoster}
              className="block w-full text-sm text-kle-slate file:mr-4 file:rounded-lg file:border-0 file:bg-kle-navy file:px-3 file:py-2 file:text-xs file:font-medium file:text-kle-white hover:file:bg-kle-navy-hover"
            />
            {uploadingPoster && (
              <p className="text-xs text-kle-muted">Validating and uploading poster...</p>
            )}
            {posterError && (
              <p role="alert" className="text-xs font-medium text-kle-error-text">
                {posterError}
              </p>
            )}
            {form.posterUrl && (
              <div className="mt-3 flex flex-wrap items-start gap-4">
                <img
                  src={form.posterUrl}
                  alt="Uploaded event poster preview"
                  className="h-28 w-44 rounded-lg border border-kle-border object-cover"
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setForm((prev) => ({ ...prev, posterUrl: null }))}
                >
                  Remove poster
                </Button>
              </div>
            )}
          </div>

          {isPublished && (
            <TextInput
              label="Summary of proposed changes (optional)"
              placeholder="Briefly explain why this published event needs updating"
              value={form.changeSummary ?? ''}
              onChange={(e) => setForm((prev) => ({ ...prev, changeSummary: e.target.value }))}
            />
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-kle-border-subtle pt-5">
            {isPublished ? (
              <Button type="submit" variant="primary" loading={submitting}>
                Submit proposed changes for Principal approval
              </Button>
            ) : (
              <>
                <Button type="submit" variant="primary" loading={submitting}>
                  {isResubmission
                    ? 'Resubmit for Principal approval'
                    : currentStatus === 'SUBMITTED'
                      ? 'Save updates (keep pending approval)'
                      : 'Submit for Principal approval'}
                </Button>
                {currentStatus !== 'SUBMITTED' && (
                  <Button
                    type="button"
                    variant="secondary"
                    loading={submitting}
                    onClick={(e) => void handleSubmit(e as unknown as FormEvent, false)}
                  >
                    Save as draft
                  </Button>
                )}
              </>
            )}
            <Button type="button" variant="outline" onClick={() => navigate('/professor/events')}>
              Cancel
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
