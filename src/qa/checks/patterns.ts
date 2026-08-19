import { normalizeName } from "../helpers";
import type { CheckContext } from "../types";

export function checkPatterns(ctx: CheckContext) {
  const byName = new Map<string, Array<{ node: SceneNode; screen: FrameNode }>>();

  for (const { node, screen, hidden, depth } of ctx.nodes) {
    if (hidden || depth === 0 || node.type === "INSTANCE") {
      continue;
    }

    const name = normalizeName(node.name);
    if (name.length >= 4) {
      const group = byName.get(name) ?? [];
      group.push({ node, screen });
      byName.set(name, group);
    }
  }

  for (const [name, group] of byName) {
    if (group.length < 3) {
      continue;
    }

    const widths = new Set(group.map((item) => Math.round(("width" in item.node ? item.node.width : 0) / 4) * 4));
    const heights = new Set(group.map((item) => Math.round(("height" in item.node ? item.node.height : 0) / 4) * 4));
    if (widths.size <= 1 && heights.size <= 1) {
      continue;
    }

    ctx.add({
      ruleId: "pattern-size-drift",
      extra: name,
      category: "patterns",
      severity: "warning",
      title: "Same pattern, different size",
      detail: `“${name}” appears ${group.length} times with mixed sizes (${[...widths].join(" / ")} × ${[...heights].join(" / ")}).`,
      node: group[0].node,
      screen: group[0].screen,
      relatedNodes: group.slice(1, 8).map((item) => item.node),
    });
  }
}
