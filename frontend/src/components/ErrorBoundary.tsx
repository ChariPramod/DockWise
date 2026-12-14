import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** What failed, e.g. a panel title. */
  label?: string;
  /** Changing this clears a caught error (for example on navigation). */
  resetKey?: unknown;
}

interface State {
  error: Error | null;
}

/**
 * Catches rendering errors so one broken panel cannot blank the page, and says plainly
 * that the figures are missing because of an error.
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`DockWise: ${this.props.label ?? 'view'} failed to render`, error, info.componentStack);
  }

  override componentDidUpdate(prev: Props): void {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="state state-error" role="alert">
        <span className="state-glyph state-glyph-error" aria-hidden="true">
          !
        </span>
        <div className="state-body">
          <p className="state-title">
            <span className="visually-hidden">Error: </span>
            {this.props.label ? `${this.props.label} could not be shown` : 'This view could not be shown'}
          </p>
          <p>A display error stopped these figures from rendering. They are missing, not zero.</p>
          <p className="state-hint">{error.message}</p>
          <button type="button" className="button button-secondary" onClick={() => this.setState({ error: null })}>
            Try again
          </button>
        </div>
      </div>
    );
  }
}
