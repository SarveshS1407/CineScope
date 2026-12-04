import React from 'react';
import { AlertCircle, Grid, RefreshCw } from 'lucide-react';

interface Auditorium3DErrorBoundaryProps {
  children: React.ReactNode;
  onSwitchTo2D?: () => void;
  resetKey?: string;
}

interface Auditorium3DErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class Auditorium3DErrorBoundary extends React.Component<
  Auditorium3DErrorBoundaryProps,
  Auditorium3DErrorBoundaryState
> {
  constructor(props: Auditorium3DErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: null };
  }

  static getDerivedStateFromError(error: Error): Auditorium3DErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unable to initialize the 3D auditorium view.',
    };
  }

  componentDidUpdate(prevProps: Auditorium3DErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: null });
    }
  }

  componentDidCatch(error: Error): void {
    if (import.meta.env.DEV) {
      console.error('[CineScope 3D ErrorBoundary]', error);
    }
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          data-testid="auditorium-3d-error-fallback"
          className="w-full h-full min-h-[360px] flex items-center justify-center bg-[#111111] text-[#F3F2EE] p-6 text-center"
        >
          <div className="max-w-sm space-y-4">
            <AlertCircle className="w-7 h-7 text-[#C7A878] mx-auto" aria-hidden="true" />
            <div className="space-y-1.5">
              <p className="font-display text-lg font-semibold text-[#F3F2EE]">
                3D Auditorium Unavailable
              </p>
              <p className="text-xs text-[#A8A8A5] leading-relaxed">
                We couldn&apos;t render the 3D auditorium for this screen right now. You can retry or
                continue picking your seats in the 2D Seat Map.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={this.handleRetry}
                className="min-h-[40px] px-4 rounded-xl bg-[#8E4A55] hover:bg-[#A63A47] text-[#F3F2EE] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Retry 3D View
              </button>
              {this.props.onSwitchTo2D && (
                <button
                  type="button"
                  onClick={this.props.onSwitchTo2D}
                  className="min-h-[40px] px-4 rounded-xl bg-[#242424] border border-white/15 text-[#F3F2EE] text-xs font-medium inline-flex items-center gap-1.5 hover:border-[#C7A878]/50 transition-colors"
                >
                  <Grid className="w-3.5 h-3.5" aria-hidden="true" />
                  Switch to 2D Seat Map
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
