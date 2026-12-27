import {
  Building2,
  ClipboardCheck,
  MapPin,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import {
  fetchPlacementDriveDetailApi,
  type PlacementDetailResponse,
} from '../../modules/placements/api.ts';
import { ApiClientError } from '../../shared/api/client.ts';
import {
  AlertBanner,
  Button,
  Card,
  CardTitle,
  ErrorState,
  LoadingState,
  MetadataRow,
  PageHeader,
  SectionHeader,
} from '../../shared/ui/index.ts';

export function PlacementDetailsPage({ driveId }: { driveId?: string }) {
  const { navigate } = useRouter();
  const [data, setData] = useState<PlacementDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorInfo, setErrorInfo] = useState<{ message: string; statusCode: number } | null>(null);

  const loadDetail = useCallback(async () => {
    if (!driveId) {
      setLoading(false);
      setErrorInfo({ message: 'No placement drive identifier was provided.', statusCode: 400 });
      return;
    }

    setLoading(true);
    setErrorInfo(null);
    try {
      const result = await fetchPlacementDriveDetailApi(driveId);
      setData(result);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorInfo({ message: err.message, statusCode: err.statusCode });
      } else {
        setErrorInfo({
          message: err instanceof Error ? err.message : 'Unable to load placement drive details.',
          statusCode: 0,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [driveId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  if (loading) {
    return <LoadingState label="Loading placement drive details..." />;
  }

  if (errorInfo) {
    const isAuthError = errorInfo.statusCode === 401 || errorInfo.statusCode === 403;
    return (
      <div className="space-y-5">
        <ErrorState
          title={
            isAuthError
              ? 'Sign in required'
              : errorInfo.statusCode === 404
                ? 'Placement drive unavailable'
                : 'Unable to load placement drive'
          }
          description={errorInfo.message}
          onRetry={isAuthError || errorInfo.statusCode === 404 ? undefined : () => void loadDetail()}
        />
        <div className="flex justify-center gap-3">
          <Button variant="secondary" onClick={() => navigate('/placements')}>
            Back to Placements
          </Button>
        </div>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const { drive, outcomes } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title={drive.companyName}
        description={`${drive.roleTitle} · ${drive.hostCollegeName}`}
        actions={
          <Button variant="outline" size="sm" onClick={() => navigate('/placements')}>
            All placements
          </Button>
        }
      />

      {drive.isSyntheticSample && (
        <AlertBanner
          tone="info"
          title="Mock placement record"
          description="This placement drive uses clearly labelled synthetic placeholder data. This platform provides authorised placement information only and does not accept job applications."
        />
      )}

      <Card padding="lg" className="space-y-5">
        <MetadataRow
          items={[
            drive.driveStatus,
            drive.employmentType ?? '',
            drive.isSyntheticSample ? 'Sample data' : '',
          ]}
        />

        <dl className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-kle-border-subtle bg-kle-soft-grey/60 p-4">
            <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-kle-muted">
              <Building2 className="h-4 w-4 text-kle-navy" aria-hidden="true" />
              Organising college
            </dt>
            <dd className="mt-1.5 text-sm font-semibold text-kle-navy">
              {drive.hostCollegeOfficialName}
            </dd>
          </div>

          <div className="rounded-lg border border-kle-border-subtle bg-kle-soft-grey/60 p-4">
            <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-kle-muted">
              <Wallet className="h-4 w-4 text-kle-navy" aria-hidden="true" />
              Salary / Stipend
            </dt>
            <dd className="mt-1.5 text-sm font-semibold text-kle-navy">
              {drive.compensationDetails ?? 'Not supplied yet'}
            </dd>
          </div>

          <div className="rounded-lg border border-kle-border-subtle bg-kle-soft-grey/60 p-4">
            <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-kle-muted">
              <MapPin className="h-4 w-4 text-kle-navy" aria-hidden="true" />
              Work location
            </dt>
            <dd className="mt-1.5 text-sm text-kle-slate">
              {drive.workLocation ?? 'Not supplied yet'}
            </dd>
          </div>

          <div className="rounded-lg border border-kle-border-subtle bg-kle-soft-grey/60 p-4">
            <dt className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-kle-muted">
              <ClipboardCheck className="h-4 w-4 text-kle-navy" aria-hidden="true" />
              Eligibility
            </dt>
            <dd className="mt-1.5 text-sm text-kle-slate">
              {drive.eligibilityDetails ?? 'Pending official eligibility criteria'}
            </dd>
          </div>
        </dl>

        <section className="space-y-2 border-t border-kle-border-subtle pt-5">
          <CardTitle as="h2">Role description</CardTitle>
          <p className="text-sm leading-relaxed text-kle-slate">{drive.roleDescription}</p>
        </section>
      </Card>

      {/* Four Hiring Process Groups: Pre-placement, Screening Process, Interview Stages, Offers / Results */}
      <section aria-label="Hiring process stages" className="space-y-4">
        <SectionHeader
          title="Selection process & stages"
          description="Official screening process, interview stages, and offers/results summary."
        />
        <div className="grid gap-4 md:grid-cols-2">
          {drive.stages.map((stage) => (
            <Card key={stage.stageId} padding="md" className="space-y-2">
              <MetadataRow
                items={[
                  `Stage ${stage.stageOrder}`,
                  stage.isConfirmed ? 'Confirmed' : 'Pending confirmation',
                ]}
              />
              <CardTitle as="h3">{stage.stageName}</CardTitle>
              <p className="text-sm leading-relaxed text-kle-slate">{stage.description}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Authorised Outcomes for this Drive */}
      <section aria-label="Authorised placement results for this drive" className="space-y-4">
        <SectionHeader
          title="Offers / authorised placement results"
          description="Only aggregate outcomes or consent-verified student placements (name, department / program, course, company) are displayed."
        />
        {outcomes.length === 0 ? (
          <AlertBanner
            tone="info"
            title="Results not yet published"
            description="Authorised placement outcomes for this drive will be displayed here once published by an authorised Professor or Principal."
          />
        ) : (
          <div className="space-y-3">
            {outcomes.map((outcome) => (
              <Card key={outcome.outcomeId} padding="md" className="space-y-1.5">
                {outcome.disclosureStatus === 'APPROVED_NAMED' && outcome.studentDisplayName ? (
                  <>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-kle-success-text">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      <span>Authorised &amp; Consented Result</span>
                    </div>
                    <p className="text-sm font-semibold text-kle-navy">
                      {outcome.studentDisplayName} — {outcome.companyName}
                    </p>
                    <p className="text-xs text-kle-slate">
                      Program: {outcome.studentBranch} · Course: {outcome.studentCourse}
                    </p>
                  </>
                ) : (
                  <>
                    <MetadataRow
                      items={['Aggregate / Anonymised', `Batch ${outcome.batchYear}`]}
                    />
                    <p className="text-sm text-kle-slate tabular-nums">
                      {outcome.outcomeType}:{' '}
                      <span className="font-semibold text-kle-navy">{outcome.aggregateCount}</span>
                    </p>
                  </>
                )}
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
