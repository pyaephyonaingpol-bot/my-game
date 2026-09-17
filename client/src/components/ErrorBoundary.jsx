import { Component } from 'react';

/**
 * Prevent white-screen crashes — recover to a soft error shell.
 */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('UI crash caught:', error, info?.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            minHeight: '100dvh',
            display: 'grid',
            placeItems: 'center',
            padding: 24,
            background: 'linear-gradient(165deg, #0f1f17, #070f0c)',
            color: '#e8f0ea',
            textAlign: 'center',
            fontFamily: 'system-ui, sans-serif',
          }}
        >
          <div>
            <h1 style={{ margin: '0 0 8px', fontSize: '1.25rem' }}>Something went wrong</h1>
            <p style={{ margin: '0 0 16px', opacity: 0.7, fontSize: '0.9rem' }}>
              The table hit an unexpected error. Your seat is still held — reload to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                border: '1px solid rgba(212,175,55,0.45)',
                background: 'rgba(212,175,55,0.18)',
                color: '#f5e6b8',
                borderRadius: 10,
                padding: '10px 16px',
                cursor: 'pointer',
              }}
            >
              Reload table
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
