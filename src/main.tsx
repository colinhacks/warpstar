import { Analytics } from "@vercel/analytics/react";
import { Component, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./App";

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (!this.state.failed) {
      return this.props.children;
    }
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-6 text-center text-[13px] leading-5">
        <p className="text-ink">Something went wrong rendering this chart.</p>
        <a
          href="/"
          className="text-ink-2 underline decoration-ink-4 underline-offset-3 hover:text-ink"
        >
          Back to warpstar.dev
        </a>
      </div>
    );
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
    <Analytics />
  </StrictMode>,
);
