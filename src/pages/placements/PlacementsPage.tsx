import {
  Award,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import { PlacementOpportunityCard } from '../../components/cinematic/PlacementOpportunityCard.tsx';
import { RevealOnScroll } from '../../components/cinematic/RevealOnScroll.tsx';
import { VerifiedCompanyLogoStrip } from '../../components/placements/VerifiedCompanyLogoStrip.tsx';
import { useAuth } from '../../modules/identity/AuthContext.tsx';
import {
  fetchPlacementsApi,
  type PlacementsListResponse,
} from '../../modules/placements/api.ts';
import { ApiClientError } from '../../shared/api/client.ts';
import { UserRole } from '../../shared/types/index.ts';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  MetadataRow,
  ResponsiveGrid,
  SectionHeader,
  TextInput,
} from '../../shared/ui/index.ts';

export function PlacementsPage() {
  const { navigate } = useRouter();
  const { user } = useAuth();
  const canManagePlacements = Boolean(
    user?.roles.some(
      (assignment) =>
        assignment.role === UserRole.TEACHER ||
        assignment.role === UserRole.PLACEMENT_REPRESENTATIVE ||
        assignment.role === UserRole.SUPER_ADMIN,
    ),
  );

  const [data, setData] = useState<PlacementsListResponse | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorInfo, setErrorInfo] = useState<{ message: string; statusCode: number } | null>(null);

  const loadPlacements = useCallback(async () => {
    setLoading(true);
    setErrorInfo(null);
    try {
      const result = await fetchPlacementsApi({ search, collegeId: 'ALL' });
      setData(result);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorInfo({ message: err.message, statusCode: err.statusCode });
      } else {
        setErrorInfo({
          message: err instanceof Error ? err.message : 'Unable to load placement information.',
          statusCode: 0,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void loadPlacements();
  }, [loadPlacements]);

  const anonymisedOutcomes =
    data?.outcomes.filter((o) => o.disclosureStatus === 'ANONYMISED') ?? [];
  const consentedNamedOutcomes =
    data?.outcomes.filter(
      (o) => o.disclosureStatus === 'APPROVED_NAMED' && o.studentDisplayName,
    ) ?? [];

  return (
    <div className="space-y-8">
      {/* Compact cinematic navy-to-amber banner keeping Placements strictly distinct from Events */}
      <section className="relative overflow-hidden rounded-2xl bg-[radial-gradient(ellipse_at_82%_18%,rgba(251,146,60,0.36),transparent_48%),linear-gradient(140deg,#0A1C3A_0%,#102A56_52%,#1E293B_100%)] px-6 py-8 text-kle-white shadow-xs sm:px-8 sm:py-10">
        <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-orange-200">
              Placement Cell · Separate from events
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-kle-white sm:text-4xl">
              Placements
            </h1>
            <p className="text-sm leading-relaxed text-slate-200 sm:text-base">
              Authorised placement drives, hiring stages, eligibility details, and privacy-safe placement results — kept separate from campus events.
            </p>
          </div>
          {canManagePlacements && (
            <Button
              variant="accent"
              size="sm"
              className="shrink-0 self-start sm:self-auto"
              onClick={() => navigate('/placements/manage')}
            >
              Manage Placements
            </Button>
          )}
        </div>
      </section>

      <AlertBanner
        tone="info"
        title="Mock placement data · Information-only listing"
        description="All records below are clearly labelled synthetic placeholders until official KLE Placement Cell data is supplied. Named placement results appear only when both college authorisation and student consent are recorded. Job applications and private student documents are excluded."
      />

      {/* Company Search */}
      <Card padding="md" className="rounded-2xl shadow-sm">
        <TextInput
          label="Search companies or roles"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by company name, drive title, or job role..."
        />
        {search.trim() !== '' && (
          <div className="mt-3 flex items-center justify-between gap-2 text-xs text-kle-muted">
            <span className="inline-flex items-center gap-1.5">
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              Showing filtered placement drives and authorised results.
            </span>
            <button
              type="button"
              onClick={() => setSearch('')}
              className="font-medium text-kle-navy hover:underline"
            >
              Clear search
            </button>
          </div>
        )}
      </Card>

      {loading && <LoadingState label="Loading placement drives and authorised results..." />}

      {!loading && errorInfo && (
        <div className="space-y-4">
          <ErrorState
            title={
              errorInfo.statusCode === 401 || errorInfo.statusCode === 403
                ? 'Sign in required'
                : 'Unable to load placements'
            }
            description={errorInfo.message}
            onRetry={
              errorInfo.statusCode === 401 || errorInfo.statusCode === 403
                ? undefined
                : () => void loadPlacements()
            }
          />
          {(errorInfo.statusCode === 401 || errorInfo.statusCode === 403) && (
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="primary" onClick={() => navigate('/login/student')}>
                Student Sign In
              </Button>
              <Button variant="secondary" onClick={() => navigate('/login/professor')}>
                Professor Sign In
              </Button>
            </div>
          )}
        </div>
      )}

      {!loading && !errorInfo && data && (
        <>
          {/* Placement Drives */}
          <section aria-label="Placement drives" className="space-y-4">
            <SectionHeader
              title="Placement drives"
              description={`${data.drives.length} published drive(s) matching your current filters.`}
            />

            {data.drives.length === 0 ? (
              <EmptyState
                title="No matching placement drives"
                description="Try adjusting your company or role search."
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSearch('')}
                  >
                    Show all drives
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {data.drives.map((drive, idx) => (
                  <RevealOnScroll key={drive.driveId} delayMs={idx * 55}>
                    <PlacementOpportunityCard
                      drive={drive}
                      onOpen={(driveId) =>
                        navigate(`/placements/${encodeURIComponent(driveId)}`)
                      }
                    />
                  </RevealOnScroll>
                ))}
              </div>
            )}
          </section>

          {/* Authorised Placement Results */}
          <section aria-label="Authorised placement results" className="space-y-4">
            <SectionHeader
              title="Authorised placement results"
              description="Aggregate outcomes are shown by default. Individual student names appear only with both college authorisation and student consent."
            />

            {anonymisedOutcomes.length === 0 && consentedNamedOutcomes.length === 0 ? (
              <EmptyState
                title="No authorised placement results yet"
                description="Verified placement outcomes will appear here once published by an authorised Professor or Principal."
              />
            ) : (
              <div className="space-y-4">
                {anonymisedOutcomes.length > 0 && (
                  <ResponsiveGrid columns={2}>
                    {anonymisedOutcomes.map((outcome) => (
                      <Card key={outcome.outcomeId} padding="md" className="space-y-1.5 rounded-2xl">
                        <MetadataRow
                          items={[
                            'Aggregate / Anonymised',
                            outcome.collegeName,
                            `Batch ${outcome.batchYear}`,
                          ]}
                        />
                        <p className="text-sm font-semibold text-kle-navy">
                          {outcome.companyName} — {outcome.roleTitle}
                        </p>
                        <p className="text-sm text-kle-slate tabular-nums">
                          {outcome.outcomeType}:{' '}
                          <span className="font-semibold text-kle-navy">
                            {outcome.aggregateCount}
                          </span>
                        </p>
                      </Card>
                    ))}
                  </ResponsiveGrid>
                )}

                {consentedNamedOutcomes.length > 0 && (
                  <Card padding="lg" className="space-y-3 rounded-2xl">
                    <div className="flex items-center gap-2 text-sm font-semibold text-kle-navy">
                      <ShieldCheck className="h-4 w-4 text-kle-success-text" aria-hidden="true" />
                      <span>Consent-verified student placements (Name, Department / Program, Course & Company only)</span>
                    </div>
                    <div className="overflow-x-auto rounded-lg border border-kle-border-subtle">
                      <table className="w-full min-w-[540px] text-left text-sm">
                        <thead className="bg-kle-soft-grey text-xs font-semibold uppercase tracking-wide text-kle-navy">
                          <tr>
                            <th className="px-4 py-2.5">Student Name</th>
                            <th className="px-4 py-2.5">Department / Program</th>
                            <th className="px-4 py-2.5">Course</th>
                            <th className="px-4 py-2.5">Company</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-kle-border-subtle bg-kle-white">
                          {consentedNamedOutcomes.map((outcome) => (
                            <tr key={outcome.outcomeId}>
                              <td className="px-4 py-2.5 font-medium text-kle-navy">
                                {outcome.studentDisplayName}
                              </td>
                              <td className="px-4 py-2.5 text-kle-slate">
                                {outcome.studentBranch}
                              </td>
                              <td className="px-4 py-2.5 text-kle-slate">
                                {outcome.studentCourse}
                              </td>
                              <td className="px-4 py-2.5 font-medium text-kle-navy">
                                <span className="inline-flex items-center gap-1.5">
                                  <Award className="h-3.5 w-3.5 text-kle-orange" aria-hidden="true" />
                                  {outcome.companyName}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                )}
              </div>
            )}
          </section>
        </>
      )}

      {/* v4.0 Bottom Horizontal Moving Carousel — strictly verified logos only (0 fabricated) */}
      <VerifiedCompanyLogoStrip companies={[]} />
    </div>
  );
}
