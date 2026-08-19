import { autoLayout, firstText, normalizeName, solidPaints } from "../helpers";
import type { CheckContext } from "../types";

type Snapshot = {
  node: SceneNode;
  screen: FrameNode;
  padding?: string;
  gap?: number;
  size: string;
  fill?: string;
  type: string;
  text?: string;
};

const ROLE = /table|header|nav|navbar|footer|sidebar|button|input|search|card|tab|toolbar|list|row/;

function snapshot(node: SceneNode, screen: FrameNode): Snapshot {
  const layout = autoLayout(node);
  const padding = layout
    ? [layout.paddingTop, layout.paddingRight, layout.paddingBottom, layout.paddingLeft].map(Math.round).join(",")
    : undefined;
  const fills = "fills" in node ? solidPaints(node.fills)[0] : undefined;

  return {
    node,
    screen,
    padding,
    gap: layout ? Math.round(layout.itemSpacing) : undefined,
    size: "width" in node ? `${Math.round(node.width)}×${Math.round(node.height)}` : "",
    fill: fills ? `${Math.round(fills.color.r * 255)},${Math.round(fills.color.g * 255)},${Math.round(fills.color.b * 255)}` : undefined,
    type: firstText(node) ? "text-block" : node.type,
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
    const sizes = new Set(group.map((item) => item.size).filter(Boolean));
    const fills = new Set(group.map((item) => item.fill).filter(Boolean));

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
    if (sizes.size > 1 && sizes.size <= 4) {
      issues.push(`size ${[...sizes].join(" vs ")}`);
    }

    if (issues.length === 0) {
      continue;
    }

    ctx.add({
      category: "cross-screen",
      severity: /table|header|nav|button/.test(name) ? "error" : "warning",
      title: `“${name}” is inconsistent across screens`,
      detail: `Used on ${screens.size} selected screens with different ${issues.join(", ")}.`,
      node: group[0].node,
      screen: group[0].screen,
      relatedNodes: group.slice(1, 8).map((item) => item.node),
    });
  }
}
