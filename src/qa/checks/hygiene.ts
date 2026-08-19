import { firstText, hasChildren, isDefaultName, suggestedName } from "../helpers";
import type { CheckContext } from "../types";

export function checkHygiene(ctx: CheckContext) {
  for (const { node, screen, hidden, depth } of ctx.nodes) {
    if (hidden && depth > 0) {
      ctx.add({
        ruleId: "hygiene-hidden",
        category: "hygiene",
        severity: "info",
        title: "Hidden leftover layer",
        detail: `“${node.name}” is hidden. Remove it if it is not needed for a prototype or breakpoint.`,
        node,
        screen,
      });
      continue;
    }

    if (hidden) {
      continue;
    }

    if (isDefaultName(node.name) && node.type !== "TEXT") {
      const name = suggestedName(node);
      ctx.add({
        ruleId: "hygiene-default-name",
        category: "hygiene",
        severity: depth === 0 ? "error" : "warning",
        title: depth === 0 ? "Screen has a default frame name" : "Layer has a default name",
        detail: `“${node.name}” should describe the screen or UI purpose.`,
        node,
        screen,
        fix: {
          kind: "rename",
          label: `Rename to “${name}”`,
          payload: { name },
        },
      });
    }

    if (node.type === "TEXT" && node.autoRename === false && isDefaultName(node.name) && firstText(node)) {
      const name = suggestedName(node);
      ctx.add({
        ruleId: "hygiene-text-name",
        category: "hygiene",
        severity: "info",
        title: "Text layer is mislabeled",
        detail: `Rename “${node.name}” so the layer list stays readable.`,
        node,
        screen,
        fix: {
          kind: "rename",
          label: `Rename to “${name}”`,
          payload: { name },
        },
      });
    }

    if (hasChildren(node) && node.type === "FRAME" && node.children.length === 0 && depth > 0) {
      const fills = "fills" in node ? node.fills : [];
      const hasFill = fills !== figma.mixed && fills.some((paint) => paint.visible !== false);
      if (!hasFill) {
        ctx.add({
          ruleId: "hygiene-empty-frame",
          category: "hygiene",
          severity: "info",
          title: "Empty frame",
          detail: `“${node.name}” has no children and no fill. Remove it if it is leftover.`,
          node,
          screen,
        });
      }
    }
  }
}
