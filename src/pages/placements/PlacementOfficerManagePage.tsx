import { Award, Briefcase, Plus, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import {
  createPlacementDriveApi,
  createPlacementOutcomeApi,
  fetchPlacementManageOverviewApi,
  updatePlacementDriveApi,
  updatePlacementOutcomeApi,
  type ManagedPlacementOutcomeDto,
  type PlacementDriveDto,
  type PlacementManageOverviewResponse,
} from '../../modules/placements/api.ts';
import { ApiClientError } from '../../shared/api/client.ts';
import {
  AlertBanner,
  Button,
  Card,
  CardTitle,
  CheckboxField,
  ErrorState,
  LoadingState,
  MetadataRow,
  PageHeader,
  SelectField,
  TextArea,
  TextInput,
} from '../../shared/ui/index.ts';

type ManageTab = 'DRIVES' | 'RESULTS';

export function PlacementOfficerManagePage() {
  const { navigate } = useRouter();
  const [tab, setTab] = useState<ManageTab>('DRIVES');
  const [overview, setOverview] = useState<PlacementManageOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorInfo, setErrorInfo] = useState<{ message: string; statusCode: number } | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Drive form state
  const [editingDriveId, setEditingDriveId] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [hostCollegeId, setHostCollegeId] = useState('');
  const [eligibilityDetails, setEligibilityDetails] = useState('');
  const [compensationDetails, setCompensationDetails] = useState('');
  const [workLocation, setWorkLocation] = useState('');
  const [employmentType, setEmploymentType] = useState('');
  const [screeningDetails, setScreeningDetails] = useState('');
  const [interviewDetails, setInterviewDetails] = useState('');
  const [offerDetails, setOfferDetails] = useState('');
  const [driveStatus, setDriveStatus] = useState('UPCOMING');
  const [publicationStatus, setPublicationStatus] = useState<'PUBLISHED' | 'DRAFT'>('PUBLISHED');

  // Outcome form state
  const [editingOutcomeId, setEditingOutcomeId] = useState<string | null>(null);
  const [outDriveId, setOutDriveId] = useState('');
  const [outCompanyName, setOutCompanyName] = useState('');
  const [outRoleTitle, setOutRoleTitle] = useState('');
  const [outType, setOutType] = useState('Selected');
  const [outBatchYear, setOutBatchYear] = useState('2026');
  const [outCount, setOutCount] = useState('1');
  const [outDisclosure, setOutDisclosure] = useState<'ANONYMISED' | 'APPROVED_NAMED' | 'PRIVATE'>(
    'ANONYMISED',
  );
  const [outStudentName, setOutStudentName] = useState('');
  const [outStudentBranch, setOutStudentBranch] = useState('');
  const [outStudentCourse, setOutStudentCourse] = useState('');
  const [outCollegeAuth, setOutCollegeAuth] = useState(false);
  const [outStudentConsent, setOutStudentConsent] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorInfo(null);
    try {
      const data = await fetchPlacementManageOverviewApi();
      setOverview(data);
      setHostCollegeId((prev) => prev || data.assignedCollegeId || data.colleges[0]?.collegeId || '');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorInfo({ message: err.message, statusCode: err.statusCode });
      } else {
        setErrorInfo({
          message: err instanceof Error ? err.message : 'Unable to load placement management workspace.',
          statusCode: 0,
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  function startEditDrive(drive: PlacementDriveDto) {
    setEditingDriveId(drive.driveId);
    setCompanyName(drive.companyName);
    setRoleTitle(drive.roleTitle);
    setRoleDescription(drive.roleDescription);
    setHostCollegeId(drive.hostCollegeId);
    setEligibilityDetails(drive.eligibilityDetails ?? '');
    setCompensationDetails(drive.compensationDetails ?? '');
    setWorkLocation(drive.workLocation ?? '');
    setEmploymentType(drive.employmentType ?? '');
    setScreeningDetails(
      drive.stages.find((s) => s.stageType === 'SCREENING_ASSESSMENT')?.description ?? '',
    );
    setInterviewDetails(drive.stages.find((s) => s.stageType === 'INTERVIEW')?.description ?? '');
    setOfferDetails(drive.stages.find((s) => s.stageType === 'OFFER_OUTCOME')?.description ?? '');
    setDriveStatus(drive.driveStatus);
    setPublicationStatus(drive.publicationStatus === 'DRAFT' ? 'DRAFT' : 'PUBLISHED');
    setFeedback(null);
  }

  function resetDriveForm() {
    setEditingDriveId(null);
    setCompanyName('');
    setRoleTitle('');
    setRoleDescription('');
    setEligibilityDetails('');
    setCompensationDetails('');
    setWorkLocation('');
    setEmploymentType('');
    setScreeningDetails('');
    setInterviewDetails('');
    setOfferDetails('');
    setDriveStatus('UPCOMING');
    setPublicationStatus('PUBLISHED');
  }

  async function handleSaveDrive(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        companyName,
        roleTitle,
        roleDescription,
        hostCollegeId: overview?.isMainAdmin ? hostCollegeId : undefined,
        eligibilityDetails: eligibilityDetails || undefined,
        compensationDetails: compensationDetails || undefined,
        workLocation: workLocation || undefined,
        employmentType: employmentType || undefined,
        screeningDetails: screeningDetails || undefined,
        interviewDetails: interviewDetails || undefined,
        offerDetails: offerDetails || undefined,
        driveStatus,
        publicationStatus,
      };
      if (editingDriveId) {
        await updatePlacementDriveApi(editingDriveId, payload);
        setFeedback({ tone: 'success', text: `Placement drive "${companyName}" updated.` });
      } else {
        await createPlacementDriveApi(payload);
        setFeedback({ tone: 'success', text: `Placement drive "${companyName}" added.` });
      }
      resetDriveForm();
      await loadOverview();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to save placement drive.',
      });
    } finally {
      setSaving(false);
    }
  }

  function startEditOutcome(outcome: ManagedPlacementOutcomeDto) {
    setEditingOutcomeId(outcome.outcomeId);
    setOutDriveId(outcome.driveId ?? '');
    setOutCompanyName(outcome.companyName);
    setOutRoleTitle(outcome.roleTitle);
    setOutType(outcome.outcomeType);
    setOutBatchYear(String(outcome.batchYear));
    setOutCount(String(outcome.aggregateCount));
    setOutDisclosure(outcome.disclosureStatus);
    setOutStudentName(outcome.studentDisplayName ?? '');
    setOutStudentBranch(outcome.studentBranch ?? '');
    setOutStudentCourse(outcome.studentCourse ?? '');
    setOutCollegeAuth(outcome.collegeAuthorised === true);
    setOutStudentConsent(outcome.studentConsentGiven === true);
    setFeedback(null);
  }

  function resetOutcomeForm() {
    setEditingOutcomeId(null);
    setOutDriveId('');
    setOutCompanyName('');
    setOutRoleTitle('');
    setOutType('Selected');
    setOutBatchYear('2026');
    setOutCount('1');
    setOutStudentName('');
    setOutStudentBranch('');
    setOutStudentCourse('');
    setOutCollegeAuth(false);
    setOutStudentConsent(false);
    setOutDisclosure('ANONYMISED');
  }

  async function handleSaveOutcome(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        driveId: outDriveId || undefined,
        companyName: outCompanyName,
        roleTitle: outRoleTitle,
        outcomeType: outType,
        batchYear: Number.parseInt(outBatchYear, 10),
        aggregateCount: Number.parseInt(outCount, 10),
        disclosureStatus: outDisclosure,
        studentDisplayName: outDisclosure === 'APPROVED_NAMED' ? outStudentName : undefined,
        studentBranch: outDisclosure === 'APPROVED_NAMED' ? outStudentBranch : undefined,
        studentCourse: outDisclosure === 'APPROVED_NAMED' ? outStudentCourse : undefined,
        collegeAuthorised: outCollegeAuth,
        studentConsentGiven: outStudentConsent,
      };
      if (editingOutcomeId) {
        await updatePlacementOutcomeApi(editingOutcomeId, payload);
        setFeedback({ tone: 'success', text: 'Placement result updated.' });
      } else {
        await createPlacementOutcomeApi(payload);
        setFeedback({ tone: 'success', text: 'Placement result recorded.' });
      }
      resetOutcomeForm();
      await loadOverview();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to save placement result.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Placement Management"
        description={
          overview
            ? 'Manage authorised placement drives and consent-verified placement results for KLE College.'
            : 'Add and update authorised placement drives and privacy-safe placement results.'
        }
        actions={
          <Button variant="outline" size="sm" onClick={() => navigate('/placements')}>
            View Placements Page
          </Button>
        }
      />

      <AlertBanner
        tone="info"
        title="Privacy protection active · Mock storage"
        description="Never enter marks, marksheets, personal contact details, home addresses, or private student documents. Named placement results require BOTH college authorisation AND explicit student consent. Main Admin and Principal controls remain separate."
      />

      {feedback && (
        <AlertBanner
          tone={feedback.tone}
          title={feedback.tone === 'success' ? 'Saved' : 'Unable to save'}
          description={feedback.text}
        />
      )}

      {loading && <LoadingState label="Verifying placement management permissions..." />}

      {!loading && errorInfo && (
        <ErrorState
          title={
            errorInfo.statusCode === 401 || errorInfo.statusCode === 403
              ? 'Professor or Principal access required'
              : 'Unable to load management workspace'
          }
          description={errorInfo.message}
          onRetry={
            errorInfo.statusCode === 401 || errorInfo.statusCode === 403
              ? undefined
              : () => void loadOverview()
          }
        />
      )}

      {!loading && !errorInfo && overview && (
        <>
          <div className="flex flex-wrap gap-2 border-b border-kle-border-subtle pb-3">
            <Button
              type="button"
              size="sm"
              variant={tab === 'DRIVES' ? 'primary' : 'outline'}
              aria-pressed={tab === 'DRIVES'}
              onClick={() => setTab('DRIVES')}
            >
              <Briefcase className="h-4 w-4" aria-hidden="true" />
              Manage Drives ({overview.drives.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={tab === 'RESULTS' ? 'primary' : 'outline'}
              aria-pressed={tab === 'RESULTS'}
              onClick={() => setTab('RESULTS')}
            >
              <Award className="h-4 w-4" aria-hidden="true" />
              Manage Results ({overview.outcomes.length})
            </Button>
          </div>

          {tab === 'DRIVES' && (
            <div className="space-y-6">
              <Card padding="lg" className="space-y-4">
                <CardTitle as="h2">
                  {editingDriveId ? 'Edit placement drive' : 'Add placement drive'}
                </CardTitle>
                <form onSubmit={(e) => void handleSaveDrive(e)} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextInput
                      label="Company Name"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      required
                    />
                    <TextInput
                      label="Job Role"
                      value={roleTitle}
                      onChange={(e) => setRoleTitle(e.target.value)}
                      required
                    />
                    <TextInput
                      label="Salary / Stipend (if supplied)"
                      value={compensationDetails}
                      onChange={(e) => setCompensationDetails(e.target.value)}
                      placeholder="Optional"
                    />
                    <TextInput
                      label="Work Location"
                      value={workLocation}
                      onChange={(e) => setWorkLocation(e.target.value)}
                      placeholder="Optional"
                    />
                    <TextInput
                      label="Employment Type"
                      value={employmentType}
                      onChange={(e) => setEmploymentType(e.target.value)}
                      placeholder="Optional (e.g. Full-time / Internship)"
                    />
                    <SelectField
                      label="Drive Status"
                      value={driveStatus}
                      onChange={(e) => setDriveStatus(e.target.value)}
                      options={[
                        { value: 'UPCOMING', label: 'Upcoming' },
                        { value: 'ONGOING', label: 'Ongoing' },
                        { value: 'COMPLETED', label: 'Completed' },
                        { value: 'POSTPONED', label: 'Postponed' },
                      ]}
                    />
                    <SelectField
                      label="Visibility"
                      value={publicationStatus}
                      onChange={(e) =>
                        setPublicationStatus(e.target.value === 'DRAFT' ? 'DRAFT' : 'PUBLISHED')
                      }
                      options={[
                        { value: 'PUBLISHED', label: 'Published' },
                        { value: 'DRAFT', label: 'Draft' },
                      ]}
                    />
                  </div>
                  <TextArea
                    label="Role Description"
                    value={roleDescription}
                    onChange={(e) => setRoleDescription(e.target.value)}
                    rows={3}
                    required
                  />
                  <TextArea
                    label="Eligibility Criteria"
                    value={eligibilityDetails}
                    onChange={(e) => setEligibilityDetails(e.target.value)}
                    rows={2}
                  />
                  <div className="grid gap-4 sm:grid-cols-3">
                    <TextArea
                      label="Screening Process"
                      value={screeningDetails}
                      onChange={(e) => setScreeningDetails(e.target.value)}
                      rows={2}
                    />
                    <TextArea
                      label="Interview Stages"
                      value={interviewDetails}
                      onChange={(e) => setInterviewDetails(e.target.value)}
                      rows={2}
                    />
                    <TextArea
                      label="Offers / Results Notes"
                      value={offerDetails}
                      onChange={(e) => setOfferDetails(e.target.value)}
                      rows={2}
                    />
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Button type="submit" variant="accent" loading={saving}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      {editingDriveId ? 'Update drive' : 'Add drive'}
                    </Button>
                    {editingDriveId && (
                      <Button type="button" variant="outline" onClick={resetDriveForm}>
                        Cancel edit
                      </Button>
                    )}
                  </div>
                </form>
              </Card>

              <div className="space-y-3">
                {overview.drives.map((drive) => (
                  <Card key={drive.driveId} padding="md" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <MetadataRow
                        items={[drive.publicationStatus, drive.driveStatus, drive.hostCollegeName]}
                      />
                      <p className="text-sm font-semibold text-kle-navy">
                        {drive.companyName} — {drive.roleTitle}
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => startEditDrive(drive)}>
                      Edit drive
                    </Button>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {tab === 'RESULTS' && (
            <div className="space-y-6">
              <Card padding="lg" className="space-y-4">
                <CardTitle as="h2">
                  {editingOutcomeId ? 'Edit placement result' : 'Add placement result'}
                </CardTitle>
                <form onSubmit={(e) => void handleSaveOutcome(e)} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <SelectField
                      label="Linked Drive (optional)"
                      value={outDriveId}
                      onChange={(e) => {
                        setOutDriveId(e.target.value);
                        const match = overview.drives.find((d) => d.driveId === e.target.value);
                        if (match) {
                          setOutCompanyName(match.companyName);
                          setOutRoleTitle(match.roleTitle);
                        }
                      }}
                      options={[
                        { value: '', label: 'None / General result' },
                        ...overview.drives.map((d) => ({
                          value: d.driveId,
                          label: `${d.companyName} (${d.roleTitle})`,
                        })),
                      ]}
                    />
                    <SelectField
                      label="Disclosure Level"
                      value={outDisclosure}
                      onChange={(e) =>
                        setOutDisclosure(
                          e.target.value as 'ANONYMISED' | 'APPROVED_NAMED' | 'PRIVATE',
                        )
                      }
                      options={[
                        { value: 'ANONYMISED', label: 'Aggregate / Anonymised (Default)' },
                        { value: 'APPROVED_NAMED', label: 'Named (Requires Auth + Consent)' },
                        { value: 'PRIVATE', label: 'Private (Hidden from students)' },
                      ]}
                    />
                    <TextInput
                      label="Company Name"
                      value={outCompanyName}
                      onChange={(e) => setOutCompanyName(e.target.value)}
                      required
                    />
                    <TextInput
                      label="Job Role"
                      value={outRoleTitle}
                      onChange={(e) => setOutRoleTitle(e.target.value)}
                      required
                    />
                    <TextInput
                      label="Outcome Type"
                      value={outType}
                      onChange={(e) => setOutType(e.target.value)}
                      required
                    />
                    <TextInput
                      label="Batch Year"
                      type="number"
                      value={outBatchYear}
                      onChange={(e) => setOutBatchYear(e.target.value)}
                      required
                    />
                    <TextInput
                      label="Selected Count"
                      type="number"
                      value={outCount}
                      onChange={(e) => setOutCount(e.target.value)}
                      required
                    />
                  </div>

                  {outDisclosure === 'APPROVED_NAMED' && (
                    <div className="space-y-4 rounded-lg border border-kle-border-subtle bg-kle-soft-grey/60 p-4">
                      <p className="flex items-center gap-2 text-xs font-semibold text-kle-navy">
                        <ShieldCheck className="h-4 w-4 text-kle-success-text" aria-hidden="true" />
                        Only Student Name, Department / Program, Course, and Company may be published.
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <CheckboxField
                          label="College authorisation established"
                          checked={outCollegeAuth}
                          onChange={(e) => setOutCollegeAuth(e.target.checked)}
                        />
                        <CheckboxField
                          label="Explicit student consent established"
                          checked={outStudentConsent}
                          onChange={(e) => setOutStudentConsent(e.target.checked)}
                        />
                      </div>
                      <div className="grid gap-4 sm:grid-cols-3">
                        <TextInput
                          label="Student Name"
                          value={outStudentName}
                          onChange={(e) => setOutStudentName(e.target.value)}
                          disabled={!outCollegeAuth || !outStudentConsent}
                          required
                        />
                        <TextInput
                          label="Department / Program"
                          value={outStudentBranch}
                          onChange={(e) => setOutStudentBranch(e.target.value)}
                          disabled={!outCollegeAuth || !outStudentConsent}
                          required
                        />
                        <TextInput
                          label="Course"
                          value={outStudentCourse}
                          onChange={(e) => setOutStudentCourse(e.target.value)}
                          disabled={!outCollegeAuth || !outStudentConsent}
                          required
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3">
                    <Button type="submit" variant="accent" loading={saving}>
                      {editingOutcomeId ? 'Update placement result' : 'Save placement result'}
                    </Button>
                    {editingOutcomeId && (
                      <Button type="button" variant="outline" onClick={resetOutcomeForm}>
                        Cancel edit
                      </Button>
                    )}
                  </div>
                </form>
              </Card>

              <div className="space-y-3">
                {overview.outcomes.map((outcome) => (
                  <Card
                    key={outcome.outcomeId}
                    padding="md"
                    className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <MetadataRow
                        items={[outcome.disclosureStatus, outcome.collegeName, `Batch ${outcome.batchYear}`]}
                      />
                      <p className="text-sm font-semibold text-kle-navy">
                        {outcome.companyName} — {outcome.roleTitle}
                      </p>
                      <p className="text-xs text-kle-slate">
                        {outcome.disclosureStatus === 'APPROVED_NAMED' && outcome.studentDisplayName
                          ? `${outcome.studentDisplayName} · ${outcome.studentBranch} · ${outcome.studentCourse}`
                          : `${outcome.outcomeType}: ${outcome.aggregateCount}`}
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => startEditOutcome(outcome)}>
                      Edit result
                    </Button>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
