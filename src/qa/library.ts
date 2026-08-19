import { colorDistance, DEFAULT_SPACING_SCALE, lineHeightKey, signatureKey, toHex } from "./helpers";
import type { ColorToken, Library, SpacingToken } from "./types";

function isAlias(value: VariableValue): value is VariableAlias {
  return typeof value === "object" && value != null && "type" in value && value.type === "VARIABLE_ALIAS";
}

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

function isSpacingVariable(variable: Variable): boolean {
  if (variable.resolvedType !== "FLOAT") {
    return false;
  }

  if (variable.scopes.includes("GAP") || variable.scopes.includes("ALL_SCOPES")) {
    return true;
  }

  return /space|spacing|gap|padding|stack|inset|margin/i.test(variable.name);
}

function isRadiusVariable(variable: Variable): boolean {
  return variable.resolvedType === "FLOAT" && (/radius|corner|round/i.test(variable.name) || variable.scopes.includes("CORNER_RADIUS"));
}

async function resolveRgba(variable: Variable, depth = 0): Promise<RGBA | null> {
  const value = firstModeValue(variable);
  if (value == null || depth > 8) {
    return null;
  }
  if (isAlias(value)) {
    const next = await figma.variables.getVariableByIdAsync(value.id);
    return next ? resolveRgba(next, depth + 1) : null;
  }
  return rgbaFromValue(value);
}

async function resolveFloat(variable: Variable, depth = 0): Promise<number | null> {
  const value = firstModeValue(variable);
  if (value == null || depth > 8) {
    return null;
  }
  if (isAlias(value)) {
    const next = await figma.variables.getVariableByIdAsync(value.id);
    return next ? resolveFloat(next, depth + 1) : null;
  }
  return floatFromValue(value);
}

async function importTeamLibraryVariables(): Promise<Variable[]> {
  try {
    const collections = await figma.teamLibrary.getAvailableLibraryVariableCollectionsAsync();
    const imported: Variable[] = [];

    for (const collection of collections) {
      const descriptors = await figma.teamLibrary.getVariablesInLibraryCollectionAsync(collection.key);
      for (const descriptor of descriptors) {
        if (descriptor.resolvedType !== "COLOR" && descriptor.resolvedType !== "FLOAT") {
          continue;
        }
        try {
          imported.push(await figma.variables.importVariableByKeyAsync(descriptor.key));
        } catch {
          // Library not enabled for this user, or the variable cannot be imported.
        }
      }
    }

    return imported;
  } catch {
    return [];
  }
}

export async function loadLibrary(): Promise<Library> {
  const [textStyles, paintStyles, localColors, localFloats, teamVariables] = await Promise.all([
    figma.getLocalTextStylesAsync(),
    figma.getLocalPaintStylesAsync(),
    figma.variables.getLocalVariablesAsync("COLOR"),
    figma.variables.getLocalVariablesAsync("FLOAT"),
    importTeamLibraryVariables(),
  ]);

  const variablesById = new Map<string, Variable>();
  for (const variable of [...localColors, ...localFloats, ...teamVariables]) {
    variablesById.set(variable.id, variable);
  }
  const allVariables = [...variablesById.values()];
  const colorVariables = allVariables.filter((variable) => variable.resolvedType === "COLOR");
  const floatVariables = allVariables.filter((variable) => variable.resolvedType === "FLOAT");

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
    const rgba = await resolveRgba(variable);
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
      hex: toHex(rgba.r, rgba.g, rgba.b),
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
      hex: toHex(solid.color.r, solid.color.g, solid.color.b),
    });
  }

  const spacingTokens: SpacingToken[] = [];
  const spacingValues = new Set<number>();
  const radiusValues = new Set<number>();

  for (const variable of floatVariables) {
    const value = await resolveFloat(variable);
    if (value == null) {
      continue;
    }

    if (isSpacingVariable(variable)) {
      spacingTokens.push({ id: variable.id, name: variable.name, value });
      spacingValues.add(value);
    }
    if (isRadiusVariable(variable)) {
      radiusValues.add(value);
    }
  }

  const hasSpacingTokens = spacingTokens.length > 0;
  if (!hasSpacingTokens) {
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
    spacingTokens,
    radiusValues,
    fontFamilies,
    fontSizes,
    stylesBySignature,
    colorTokens,
    hasTextStyles: textStyles.length > 0,
    hasColorTokens: colorTokens.length > 0,
    hasSpacingTokens,
  };
}

export function nearestColorToken(
  library: Library,
  r: number,
  g: number,
  b: number,
  a = 1,
): { token: ColorToken; distance: number } | null {
  let best: { token: ColorToken; distance: number } | null = null;

  for (const token of library.colorTokens) {
    if (Math.abs(token.a - a) > 0.08) {
      continue;
    }
    const distance = colorDistance(token, { r, g, b });
    if (!best || distance < best.distance) {
      best = { token, distance };
    }
  }

  return best;
}

export function uniqueColorToken(
  library: Library,
  r: number,
  g: number,
  b: number,
  a = 1,
): ColorToken | null {
  const nearest = nearestColorToken(library, r, g, b, a);
  if (!nearest || nearest.distance > 0.004) {
    return null;
  }

  const matches = library.colorTokens.filter(
    (token) => colorDistance(token, { r, g, b }) <= 0.004 && Math.abs(token.a - a) <= 0.08,
  );
  return matches.length === 1 ? matches[0] : nearest.token;
}

export function nearestSpacingToken(
  library: Library,
  value: number,
): { token: SpacingToken; delta: number } | null {
  if (library.spacingTokens.length === 0) {
    return null;
  }

  let best: { token: SpacingToken; delta: number } | null = null;
  for (const token of library.spacingTokens) {
    const delta = Math.abs(token.value - value);
    if (!best || delta < best.delta) {
      best = { token, delta };
    }
  }
  return best;
}

export function uniqueSpacingToken(library: Library, value: number): SpacingToken | null {
  const matches = library.spacingTokens.filter((token) => Math.abs(token.value - value) < 0.51);
  return matches.length === 1 ? matches[0] : null;
}
