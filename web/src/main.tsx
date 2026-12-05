import React from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider } from "./i18n";
import { PublicApp } from "./public";
import "./index.css";
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <MotionConfig reducedMotion="user">
      <I18nProvider>
        <TooltipProvider>
          <PublicApp />
        </TooltipProvider>
      </I18nProvider>
    </MotionConfig>
  </React.StrictMode>,
);
