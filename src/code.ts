import type { PluginToUIMessage, ScreenInfo, UIToPluginMessage } from "./messages";
import { applyFindingFix } from "./qa/fixes";
import { getFrameNode, getSceneNode } from "./qa/nodes";
import { loadReview, upsertReview } from "./qa/review";
import { applyReviewToReport, runQa } from "./qa/run";
import type { QaReport } from "./qa/types";

figma.showUI(__html__, { width: 420, height: 640, themeColors: true });

let lastReport: QaReport | null = null;
let lastRunIds: string[] = [];

function isFrame(node: BaseNode): node is FrameNode {
  return node.type === "FRAME";
}

function isScreenContainer(node: BaseNode | null): boolean {
  return node != null && (node.type === "PAGE" || node.type === "SECTION" || node.type === "GROUP");
}

function collectScreens(node: ChildrenMixin & BaseNode): FrameNode[] {
  const screens: FrameNode[] = [];

  for (const child of node.children) {
    if (isFrame(child)) {
      screens.push(child);
    } else if (child.type === "SECTION" || child.type === "GROUP") {
      screens.push(...collectScreens(child));
    }
  }

  return screens;
}

function getEnclosingScreen(node: BaseNode): FrameNode | null {
  let current: BaseNode | null = node;
  let screen: FrameNode | null = null;

  while (current && current.type !== "PAGE" && current.type !== "DOCUMENT") {
    if (isFrame(current) && isScreenContainer(current.parent)) {
      screen = current;
    }
    current = current.parent;
  }

  return screen;
}

function toScreenInfo(frame: FrameNode): ScreenInfo {
  return {
    id: frame.id,
    name: frame.name,
    width: Math.round(frame.width),
    height: Math.round(frame.height),
  };
}

function post(message: PluginToUIMessage) {
  figma.ui.postMessage(message);
}

function postState() {
  const screens = collectScreens(figma.currentPage).map(toScreenInfo);
  const selectedIds = [
    ...new Set(
      figma.currentPage.selection
        .map((node) => getEnclosingScreen(node)?.id)
        .filter((id): id is string => id != null),
    ),
  ];

  post({
    type: "state",
    pageName: figma.currentPage.name,
    screens,
    selectedIds,
  });
}

async function framesFromIds(ids: string[]): Promise<FrameNode[]> {
  const frames: FrameNode[] = [];

  for (const id of ids) {
    const node = await getFrameNode(id);
    if (node) {
      frames.push(node);
    }
  }

  return frames;
}

async function setSelection(ids: string[]) {
  figma.currentPage.selection = await framesFromIds(ids);
}

async function focusNodes(ids: string[]) {
  const nodes: SceneNode[] = [];

  for (const id of ids) {
    const node = await getSceneNode(id);
    if (node) {
      nodes.push(node);
    }
  }

  if (nodes.length === 0) {
    return;
  }

  figma.currentPage.selection = nodes;
  figma.viewport.scrollAndZoomIntoView(nodes);
}

async function run(ids: string[]) {
  const screens = await framesFromIds(ids);
  if (screens.length === 0) {
    post({ type: "error", message: "Select at least one screen first." });
    return;
  }

  lastRunIds = ids;
  post({ type: "running" });

  try {
    lastReport = await runQa(screens);
    post({ type: "report", report: lastReport });
  } catch (error) {
    const message = error instanceof Error ? error.message : "QA failed.";
    post({ type: "error", message });
  }
}

figma.ui.onmessage = (message: UIToPluginMessage) => {
  try {
    handleMessage(message);
  } catch (error) {
    const text = error instanceof Error ? error.message : "Plugin error";
    post({ type: "error", message: text });
  }
};

function handleMessage(message: UIToPluginMessage) {
  if (message.type === "ready") {
    postState();
    return;
  }

  if (message.type === "set-selection") {
    void setSelection(message.ids).catch((error: unknown) => {
      post({ type: "error", message: error instanceof Error ? error.message : "Could not update selection" });
    });
    return;
  }

  if (message.type === "focus") {
    void focusNodes([message.id]).catch(() => undefined);
    return;
  }

  if (message.type === "focus-nodes") {
    void focusNodes(
      (message.ids || []).filter((id) => typeof id === "string" && id.length > 0 && !id.includes("#") && !id.includes("__")),
    ).catch(() => undefined);
    return;
  }

  if (message.type === "run-qa") {
    void run(message.ids);
    return;
  }

  if (message.type === "apply-fix") {
    const finding = lastReport?.findings.find((item) => item.id === message.findingId);
    if (!finding) {
      figma.notify("Could not find that issue");
      return;
    }

    void applyFindingFix(finding)
      .then((applied) => {
        if (applied) {
          figma.notify("Fix applied");
          return run(lastRunIds);
        }
        figma.notify("Could not apply this fix");
      })
      .catch((error: unknown) => {
        const text = error instanceof Error ? error.message : "Fix failed";
        figma.notify(text);
      });
    return;
  }

  if (message.type === "set-review") {
    if (!lastReport || !message.findingId) {
      figma.notify("Could not update that issue");
      return;
    }

    const store = upsertReview(loadReview(), message.findingId, {
      status: message.status,
      comment: message.comment,
    });
    lastReport = applyReviewToReport(lastReport, store);
    post({ type: "report", report: lastReport });
    if (message.status === "resolved") {
      figma.notify("Marked resolved — hidden on future QA runs");
    } else if (message.status === "open") {
      figma.notify("Reopened");
    } else {
      figma.notify("Comment saved");
    }
    return;
  }

  if (message.type === "close") {
    figma.closePlugin();
  }
}

figma.on("selectionchange", postState);
figma.on("currentpagechange", postState);

postState();
