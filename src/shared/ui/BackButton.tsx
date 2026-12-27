import { ArrowLeft } from 'lucide-react';

interface BackButtonProps {
  onBack: () => void;
}

/**
 * Consistent inner-page Back navigation component positioned below the header.
 */
export function BackButton({ onBack }: BackButtonProps) {
  return (
    <div className="border-b border-kle-border-subtle bg-kle-white">
      <div className="mx-auto max-w-6xl px-4 py-2 sm:px-6">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back to the previous page"
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-medium text-kle-navy transition-colors duration-150 hover:bg-kle-light-blue"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Back</span>
        </button>
      </div>
    </div>
  );
}
