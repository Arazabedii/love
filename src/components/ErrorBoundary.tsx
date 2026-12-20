import React from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  inline?: boolean;
  label?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Kept silent in production; fallback UI lets users recover cleanly.
  }

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;

    if (this.props.inline) {
      return (
        <div className="glass-panel flex min-h-[180px] w-full flex-col items-center justify-center gap-2 rounded-3xl p-5 text-center">
          <Sparkles className="h-6 w-6 text-rosefx" />
          <p className="text-xs font-medium text-muted">
            {this.props.label || 'Visual scene paused — tap to retry'}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="surface-chip inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold text-ink"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      );
    }

    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-canvas p-6 text-center text-ink">
        <div className="glass-modal max-w-sm rounded-[30px] p-7">
          <Sparkles className="mx-auto h-9 w-9 text-rosefx" />
          <h1 className="mt-3 font-display text-2xl font-semibold">Halo paused safely</h1>
          <p className="mt-2 text-xs text-muted">
            Something unexpected happened. Your data stays safe — reload to continue.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-aurora mt-5 inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-xs font-semibold"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Reload Halo</span>
          </button>
        </div>
      </div>
    );
  }
}
