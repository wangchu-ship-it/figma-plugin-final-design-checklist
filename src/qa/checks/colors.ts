import { colorDistance, colorKey, solidPaints } from "../helpers";
import { uniqueColorToken } from "../library";
import type { CheckContext } from "../types";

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
      const key = colorKey(paint.color.r, paint.color.g, paint.color.b, paint.opacity ?? 1);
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
    const tokenized = kind === "fill" ? fillTokenized(node) : "strokes" in node && strokeTokenized(node as SceneNode & MinimalStrokesMixin);
    if (tokenized) {
      continue;
    }

    const token = uniqueColorToken(
      ctx.library,
      paint.color.r,
      paint.color.g,
      paint.color.b,
      paint.opacity ?? 1,
    );
    const inferred =
      kind === "fill"
        ? node.inferredVariables?.fills?.[0]
        : "inferredVariables" in node
          ? node.inferredVariables?.strokes?.[0]
          : undefined;
    const uniqueInferred = inferred && inferred.length === 1 ? inferred[0] : null;

    if (ctx.library.hasColorTokens) {
      ctx.add({
        category: "colors",
        severity: "error",
        title: kind === "fill" ? "Fill is not using a color token" : "Stroke is not using a color token",
        detail: token
          ? `Raw color is close to “${token.name}”. Bind the variable or style instead of a hardcoded value.`
          : "This solid color is hardcoded instead of a variable or paint style.",
        node,
        screen,
        fix: uniqueInferred
          ? {
              kind: kind === "fill" ? "bind-fill-variable" : "bind-stroke-variable",
              label: "Bind matching color variable",
              payload: { variableId: uniqueInferred.id },
            }
          : token
            ? token.kind === "variable"
              ? {
                  kind: kind === "fill" ? "bind-fill-variable" : "bind-stroke-variable",
                  label: `Bind “${token.name}”`,
                  payload: { variableId: token.id },
                }
              : {
                  kind: "apply-paint-style",
                  label: `Apply “${token.name}”`,
                  payload: { styleId: token.id, target: kind },
                }
            : undefined,
      });
      continue;
    }

    const key = colorKey(paint.color.r, paint.color.g, paint.color.b, paint.opacity ?? 1);
    const own = usage.get(key);
    if (!own || own.count > 1) {
      continue;
    }

    const near = [...usage.values()].find(
      (entry) => entry.count >= 3 && colorDistance(entry, paint.color) > 0 && colorDistance(entry, paint.color) < 0.04,
    );
    if (near) {
      ctx.add({
        category: "colors",
        severity: "warning",
        title: "Color is slightly off a repeated palette value",
        detail: "This one-off color is very close to a color used elsewhere. Reuse the same fill.",
        node,
        screen,
      });
    }
  }
}
