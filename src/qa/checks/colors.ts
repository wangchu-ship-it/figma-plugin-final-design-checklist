import { colorDistance, solidPaints, toHex } from "../helpers";
import { nearestColorToken, uniqueColorToken } from "../library";
import type { CheckContext, FindingFix } from "../types";

function fillTokenized(node: SceneNode & MinimalFillsMixin): boolean {
  return (
    (typeof node.fillStyleId === "string" && node.fillStyleId.length > 0) ||
    (node.boundVariables?.fills?.length ?? 0) > 0
  );
}

function strokeTokenized(node: SceneNode & MinimalStrokesMixin): boolean {
  return (
    (typeof node.strokeStyleId === "string" && node.strokeStyleId.length > 0) ||
    (node.boundVariables?.strokes?.length ?? 0) > 0
  );
}

function colorFix(
  kind: "fill" | "stroke",
  inferredId: string | null,
  token: { id: string; name: string; kind: "variable" | "style" } | null,
): FindingFix | undefined {
  if (inferredId) {
    return {
      kind: kind === "fill" ? "bind-fill-variable" : "bind-stroke-variable",
      label: "Bind matching color variable",
      payload: { variableId: inferredId },
    };
  }

  if (!token) {
    return undefined;
  }

  if (token.kind === "variable") {
    return {
      kind: kind === "fill" ? "bind-fill-variable" : "bind-stroke-variable",
      label: `Bind “${token.name}”`,
      payload: { variableId: token.id },
    };
  }

  return {
    kind: "apply-paint-style",
    label: `Apply “${token.name}”`,
    payload: { styleId: token.id, target: kind },
  };
}

export function checkColors(ctx: CheckContext) {
  const usage = new Map<string, { count: number; r: number; g: number; b: number }>();
  const paintNodes: Array<{
    node: SceneNode & MinimalFillsMixin;
    screen: FrameNode;
    paint: SolidPaint;
    kind: "fill" | "stroke";
  }> = [];

  for (const { node, screen, hidden } of ctx.nodes) {
    if (hidden || !("fills" in node)) {
      continue;
    }

    const fillNode = node as SceneNode & MinimalFillsMixin;
    for (const paint of solidPaints(fillNode.fills)) {
      const key = toHex(paint.color.r, paint.color.g, paint.color.b);
      const current = usage.get(key);
      usage.set(key, {
        count: (current?.count ?? 0) + 1,
        r: paint.color.r,
        g: paint.color.g,
        b: paint.color.b,
      });
      paintNodes.push({ node: fillNode, screen, paint, kind: "fill" });
    }

    if ("strokes" in node) {
      const strokeNode = node as SceneNode & MinimalStrokesMixin & MinimalFillsMixin;
      for (const paint of solidPaints(strokeNode.strokes)) {
        paintNodes.push({ node: strokeNode, screen, paint, kind: "stroke" });
      }
    }
  }

  for (const { node, screen, paint, kind } of paintNodes) {
    const tokenized =
      kind === "fill"
        ? fillTokenized(node)
        : "strokes" in node && strokeTokenized(node as SceneNode & MinimalStrokesMixin);
    if (tokenized) {
      continue;
    }

    const hex = toHex(paint.color.r, paint.color.g, paint.color.b);
    const opacity = paint.opacity ?? 1;
    const exact = uniqueColorToken(ctx.library, paint.color.r, paint.color.g, paint.color.b, opacity);
    const nearest = nearestColorToken(ctx.library, paint.color.r, paint.color.g, paint.color.b, opacity);
    const inferred =
      kind === "fill"
        ? node.inferredVariables?.fills?.[0]
        : node.inferredVariables?.strokes?.[0];
    const uniqueInferred = inferred && inferred.length === 1 ? inferred[0].id : null;

    if (ctx.library.hasColorTokens && nearest && nearest.distance > 0.004 && nearest.distance <= 0.035) {
      ctx.add({
        ruleId: "color-hex-off-token",
        extra: `${kind}:${hex}`,
        category: "colors",
        severity: "error",
        title: "Hardcoded hex is off a library color",
        detail: `${kind === "fill" ? "Fill" : "Stroke"} ${hex} is close to “${nearest.token.name}” (${nearest.token.hex}) but not the same value.`,
        node,
        screen,
        fix: colorFix(kind, uniqueInferred, nearest.token),
      });
      continue;
    }

    if (ctx.library.hasColorTokens && exact) {
      ctx.add({
        ruleId: "color-hex-unbound",
        extra: `${kind}:${hex}`,
        category: "colors",
        severity: "warning",
        title: "Hardcoded hex matches a library color",
        detail: `${kind === "fill" ? "Fill" : "Stroke"} is ${hex}, the same as “${exact.name}”, but it is a raw hex instead of the variable or style.`,
        node,
        screen,
        fix: colorFix(kind, uniqueInferred, exact),
      });
      continue;
    }

    if (ctx.library.hasColorTokens) {
      continue;
    }

    const own = usage.get(hex);
    if (!own || own.count > 1) {
      continue;
    }

    const near = [...usage.values()].find(
      (entry) => entry.count >= 3 && colorDistance(entry, paint.color) > 0 && colorDistance(entry, paint.color) < 0.04,
    );
    if (near) {
      ctx.add({
        ruleId: "color-near-palette",
        extra: `${kind}:${hex}`,
        category: "colors",
        severity: "warning",
        title: "Hardcoded hex is slightly off a repeated color",
        detail: `${hex} is a one-off near another fill used in these screens. Reuse the same value if this was not intentional.`,
        node,
        screen,
      });
    }
  }
}
