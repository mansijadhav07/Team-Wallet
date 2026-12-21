import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** Catches a crash while rendering and offers a reload, instead of leaving a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error(error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="mx-auto grid min-h-dvh max-w-md place-content-center gap-4 p-6 text-center">
        <h1 className="text-2xl font-extrabold">Something went wrong</h1>
        <p className="text-muted-foreground">The page hit an unexpected problem. Your wallet and ledger are safe. Reload to continue.</p>
        <Button onClick={() => window.location.reload()} className="mx-auto">Reload the page</Button>
      </div>
    );
  }
}
