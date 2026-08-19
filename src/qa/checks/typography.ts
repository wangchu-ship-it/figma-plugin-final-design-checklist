import { lineHeightKey, signatureKey, textSignature } from "../helpers";
import type { CheckContext } from "../types";

type Segment = {
  fontName: FontName;
  fontSize: number;
  lineHeight: LineHeight;
  textStyleId: string;
};

function segments(node: TextNode): Segment[] {
  return node.getStyledTextSegments(["fontName", "fontSize", "lineHeight", "textStyleId"]);
}

function matchingStyles(ctx: CheckContext, segment: Segment): TextStyle[] {
  const exact = ctx.library.stylesBySignature.get(
    signatureKey(textSignature(segment.fontName, segment.fontSize, segment.lineHeight)),
  );
  if (exact && exact.length > 0) {
    return exact;
  }

  return ctx.library.textStyles.filter(
    (style) =>
      style.fontName.family === segment.fontName.family &&
      style.fontName.style === segment.fontName.style &&
      Math.abs(style.fontSize - segment.fontSize) < 0.1,
  );
}

function nearestLibrarySize(sizes: Set<number>, size: number): { size: number; delta: number } | null {
  let best: { size: number; delta: number } | null = null;
  for (const allowed of sizes) {
    const delta = Math.abs(allowed - size);
    if (!best || delta < best.delta) {
      best = { size: allowed, delta };
    }
  }
  return best;
}

export function checkTypography(ctx: CheckContext) {
  const sizeUsage = new Map<number, number>();
  const familyUsage = new Map<string, number>();
  const texts: Array<{ node: TextNode; screen: FrameNode; segment: Segment }> = [];

  for (const { node, screen, hidden } of ctx.nodes) {
    if (hidden || node.type !== "TEXT") {
      continue;
    }

    for (const segment of segments(node)) {
      texts.push({ node, screen, segment });
      sizeUsage.set(segment.fontSize, (sizeUsage.get(segment.fontSize) ?? 0) + 1);
      familyUsage.set(segment.fontName.family, (familyUsage.get(segment.fontName.family) ?? 0) + 1);
    }
  }

  const dominantFamily = [...familyUsage.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

  for (const { node, screen, segment } of texts) {
    const usesStyle = segment.textStyleId.length > 0;
    const matches = matchingStyles(ctx, segment);

    if (ctx.library.hasTextStyles && !usesStyle) {
      const nearest = nearestLibrarySize(ctx.library.fontSizes, segment.fontSize);
      if (nearest && nearest.delta > 0.2 && nearest.delta <= 1.5) {
        ctx.add({
          ruleId: "type-size-off-library",
          extra: String(segment.fontSize),
          category: "typography",
          severity: "error",
          title: "Font size looks like a library typo",
          detail: `${segment.fontSize}px is ${nearest.delta.toFixed(0)}px off the library size ${nearest.size}px.`,
          node,
          screen,
        });
      } else if (matches.length === 1) {
        ctx.add({
          ruleId: "type-unbound-style",
          extra: matches[0].id,
          category: "typography",
          severity: "warning",
          title: "Text matches a library style but is not linked",
          detail: `${segment.fontName.family} ${segment.fontName.style} / ${segment.fontSize}px matches “${matches[0].name}”.`,
          node,
          screen,
          fix: {
            kind: "apply-text-style",
            label: `Apply “${matches[0].name}”`,
            payload: { styleId: matches[0].id },
          },
        });
      }
    }

    if (ctx.library.hasTextStyles && usesStyle) {
      const style =
        matches.find((item) => item.id === segment.textStyleId) ??
        ctx.library.textStyles.find((item) => item.id === segment.textStyleId);
      if (style && lineHeightKey(style.lineHeight) !== lineHeightKey(segment.lineHeight)) {
        ctx.add({
          ruleId: "type-line-height-override",
          extra: style.id,
          category: "typography",
          severity: "warning",
          title: "Line height was overridden off the text style",
          detail: `Style “${style.name}” expects ${lineHeightKey(style.lineHeight)}, found ${lineHeightKey(segment.lineHeight)}.`,
          node,
          screen,
          fix: {
            kind: "apply-text-style",
            label: "Re-apply text style",
            payload: { styleId: style.id },
          },
        });
      }
    }

    if (!ctx.library.hasTextStyles && dominantFamily && segment.fontName.family !== dominantFamily) {
      ctx.add({
        ruleId: "type-inconsistent-family",
        extra: segment.fontName.family,
        category: "typography",
        severity: "warning",
        title: "Inconsistent font family",
        detail: `Most text uses ${dominantFamily}; this layer uses ${segment.fontName.family}.`,
        node,
        screen,
      });
    }

    const sizeCount = sizeUsage.get(segment.fontSize) ?? 0;
    if (!ctx.library.hasTextStyles && sizeCount === 1 && sizeUsage.size > 3) {
      ctx.add({
        ruleId: "type-one-off-size",
        extra: String(segment.fontSize),
        category: "typography",
        severity: "info",
        title: "One-off font size",
        detail: `${segment.fontSize}px is only used once. Check it against nearby type styles.`,
        node,
        screen,
      });
    }
  }
}
