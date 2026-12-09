import {Component, type ErrorInfo, type ReactNode} from 'react';

type State = {error: Error | null};

/** If anything breaks, keep the life-safety basics on screen instead of a blank page. */
export class ErrorBoundary extends Component<{children: ReactNode}, State> {
  state: State = {error: null};

  static getDerivedStateFromError(error: Error): State {
    return {error};
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Kept on the device for debugging; nothing is sent anywhere.
    sessionStorage.setItem('whiteout.lastError', `${error.message}\n${info.componentStack ?? ''}`);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="view" id="main">
        <p className="eyebrow">Something went wrong on this screen</p>
        <h1 className="hero-title">Your safety basics still apply.</h1>
        <ul className="fallback">
          <li>Emergency: call 911. Shelters and help: call 211.</li>
          <li>Never heat with an oven, grill or generator indoors. Generators go 20+ feet from the house.</li>
          <li>Gather everyone in one small room, close it off, and dress in layers.</li>
        </ul>
        <button type="button" className="btn" onClick={() => location.reload()}>Reload Whiteout</button>
      </main>
    );
  }
}
