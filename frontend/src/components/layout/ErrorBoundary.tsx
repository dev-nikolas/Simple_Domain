/**
 * Simple Domain — ErrorBoundary para captura robusta de fallos en interfaz
 */

import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary capturó un fallo:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 border border-relic-danger/40 bg-relic-danger-subtle text-relic-text rounded-card space-y-3 font-sans text-sm">
          <div className="flex items-center space-x-2 text-relic-danger font-semibold">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>{this.props.fallbackTitle || 'Error de visualización en el componente'}</span>
          </div>
          <p className="text-relic-muted text-xs">
            {this.state.error?.message || 'Ocurrió un error inesperado al renderizar.'}
          </p>
          <button
            onClick={this.handleReset}
            className="flex items-center space-x-1.5 min-h-[36px] px-3 py-1.5 bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg font-semibold text-sm rounded-control cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reintentar</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
