import { autoLayout, onScale } from "../helpers";
import type { CheckContext } from "../types";

function inferredSpacingId(node: SceneNode, field: VariableBindableNodeField): string | null {
  const inferred = node.inferredVariables?.[field];
  return inferred && inferred.length === 1 ? inferred[0].id : null;
}

export function checkSpacing(ctx: CheckContext) {
  const scale = ctx.library.spacingValues;

  for (const { node, screen, hidden, depth } of ctx.nodes) {
    if (hidden || !autoLayout(node) || depth === 0) {
      continue;
    }

    const layout = autoLayout(node);
    if (!layout) {
      continue;
    }

    const paddings: Array<[VariableBindableNodeField, number]> = [
      ["paddingTop", layout.paddingTop],
      ["paddingRight", layout.paddingRight],
      ["paddingBottom", layout.paddingBottom],
      ["paddingLeft", layout.paddingLeft],
    ];

    for (const [field, value] of paddings) {
      if (onScale(value, scale)) {
        continue;
      }

      const bound = layout.boundVariables?.[field];
      if (bound) {
        continue;
      }

      const inferredId = inferredSpacingId(layout, field);
      ctx.add({
        category: "spacing",
        severity: ctx.library.hasSpacingTokens ? "error" : "warning",
        title: "Padding is off the spacing scale",
        detail: `${field.replace("padding", "")} padding is ${Math.round(value)}px. Use a spacing token or scale value.`,
        node,
        screen,
        fix: inferredId
          ? {
              kind: "bind-spacing",
              label: "Bind matching spacing variable",
              payload: { field, variableId: inferredId },
            }
          : undefined,
      });
    }

    if (!onScale(layout.itemSpacing, scale) && !layout.boundVariables?.itemSpacing) {
      const inferredId = inferredSpacingId(layout, "itemSpacing");
      ctx.add({
        category: "spacing",
        severity: ctx.library.hasSpacingTokens ? "error" : "warning",
        title: "Gap is off the spacing scale",
        detail: `Item spacing is ${Math.round(layout.itemSpacing)}px.`,
        node: layout,
        screen,
        fix: inferredId
          ? {
              kind: "bind-spacing",
              label: "Bind matching spacing variable",
              payload: { field: "itemSpacing", variableId: inferredId },
            }
          : undefined,
      });
    }
  }
}
