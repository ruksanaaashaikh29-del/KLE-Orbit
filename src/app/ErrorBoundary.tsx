import { Component, type ErrorInfo, type ReactNode } from 'react';
import { clientLogger } from '../shared/logging/index.ts';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    clientLogger.error('Unhandled UI rendering error', {
      message: error.message,
      hasStack: Boolean(info.componentStack),
    });
  }

  private handleReload = (): void => {
    this.setState({ hasError: false });
    if (typeof window !== 'undefined') {
      window.location.assign('/home');
    }
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="mx-auto my-16 max-w-lg rounded-xl border border-kle-line bg-white p-8 text-center shadow-sm"
        >
          <h1 className="text-xl font-semibold text-kle-navy">Something went wrong</h1>
          <p className="mt-2 text-sm text-kle-muted">
            An unexpected display issue occurred. Return to the Home workspace to continue.
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="mt-6 rounded-lg bg-kle-blue px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-kle-navy"
          >
            Return to Home
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
