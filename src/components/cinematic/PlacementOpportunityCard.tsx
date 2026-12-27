import { ArrowRight, Briefcase, CalendarClock, CheckCircle2, Wrench } from 'lucide-react';
import type { PlacementDriveDto } from '../../modules/placements/api.ts';

/**
 * Editorial placement drive card matching KLE Connect's rounded 22px elevation language.
 * Displays verified/available fields only: Company name, Job role, Required skills,
 * Eligibility criteria, Recruitment date / deadline, and Application info / link.
 */
export function PlacementOpportunityCard({
  drive,
  onOpen,
}: {
  drive: PlacementDriveDto;
  onOpen: (driveId: string) => void;
}) {
  const screeningSummary =
    drive.stages.find((s) => s.stageType === 'SCREENING_ASSESSMENT')?.description ?? null;

  return (
    <article
      onClick={() => onOpen(drive.driveId)}
      className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-[22px] border border-kle-border-subtle bg-white shadow-[0_12px_30px_-20px_rgba(16,42,86,0.28)] transition-all duration-300 ease-out hover:-translate-y-1.5 hover:border-kle-navy/25 hover:shadow-[0_22px_44px_-22px_rgba(16,42,86,0.38)]"
    >
      <div className="relative flex flex-col gap-1.5 overflow-hidden bg-[radial-gradient(ellipse_at_88%_15%,rgba(249,115,22,0.38),transparent_58%),linear-gradient(135deg,#0B1E3E_0%,#102A56_65%,#1E3A6E_100%)] p-5 text-kle-white">
        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold tracking-wide text-orange-200/95">
          <span className="truncate">
            {drive.isSyntheticSample ? 'Sample Company Record' : 'Placement Drive'}
          </span>
          <span className="shrink-0 whitespace-nowrap text-white/85">{drive.driveStatus}</span>
        </div>
        <h3 className="font-display text-[1.45rem] leading-tight font-normal text-kle-white">
          {drive.companyName}
        </h3>
        <p className="text-sm font-medium text-slate-100/90">{drive.roleTitle}</p>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <dl className="space-y-2.5 text-xs leading-relaxed text-kle-slate sm:text-sm">
          <div className="flex items-start gap-2.5">
            <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-kle-orange-text" aria-hidden="true" />
            <span>
              <span className="font-semibold text-kle-navy">Required skills:</span>{' '}
              {screeningSummary || 'See official drive details'}
            </span>
          </div>
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-kle-orange-text" aria-hidden="true" />
            <span>
              <span className="font-semibold text-kle-navy">Eligibility:</span>{' '}
              {drive.eligibilityDetails ?? 'Not supplied'}
            </span>
          </div>
          <div className="flex items-start gap-2.5">
            <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-kle-orange-text" aria-hidden="true" />
            <span>
              <span className="font-semibold text-kle-navy">Recruitment date / deadline:</span>{' '}
              Not supplied yet
            </span>
          </div>
          <div className="flex items-start gap-2.5">
            <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-kle-orange-text" aria-hidden="true" />
            <span>
              <span className="font-semibold text-kle-navy">Application info:</span>{' '}
              Information-only listing (no in-platform submission)
            </span>
          </div>
        </dl>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-kle-border-subtle pt-4">
          <span className="text-xs font-medium text-kle-muted tabular-nums">
            {drive.stages.length} {drive.stages.length === 1 ? 'stage' : 'stages'}
            {drive.isSyntheticSample ? ' · Sample data' : ''}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen(drive.driveId);
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-kle-light-blue px-4 py-1.5 text-xs font-bold text-kle-navy transition-colors duration-200 group-hover:bg-kle-navy group-hover:text-kle-white"
          >
            <span>View Details</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </article>
  );
}
