import React from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';
import { getLocale } from '../locales';
import { readStoredDeviceLocale } from '../context/LanguageContext';

interface ErrorBoundaryProps {
  scope?: 'app' | 'game';
  onReset?: () => void;
  onExit?: () => void;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unknown runtime error',
    };
  }

  public componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // Log cleanly without crashing the surrounding workspace
    console.error('[BrainGym ErrorBoundary]', this.props.scope ?? 'app', error, info.componentStack);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onReset?.();
  };

  private handleExit = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onExit?.();
  };

  public render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isGame = this.props.scope === 'game';
    const t = getLocale(readStoredDeviceLocale());
    return (
      <div
        role="alert"
        className="mx-auto my-8 max-w-lg bg-card p-6 sm:p-8 text-center space-y-4"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 border border-amber-200">
          <AlertTriangle className="h-7 w-7" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold text-ink">
            {isGame ? t.errors.gameBoundaryTitle : t.errors.appBoundaryTitle}
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            {isGame ? t.errors.gameBoundaryDesc : t.errors.appBoundaryDesc}
          </p>
          {this.state.errorMessage && (
            <p className="rounded-lg bg-slate-100 px-3 py-2 font-mono text-xs text-slate-700 break-words">
              {this.state.errorMessage}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button type="button" onClick={this.handleRetry} className="btn-primary">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {t.errors.retryBtn}
          </button>
          {this.props.onExit && (
            <button type="button" onClick={this.handleExit} className="btn-secondary">
              <Home className="h-4 w-4" aria-hidden="true" />
              {t.errors.returnDashboard}
            </button>
          )}
        </div>
      </div>
    );
  }
}
