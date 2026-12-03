import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { createRegisterSwAdapter } from "./pwa-register";
import { getServices } from "./services";

// Self-hosted fonts — no CDN, works offline (tech.md: "No network at runtime")
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/700.css";
import "@fontsource/fraunces/600.css";

import "../ui/theme.css";

const root = document.getElementById("root");
if (!root) throw new Error("Root element not found");

createRoot(root).render(
  <StrictMode>
    <App services={getServices({ pwa: createRegisterSwAdapter() })} />
  </StrictMode>,
);
