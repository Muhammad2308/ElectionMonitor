import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

const RELOAD_GUARD_KEY = 'eip:chunk-reload-at';

const isChunkLoadError = (error: unknown): boolean => {
  const message = error instanceof Error ? error.message : String(error);
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|dynamically imported module/i.test(message);
};

/**
 * Catches render-time errors. Chunk-load failures (common right after a
 * redeploy, when an open tab requests a stale lazy chunk) trigger a single
 * guarded full reload so the tab recovers onto the fresh build instead of
 * showing a blank page.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown): void {
    if (!isChunkLoadError(error)) return;
    const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) ?? '0');
    if (Date.now() - last < 10_000) return;
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
    window.location.reload();
  }

  private handleReload = (): void => {
    sessionStorage.removeItem(RELOAD_GUARD_KEY);
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-900 px-6 text-center text-slate-100">
        <h1 className="text-lg font-bold">Something went wrong loading the app</h1>
        <p className="max-w-md text-sm text-slate-400">
          The page couldn’t load its latest files. Reloading usually fixes this.
        </p>
        <button
          type="button"
          onClick={this.handleReload}
          className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
        >
          Reload
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;
