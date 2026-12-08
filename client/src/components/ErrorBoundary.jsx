import { Component } from "react";

export class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error(
      "CreativeFlow UI rendering error:",
      error,
      info.componentStack,
    );
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="app-crash" role="alert">
          <div className="app-crash-card">
            <span className="app-crash-mark" aria-hidden="true">
              ✦
            </span>
            <h1>CreativeFlow hit a display error</h1>
            <p>
              Your chat is still in this browser session. Reload the workspace
              to continue.
            </p>
            <button type="button" onClick={() => window.location.reload()}>
              Reload workspace
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
