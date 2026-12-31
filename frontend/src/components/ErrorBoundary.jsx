import React from 'react';
import { AlertTriangle } from 'lucide-react';

/**
 * Error Boundary to catch React component crashes
 * Displays a tactical error card instead of blank screen
 */
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    // Log full error details to console for debugging
    console.error('[ErrorBoundary] Caught error:', error);
    console.error('[ErrorBoundary] Error message:', error.message);
    console.error('[ErrorBoundary] Component stack:', errorInfo.componentStack);
    this.setState({ hasError: true, error, errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-tactical-canvas flex items-center justify-center p-8">
          <div className="bg-tactical-panel border border-status-critical rounded-lg p-8 max-w-2xl">
            <div className="flex items-center gap-3 mb-4">
              <AlertTriangle className="w-8 h-8 text-status-critical" />
              <h1 className="text-2xl font-bold text-text-primary">
                System Error
              </h1>
            </div>
            
            <p className="text-text-secondary mb-4">
              A critical component error occurred. Please refresh the page or contact system administrator.
            </p>
            
            {this.state.error && (
              <div className="bg-tactical-surface border border-tactical-border rounded p-4 mb-4">
                <p className="text-xs text-text-muted font-mono mb-2">Error Message:</p>
                <p className="text-sm text-status-critical font-mono whitespace-pre-wrap">
                  {this.state.error.toString()}
                </p>
              </div>
            )}
            
            {this.state.errorInfo && this.state.errorInfo.componentStack && (
              <div className="bg-tactical-surface border border-tactical-border rounded p-4">
                <p className="text-xs text-text-muted font-mono mb-2">Component Stack:</p>
                <pre className="text-xs text-text-secondary font-mono overflow-x-auto whitespace-pre-wrap">
                  {this.state.errorInfo.componentStack}
                </pre>
              </div>
            )}
            
            <button
              onClick={() => window.location.reload()}
              className="mt-6 px-4 py-2 bg-tactical-sonar-teal text-tactical-canvas font-semibold rounded hover:opacity-90 transition-opacity"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
