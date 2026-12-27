import { Building2, Pause, Play, ShieldCheck } from 'lucide-react';
import { useState } from 'react';

export interface VerifiedHiringCompany {
  companyId: string;
  companyName: string;
  logoUrl: string;
  verificationNote: string;
}

/**
 * v4.0 Bottom Horizontal Moving Carousel of up to 5 VERIFIED hiring-company logos.
 *
 * Strict rule from v4.0 PRD/TRS:
 * - Only render companies with verified college-hiring association AND genuine logo assets.
 * - Never invent company names, logos, or partnerships to fill 5 slots.
 * - If fewer than 5 (including 0) are verified, show only the verified set.
 */
export function VerifiedCompanyLogoStrip({
  companies = [],
}: {
  companies?: readonly VerifiedHiringCompany[];
}) {
  const [paused, setPaused] = useState(false);
  const verified = companies.slice(0, 5);

  return (
    <section
      aria-label="Verified hiring companies"
      className="space-y-3 rounded-2xl border border-kle-border-subtle bg-kle-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-kle-navy" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-kle-navy">
            Verified Hiring Companies (up to 5)
          </h2>
        </div>

        {verified.length > 0 && (
          <button
            type="button"
            onClick={() => setPaused((prev) => !prev)}
            aria-pressed={paused}
            className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-kle-border-subtle bg-kle-soft-grey px-2.5 py-1 text-xs font-medium text-kle-navy hover:bg-kle-light-blue"
          >
            {paused ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>{paused ? 'Resume' : 'Pause'}</span>
          </button>
        )}
      </div>

      {verified.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-kle-border bg-kle-soft-grey/60 px-4 py-6 text-center">
          <Building2 className="h-6 w-6 text-kle-muted" aria-hidden="true" />
          <p className="text-sm font-medium text-kle-navy">
            No verified hiring-company logos supplied yet
          </p>
          <p className="max-w-xl text-xs leading-relaxed text-kle-muted">
            Per KLE Connect policy, this moving strip displays only up to five verified companies
            with genuine approved logo assets and confirmed hiring activity through the college.
            No invented company names or logos are shown.
          </p>
        </div>
      ) : (
        <div className="kle-logo-viewport overflow-hidden rounded-xl border border-kle-border-subtle bg-kle-soft-grey/40 py-4">
          <div
            className="kle-logo-track items-center gap-8 px-4"
            data-paused={paused ? 'true' : 'false'}
          >
            {[...verified, ...verified].map((company, idx) => (
              <div
                key={`${company.companyId}-${idx}`}
                aria-hidden={idx >= verified.length ? true : undefined}
                className="flex shrink-0 items-center gap-3 rounded-xl border border-kle-border-subtle bg-kle-white px-5 py-3 shadow-xs"
              >
                <img
                  src={company.logoUrl}
                  alt={company.companyName}
                  className="h-8 w-auto object-contain"
                />
                <span className="text-sm font-semibold text-kle-navy">{company.companyName}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
