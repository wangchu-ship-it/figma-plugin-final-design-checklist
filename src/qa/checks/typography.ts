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

    if (ctx.library.hasTextStyles && !usesStyle) {
      const matches = matchingStyles(ctx, segment);
      ctx.add({
        category: "typography",
        severity: "error",
        title: "Text is not using a library text style",
        detail: `${segment.fontName.family} ${segment.fontName.style} / ${segment.fontSize}px is applied as a raw value.`,
        node,
        screen,
        fix:
          matches.length === 1
            ? {
                kind: "apply-text-style",
                label: `Apply “${matches[0].name}”`,
                payload: { styleId: matches[0].id },
              }
            : undefined,
      });
    }

    if (ctx.library.hasTextStyles && !ctx.library.fontFamilies.has(segment.fontName.family)) {
      ctx.add({
        category: "typography",
        severity: "error",
        title: "Font family is not in the design library",
        detail: `“${segment.fontName.family}” is not used by any local text style.`,
        node,
        screen,
      });
    }

    if (ctx.library.hasTextStyles && !ctx.library.fontSizes.has(segment.fontSize) && !usesStyle) {
      ctx.add({
        category: "typography",
        severity: "warning",
        title: "Font size is not in the design library",
        detail: `${segment.fontSize}px is not defined by a local text style.`,
        node,
        screen,
      });
    }

    if (ctx.library.hasTextStyles && usesStyle) {
      const matches = matchingStyles(ctx, segment);
      const style = matches.find((item) => item.id === segment.textStyleId) ?? ctx.library.textStyles.find((item) => item.id === segment.textStyleId);
      if (style && lineHeightKey(style.lineHeight) !== lineHeightKey(segment.lineHeight)) {
        ctx.add({
          category: "typography",
          severity: "warning",
          title: "Line height does not match the text style",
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
