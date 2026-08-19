import { autoLayout, estimatedLineCount, firstText, firstTextNode, normalizeName, solidPaints } from "../helpers";
import type { CheckContext } from "../types";

type Snapshot = {
  node: SceneNode;
  screen: FrameNode;
  padding?: string;
  gap?: number;
  width: number;
  height: number;
  fill?: string;
  lines: number;
  text?: string;
};

const ROLE = /table|header|nav|navbar|footer|sidebar|button|input|search|card|tab|toolbar|list|row|cell/;

function snapshot(node: SceneNode, screen: FrameNode): Snapshot {
  const layout = autoLayout(node);
  const padding = layout
    ? [layout.paddingTop, layout.paddingRight, layout.paddingBottom, layout.paddingLeft].map(Math.round).join(",")
    : undefined;
  const fills = "fills" in node ? solidPaints(node.fills)[0] : undefined;
  const text = firstTextNode(node);

  return {
    node,
    screen,
    padding,
    gap: layout ? Math.round(layout.itemSpacing) : undefined,
    width: "width" in node ? Math.round(node.width) : 0,
    height: "height" in node ? Math.round(node.height) : 0,
    fill: fills
      ? `${Math.round(fills.color.r * 255)},${Math.round(fills.color.g * 255)},${Math.round(fills.color.b * 255)}`
      : undefined,
    lines: text ? estimatedLineCount(text) : 1,
    text: firstText(node) ?? undefined,
  };
}

function shouldCompare(name: string, node: SceneNode): boolean {
  if (name.length < 3) {
    return false;
  }
  if (ROLE.test(name)) {
    return true;
  }
  return node.type === "FRAME" || node.type === "INSTANCE" || node.type === "COMPONENT";
}

export function checkCrossScreen(ctx: CheckContext) {
  if (ctx.screens.length < 2) {
    return;
  }

  const groups = new Map<string, Snapshot[]>();

  for (const { node, screen, hidden, depth } of ctx.nodes) {
    if (hidden || depth === 0) {
      continue;
    }

    const name = normalizeName(node.name);
    if (!shouldCompare(name, node)) {
      continue;
    }

    const key = `${name}::${node.type}`;
    const group = groups.get(key) ?? [];
    group.push(snapshot(node, screen));
    groups.set(key, group);
  }

  for (const [key, group] of groups) {
    const screens = new Set(group.map((item) => item.screen.id));
    if (screens.size < 2) {
      continue;
    }

    const name = key.split("::")[0];
    const paddings = new Set(group.map((item) => item.padding).filter(Boolean));
    const gaps = new Set(group.map((item) => item.gap).filter((value) => value != null));
    const fills = new Set(group.map((item) => item.fill).filter(Boolean));
    const heights = new Set(group.map((item) => item.height));
    const lines = new Set(group.map((item) => item.lines));

    const wrap =
      (ROLE.test(name) || name.includes("table") || name.includes("row")) &&
      heights.size > 1 &&
      Math.max(...heights) - Math.min(...heights) >= 8;

    if (wrap) {
      const tallest = [...group].sort((a, b) => b.height - a.height)[0];
      const shortest = [...group].sort((a, b) => a.height - b.height)[0];
      ctx.add({
        ruleId: "cross-screen-wrap-height",
        extra: key,
        category: "cross-screen",
        severity: "warning",
        title: `“${name}” grew on one screen`,
        detail: `${tallest.height}px (${tallest.lines} line${tallest.lines === 1 ? "" : "s"}) on “${tallest.screen.name}” vs ${shortest.height}px (${shortest.lines} line${shortest.lines === 1 ? "" : "s"}) on “${shortest.screen.name}”. Long copy wrapping can be intentional — mark resolved if it is.`,
        node: tallest.node,
        screen: tallest.screen,
        relatedNodes: group.filter((item) => item.node.id !== tallest.node.id).slice(0, 8).map((item) => item.node),
      });
    }

    const issues: string[] = [];
    if (paddings.size > 1) {
      issues.push(`padding ${[...paddings].join(" vs ")}`);
    }
    if (gaps.size > 1) {
      issues.push(`gap ${[...gaps].join(" vs ")}px`);
    }
    if (fills.size > 1) {
      issues.push("fill color");
    }
    if (lines.size > 1 && !wrap) {
      issues.push(`text lines ${[...lines].join(" vs ")}`);
    }

    if (issues.length === 0) {
      continue;
    }

    ctx.add({
      ruleId: "cross-screen-inconsistent",
      extra: key,
      category: "cross-screen",
      severity: /table|header|nav|button/.test(name) ? "error" : "warning",
      title: `“${name}” is inconsistent across screens`,
      detail: `Used on ${screens.size} selected screens with different ${issues.join(", ")}. Mark resolved if the difference is an intentional content/layout choice.`,
      node: group[0].node,
      screen: group[0].screen,
      relatedNodes: group.slice(1, 8).map((item) => item.node),
    });
  }
}
