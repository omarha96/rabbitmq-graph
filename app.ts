// listeners for changes in these properties to trigger updates in the UI
// state => render() & updateStats()
// vhostManager  render() & updateVhostFilter()
// history => updateHistoryButtons()
// selection => updateSelection() & updatePanel()


import { DiagramApp } from "./src/Orchestrator";
import {
  type CC_TYPE,
  type DC_TYPE,
  type DEFAULTS_TYPE,
  type X_POS_TYPE,
} from "./types";

export const PALETTE: string[] = [
  "#1e293b",
  "#334155",
  "#4f46e5",
  "#7c3aed",
  "#a21caf",
  "#db2777",
  "#e11d48",
  "#dc2626",
  "#ea580c",
  "#d97706",
  "#ca8a04",
  "#65a30d",
  "#16a34a",
  "#0d9488",
  "#0891b2",
  "#0369a1",
  "#1d4ed8",
  "#4338ca",
  "#6366f1",
  "#64748b",
];
export const FILL_OP = "1a";
export const DEFAULTS: DEFAULTS_TYPE = {
  publisher: { label: "Publisher", w: 140, h: 58, color: "#4f46e5" },
  exchange: { label: "Exchange", w: 180, h: 85, color: "#d97706" },
  queue: { label: "", w: 350, h: 50, color: "#d97706" },
  consumer: { label: "Consumer", w: 165, h: 58, color: "#15803d" },
  message: { label: "Message", w: 150, h: 60, color: "#db2777" },
  binding: { label: "#", w: 110, h: 36, color: "#475569" },
  separator: { label: "", w: 12, h: 260, color: "#64748b" },
  dlq: { label: "", w: 350, h: 50, color: "#dc2626" },
  vhost: { label: "vhost", w: 600, h: 400, color: "#64748b" },
};
export const X_POS: X_POS_TYPE = {
  msg: -253,
  pub: 50,
  ex: 325,
  bi: 710,
  q: 995,
  con: 1500,
};
export const DC: DC_TYPE = {
  iam: "#4f46e5",
  system: "#0891b2",
  policy: "#dc2626",
  org: "#d97706",
  catalog: "#65a30d",
  inventory: "#ca8a04",
  warehouse: "#0369a1",
  dispensing: "#db2777",
};
export const CC: CC_TYPE = {
  audit: "#15803d",
  notification: "#7c3aed",
  reporting: "#0d9488",
  inventory: "#ca8a04",
  warehouse: "#0369a1",
  security: "#64748b",
  integration: "#94a3b8",
};


declare global {
  interface Window {
    app: DiagramApp;
    gpKey: (key: string, down: boolean) => void;
  }
}
(() => {
  const app = new DiagramApp();
  (window as any).app = app;
  window.gpKey = function (key: string, down: boolean) {
    (app.inputHandler.arrowKeys as any)[key] = down;
    if (down) app.inputHandler.startMovement();
    else if (
      !app.inputHandler.arrowKeys.ArrowUp &&
      !app.inputHandler.arrowKeys.ArrowDown &&
      !app.inputHandler.arrowKeys.ArrowLeft &&
      !app.inputHandler.arrowKeys.ArrowRight
    )
      app.inputHandler.stopMovement();
  };
})();
