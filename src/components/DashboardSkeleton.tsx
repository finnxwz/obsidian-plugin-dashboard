import { AlertCircle, RefreshCw } from 'lucide-react';

export function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse px-4 py-8 sm:px-6">
      <div className="h-4 w-44 rounded bg-[var(--bg-subtle)]" />
      <div className="mt-3 h-12 w-36 rounded-lg bg-[var(--bg-subtle)]" />
      <div className="mt-2 h-4 w-64 rounded bg-[var(--bg-subtle)]" />

      <div className="mt-6 h-[270px] w-full rounded-xl bg-[var(--bg-subtle)]" />

      <div className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-2">
            <div className="h-3 w-24 rounded bg-[var(--bg-subtle)]" />
            <div className="h-7 w-28 rounded bg-[var(--bg-subtle)]" />
            <div className="h-3 w-32 rounded bg-[var(--bg-subtle)]" />
          </div>
        ))}
      </div>

      <div className="mt-10 h-64 w-full rounded-xl bg-[var(--bg-subtle)]" />

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="h-60 rounded-xl bg-[var(--bg-subtle)] lg:col-span-7" />
        <div className="h-60 rounded-xl bg-[var(--bg-subtle)] lg:col-span-5" />
      </div>
    </div>
  );
}

interface ErrorPanelProps {
  message: string;
  onRetry: () => void;
}

export function ErrorPanel({ message, onRetry }: ErrorPanelProps) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-6 py-24 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
        <AlertCircle className="h-5 w-5" />
      </div>
      <h1 className="mt-4 text-lg font-semibold text-[var(--text-primary)]">
        Daten konnten nicht geladen werden
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
        {message}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[var(--text-primary)] px-4 py-2 text-sm font-medium text-[var(--bg-canvas)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] focus-visible:ring-offset-2"
      >
        <RefreshCw className="h-4 w-4" />
        Erneut versuchen
      </button>
    </div>
  );
}
