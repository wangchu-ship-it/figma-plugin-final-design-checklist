import { autoLayout } from "../helpers";
import { nearestSpacingToken, uniqueSpacingToken } from "../library";
import type { CheckContext } from "../types";

function inferredSpacingId(node: SceneNode, field: VariableBindableNodeField): string | null {
  const inferred = node.inferredVariables?.[field];
  return inferred && inferred.length === 1 ? inferred[0].id : null;
}

function bindFix(field: VariableBindableNodeField, variableId: string, name?: string) {
  return {
    kind: "bind-spacing" as const,
    label: name ? `Bind “${name}”` : "Bind matching spacing variable",
    payload: { field, variableId },
  };
}

export function checkSpacing(ctx: CheckContext) {
  for (const { node, screen, hidden, depth } of ctx.nodes) {
    if (hidden || depth === 0) {
      continue;
    }

    const layout = autoLayout(node);
    if (!layout) {
      continue;
    }

    const paddings: Array<[VariableBindableNodeField, number, string]> = [
      ["paddingTop", layout.paddingTop, "Top"],
      ["paddingRight", layout.paddingRight, "Right"],
      ["paddingBottom", layout.paddingBottom, "Bottom"],
      ["paddingLeft", layout.paddingLeft, "Left"],
    ];

    for (const [field, value, label] of paddings) {
      if (layout.boundVariables?.[field] || value === 0) {
        continue;
      }

      const inferredId = inferredSpacingId(layout, field);
      const exact = uniqueSpacingToken(ctx.library, value);
      const nearest = nearestSpacingToken(ctx.library, value);
      const variableId = inferredId ?? exact?.id;
      const tokenName = exact?.name ?? nearest?.token.name;

      if (ctx.library.hasSpacingTokens && nearest && nearest.delta > 0.5 && nearest.delta <= 2.5) {
        ctx.add({
          ruleId: "spacing-off-token",
          extra: field,
          category: "spacing",
          severity: "error",
          title: "Spacing looks like a library typo",
          detail: `${label} padding is ${Math.round(value)}px, ${nearest.delta.toFixed(0)}px off “${nearest.token.name}” (${Math.round(nearest.token.value)}px).`,
          node: layout,
          screen,
          fix: variableId ? bindFix(field, variableId, tokenName) : undefined,
        });
        continue;
      }

      if (ctx.library.hasSpacingTokens && exact) {
        ctx.add({
          ruleId: "spacing-hardcoded-token",
          extra: field,
          category: "spacing",
          severity: "warning",
          title: "Hardcoded spacing matches a library token",
          detail: `${label} padding is ${Math.round(value)}px, the same as “${exact.name}”, but it is not bound to that variable.`,
          node: layout,
          screen,
          fix: variableId ? bindFix(field, variableId, exact.name) : undefined,
        });
      }
    }

    if (layout.boundVariables?.itemSpacing) {
      continue;
    }

    const gap = layout.itemSpacing;
    const inferredId = inferredSpacingId(layout, "itemSpacing");
    const exact = uniqueSpacingToken(ctx.library, gap);
    const nearest = nearestSpacingToken(ctx.library, gap);
    const variableId = inferredId ?? exact?.id;

    if (ctx.library.hasSpacingTokens && nearest && nearest.delta > 0.5 && nearest.delta <= 2.5) {
      ctx.add({
        ruleId: "spacing-gap-off-token",
        extra: "itemSpacing",
        category: "spacing",
        severity: "error",
        title: "Gap looks like a library typo",
        detail: `Item spacing is ${Math.round(gap)}px, ${nearest.delta.toFixed(0)}px off “${nearest.token.name}” (${Math.round(nearest.token.value)}px).`,
        node: layout,
        screen,
        fix: variableId ? bindFix("itemSpacing", variableId, nearest.token.name) : undefined,
      });
      continue;
    }

    if (ctx.library.hasSpacingTokens && exact && gap !== 0) {
      ctx.add({
        ruleId: "spacing-gap-hardcoded-token",
        extra: "itemSpacing",
        category: "spacing",
        severity: "warning",
        title: "Hardcoded gap matches a library token",
        detail: `Item spacing is ${Math.round(gap)}px, the same as “${exact.name}”, but it is not bound to that variable.`,
        node: layout,
        screen,
        fix: variableId ? bindFix("itemSpacing", variableId, exact.name) : undefined,
      });
    }
  }
}
