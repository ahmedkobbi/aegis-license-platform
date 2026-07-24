'use client';

import { Component, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Error Boundary — catches React render errors and shows a graceful
 * fallback instead of a white screen.
 *
 * Per master spec §6.1: "Skeleton loaders + error states — never
 * leave the user staring at a blank page."
 *
 * Usage:
 *   <ErrorBoundary viewName="Licenses">
 *     <LicensesView />
 *   </ErrorBoundary>
 *
 * In production: sends the error to Sentry.
 */

interface Props {
  children: ReactNode;
  viewName?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    // Log to console (dev) + Sentry (prod)
    console.error(`[ErrorBoundary:${this.props.viewName ?? 'unknown'}]`, error, errorInfo);

    // In production, send to Sentry
    if (process.env.NODE_ENV === 'production') {
      import('@/lib/sentry').then(({ captureException }) => {
        captureException(error, {
          tags: { view: this.props.viewName ?? 'unknown' },
          extra: { componentStack: errorInfo.componentStack },
        });
      }).catch(() => {});
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[400px] gap-4 p-8">
          <div className="size-16 rounded-full bg-red-500/10 grid place-items-center">
            <AlertTriangle className="size-8 text-red-500" />
          </div>
          <div className="text-center">
            <h2 className="text-lg font-semibold mb-1">
              {this.props.viewName ? `${this.props.viewName} failed to load` : 'Something went wrong'}
            </h2>
            <p className="text-sm text-muted-foreground max-w-md">
              An unexpected error occurred while rendering this view. The error has been logged.
              Try refreshing the page, or navigate to a different section.
            </p>
            {process.env.NODE_ENV !== 'production' && this.state.error && (
              <details className="mt-4 text-left">
                <summary className="text-xs text-muted-foreground cursor-pointer">Error details (dev only)</summary>
                <pre className="mt-2 p-3 rounded-lg bg-muted text-xs font-mono overflow-auto max-w-lg max-h-48">
                  {this.state.error.message}
                  {this.state.error.stack}
                </pre>
              </details>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => window.location.reload()}>
              <RefreshCw className="size-4" />
              Reload page
            </Button>
            <Button variant="ghost" onClick={() => window.location.href = '/'}>
              <Home className="size-4" />
              Go home
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
