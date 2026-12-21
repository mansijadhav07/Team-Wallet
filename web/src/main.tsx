import { MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { SessionProvider } from "./session";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* reducedMotion="user": people who ask their OS for less motion get none. */}
    <MotionConfig reducedMotion="user">
      <SessionProvider>{(s) => <App key={s.sid} />}</SessionProvider>
    </MotionConfig>
  </StrictMode>,
);
