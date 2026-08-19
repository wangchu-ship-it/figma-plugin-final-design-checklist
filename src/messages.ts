import type { Finding, QaReport, ReviewStatus } from "./qa/types";

export type ScreenInfo = {
  id: string;
  name: string;
  width: number;
  height: number;
};

export type PluginToUIMessage =
  | {
      type: "state";
      pageName: string;
      screens: ScreenInfo[];
      selectedIds: string[];
    }
  | { type: "running" }
  | { type: "report"; report: QaReport }
  | { type: "error"; message: string };

export type UIToPluginMessage =
  | { type: "ready" }
  | { type: "set-selection"; ids: string[] }
  | { type: "focus"; id: string }
  | { type: "focus-nodes"; ids: string[] }
  | { type: "run-qa"; ids: string[] }
  | { type: "apply-fix"; findingId: string }
  | {
      type: "set-review";
      findingId: string;
      nodeId: string;
      status?: ReviewStatus;
      comment?: string;
    }
  | { type: "close" };

export type { Finding, QaReport };
