import { autoLayout, hasChildren } from "../helpers";
import type { CheckContext } from "../types";

function looksStacked(children: readonly SceneNode[]): "HORIZONTAL" | "VERTICAL" | null {
  const visible = children.filter((child) => child.visible);
  if (visible.length < 2 || visible.length > 10) {
    return null;
  }

  const xs = visible.map((child) => child.x);
  const ys = visible.map((child) => child.y);
  const xRange = Math.max(...xs) - Math.min(...xs);
  const yRange = Math.max(...ys) - Math.min(...ys);

  if (xRange < 12 && yRange > 16) {
    return "VERTICAL";
  }
  if (yRange < 12 && xRange > 16) {
    return "HORIZONTAL";
  }

  return null;
}

export function checkLayout(ctx: CheckContext) {
  const spacingByName = new Map<string, number[]>();

  for (const { node, screen, hidden, depth } of ctx.nodes) {
    if (hidden || !hasChildren(node)) {
      continue;
    }

    const layout = autoLayout(node);

    if (depth >= 1 && !layout) {
      const direction = looksStacked(node.children);
      if (direction) {
        ctx.add({
          ruleId: "layout-missing-autolayout",
          category: "layout",
          severity: "warning",
          title: "Stacked layers are not using auto layout",
          detail: `Children look like a ${direction.toLowerCase()} stack. Auto layout keeps spacing and resizing consistent.`,
          node,
          screen,
        });
      }
    }

    if (layout && depth >= 1) {
      const key = node.name.toLowerCase();
      const values = spacingByName.get(key) ?? [];
      values.push(layout.itemSpacing);
      spacingByName.set(key, values);
    }
  }

  const seen = new Set<string>();
  for (const { node, screen, hidden, depth } of ctx.nodes) {
    const layout = autoLayout(node);
    if (hidden || depth < 1 || !layout) {
      continue;
    }

    const values = spacingByName.get(node.name.toLowerCase()) ?? [];
    if (values.length < 2 || seen.has(node.id)) {
      continue;
    }

    const unique = [...new Set(values.map((value) => Math.round(value)))];
    if (unique.length < 2) {
      continue;
    }

    seen.add(node.id);
    ctx.add({
      ruleId: "layout-inconsistent-gap",
      extra: node.name.toLowerCase(),
      category: "layout",
      severity: "warning",
      title: "Same named layout uses different gaps",
      detail: `“${node.name}” item spacing is ${Math.round(layout.itemSpacing)}px; other copies use ${unique.filter((value) => value !== Math.round(layout.itemSpacing)).join(", ")}px.`,
      node,
      screen,
    });
  }
}
