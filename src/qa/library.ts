import { colorKey, DEFAULT_SPACING_SCALE, lineHeightKey, signatureKey } from "./helpers";
import type { ColorToken, Library } from "./types";

function rgbaFromValue(value: VariableValue): RGBA | null {
  if (typeof value === "object" && value && "r" in value && "g" in value && "b" in value) {
    return value as RGBA;
  }
  return null;
}

function floatFromValue(value: VariableValue): number | null {
  return typeof value === "number" ? value : null;
}

function firstModeValue(variable: Variable): VariableValue | null {
  const modeId = Object.keys(variable.valuesByMode)[0];
  return modeId ? variable.valuesByMode[modeId] : null;
}

export async function loadLibrary(): Promise<Library> {
  const [textStyles, paintStyles, colorVariables, floatVariables] = await Promise.all([
    figma.getLocalTextStylesAsync(),
    figma.getLocalPaintStylesAsync(),
    figma.variables.getLocalVariablesAsync("COLOR"),
    figma.variables.getLocalVariablesAsync("FLOAT"),
  ]);

  const stylesBySignature = new Map<string, TextStyle[]>();
  const fontFamilies = new Set<string>();
  const fontSizes = new Set<number>();

  for (const style of textStyles) {
    fontFamilies.add(style.fontName.family);
    fontSizes.add(style.fontSize);
    const key = signatureKey({
      family: style.fontName.family,
      style: style.fontName.style,
      size: style.fontSize,
      lineHeight: lineHeightKey(style.lineHeight),
    });
    const existing = stylesBySignature.get(key) ?? [];
    existing.push(style);
    stylesBySignature.set(key, existing);
  }

  const colorTokens: ColorToken[] = [];

  for (const variable of colorVariables) {
    const rgba = rgbaFromValue(firstModeValue(variable) ?? 0);
    if (!rgba) {
      continue;
    }
    colorTokens.push({
      id: variable.id,
      name: variable.name,
      kind: "variable",
      r: rgba.r,
      g: rgba.g,
      b: rgba.b,
      a: rgba.a,
    });
  }

  for (const style of paintStyles) {
    const solid = style.paints.find((paint): paint is SolidPaint => paint.type === "SOLID");
    if (!solid) {
      continue;
    }
    colorTokens.push({
      id: style.id,
      name: style.name,
      kind: "style",
      r: solid.color.r,
      g: solid.color.g,
      b: solid.color.b,
      a: solid.opacity ?? 1,
    });
  }

  const spacingValues = new Set<number>();
  const radiusValues = new Set<number>();

  for (const variable of floatVariables) {
    const value = floatFromValue(firstModeValue(variable) ?? "");
    if (value == null) {
      continue;
    }

    const name = variable.name.toLowerCase();
    if (/space|spacing|gap|padding|stack|inset|margin/.test(name)) {
      spacingValues.add(value);
    }
    if (/radius|corner|round/.test(name)) {
      radiusValues.add(value);
    }
  }

  if (spacingValues.size === 0) {
    for (const value of DEFAULT_SPACING_SCALE) {
      spacingValues.add(value);
    }
  } else {
    spacingValues.add(0);
  }

  return {
    textStyles,
    paintStyles,
    colorVariables,
    floatVariables,
    spacingValues,
    radiusValues,
    fontFamilies,
    fontSizes,
    stylesBySignature,
    colorTokens,
    hasTextStyles: textStyles.length > 0,
    hasColorTokens: colorTokens.length > 0,
    hasSpacingTokens: floatVariables.some((variable) =>
      /space|spacing|gap|padding|stack|inset|margin/i.test(variable.name),
    ),
  };
}

export function uniqueColorToken(
  library: Library,
  r: number,
  g: number,
  b: number,
  a = 1,
): ColorToken | null {
  const exact = library.colorTokens.filter((token) => colorKey(token.r, token.g, token.b, token.a) === colorKey(r, g, b, a));
  if (exact.length === 1) {
    return exact[0];
  }

  const close = library.colorTokens.filter((token) => {
    const distance = Math.sqrt((token.r - r) ** 2 + (token.g - g) ** 2 + (token.b - b) ** 2);
    return distance < 0.02 && Math.abs(token.a - a) < 0.05;
  });

  return close.length === 1 ? close[0] : null;
}
