import { Component, ReactNode, ErrorInfo } from "react";
import { ACCENT, WOODSMOKE } from "@/tokens/colors";
import { logError } from "@/lib/devDiagnostics";
import { isChunkLoadError, shouldAutoReloadOnChunkError, triggerGuardedReload, clearReloadGuard } from "@/lib/preloadRecovery";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * Global root error boundary.
 *
 * Catches fatal application crashes and unhandled root errors.
 * Automatically recovers from stale chunk preload errors if permitted by the reload guard.
 * Provides a dev-only diagnostic inspector in development and an accessible,
 * branded recovery screen in production.
 */
export class DevErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Unconditionally log error to console so it is always visible in Logcat / browser console
    console.error("[Kinetic Root Error]:", error, info?.componentStack);

    logError(error, {
      component: info.componentStack?.trim().split("\n")[0]?.trim() || "Unknown component",
      componentStack: info.componentStack,
    });

    // If this is a chunk or CSS preload failure (common on new deployments), attempt guarded reload
    if (isChunkLoadError(error) && shouldAutoReloadOnChunkError()) {
      triggerGuardedReload();
    }
  }

  handleReload = () => {
    clearReloadGuard();
    window.location.reload();
  };

  handleGoHome = () => {
    clearReloadGuard();
    window.location.href = "/";
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (import.meta.env.DEV) {
      return (
        <div
          style={{
            padding: 24,
            fontFamily: '"JetBrains Mono", ui-monospace, monospace',
            background: WOODSMOKE["950"],
            color: WOODSMOKE["50"],
            minHeight: "100vh",
          }}
        >
          <h1 style={{ color: ACCENT.DEFAULT, marginBottom: 12 }}>Render crashed (dev-only detail)</h1>
          <p style={{ marginBottom: 12 }}>{this.state.error?.message}</p>
          <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, color: WOODSMOKE["400"] }}>{this.state.error?.stack}</pre>
          <div style={{ marginTop: 16, display: "flex", gap: 12 }}>
            <button
              onClick={this.handleReload}
              style={{
                padding: "8px 16px",
                minHeight: 44,
                cursor: "pointer",
                background: ACCENT.DEFAULT,
                color: WOODSMOKE["950"],
                border: `1px solid ${ACCENT.DEFAULT}`,
                borderRadius: 12,
                fontWeight: 600,
              }}
            >
              Reload
            </button>
            <button
              onClick={this.handleGoHome}
              style={{
                padding: "8px 16px",
                minHeight: 44,
                cursor: "pointer",
                background: WOODSMOKE["900"],
                color: WOODSMOKE["200"],
                border: `1px solid ${WOODSMOKE["700"]}`,
                borderRadius: 12,
              }}
            >
              Go to Home
            </button>
          </div>
          <p style={{ marginTop: 16, color: WOODSMOKE["400"] }}>Full diagnostics logged to the console.</p>
        </div>
      );
    }

    const isChunk = isChunkLoadError(this.state.error);

    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-[20px] border border-border bg-card p-8 text-center animate-fade-in">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-[12px] bg-primary/10 text-kinetic-ink border border-primary/25">
            <svg
              width={28}
              height={28}
              className="h-7 w-7"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {isChunk ? "System Update Available" : "Something went wrong"}
          </h1>

          <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
            {isChunk
              ? "A fresh deployment of Kinetic is ready. Reloading will sync the latest assets."
              : "An unexpected condition occurred. Reloading the system will restore your session."}
          </p>

          {this.state.error?.message && (
            <details className="mt-4 text-left">
              <summary className="text-xs text-muted-foreground hover:text-foreground cursor-pointer text-center select-none font-mono">
                Diagnostic Details
              </summary>
              <div className="mt-2 p-3 rounded-[12px] bg-muted/60 border border-border text-xs font-mono text-foreground break-all select-text">
                <p className="font-semibold text-foreground">{this.state.error.message}</p>
                {this.state.error.stack && (
                  <pre className="mt-1 text-[10px] text-muted-foreground max-h-36 overflow-y-auto whitespace-pre-wrap">
                    {this.state.error.stack}
                  </pre>
                )}
              </div>
            </details>
          )}

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={this.handleReload}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-[12px] bg-primary text-primary-foreground font-medium text-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.98] shadow-card whitespace-nowrap cursor-pointer"
            >
              Reload System
            </button>

            <button
              onClick={this.handleGoHome}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-[12px] border border-border/80 bg-background/50 hover:bg-accent text-foreground font-medium text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              Return Home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
