import type { Finding, FindingFix } from "./types";

async function loadTextFonts(node: TextNode) {
  if (node.fontName === figma.mixed) {
    const fonts = node.getStyledTextSegments(["fontName"]).map((segment) => segment.fontName);
    const unique = new Map(fonts.map((font) => [`${font.family}::${font.style}`, font]));
    await Promise.all([...unique.values()].map((font) => figma.loadFontAsync(font)));
    return;
  }

  await figma.loadFontAsync(node.fontName);
}

function clonePaints(paints: ReadonlyArray<Paint>): Paint[] {
  return paints.map((paint) => ({ ...paint }));
}

export async function applyFix(node: SceneNode, fix: FindingFix): Promise<void> {
  if (fix.kind === "rename") {
    node.name = String(fix.payload.name);
    return;
  }

  if (fix.kind === "apply-text-style" && node.type === "TEXT") {
    await loadTextFonts(node);
    await node.setTextStyleIdAsync(String(fix.payload.styleId));
    return;
  }

  if (fix.kind === "apply-paint-style" && "setFillStyleIdAsync" in node) {
    if (fix.payload.target === "stroke" && "setStrokeStyleIdAsync" in node) {
      await node.setStrokeStyleIdAsync(String(fix.payload.styleId));
      return;
    }
    await node.setFillStyleIdAsync(String(fix.payload.styleId));
    return;
  }

  if (fix.kind === "bind-fill-variable" && "fills" in node && node.fills !== figma.mixed) {
    const variable = await figma.variables.getVariableByIdAsync(String(fix.payload.variableId));
    if (!variable) {
      return;
    }
    const paints = clonePaints(node.fills);
    const index = paints.findIndex((paint) => paint.type === "SOLID");
    if (index < 0 || paints[index].type !== "SOLID") {
      return;
    }
    paints[index] = figma.variables.setBoundVariableForPaint(paints[index], "color", variable);
    node.fills = paints;
    return;
  }

  if (fix.kind === "bind-stroke-variable" && "strokes" in node) {
    const variable = await figma.variables.getVariableByIdAsync(String(fix.payload.variableId));
    if (!variable) {
      return;
    }
    const paints = clonePaints(node.strokes);
    const index = paints.findIndex((paint) => paint.type === "SOLID");
    if (index < 0 || paints[index].type !== "SOLID") {
      return;
    }
    paints[index] = figma.variables.setBoundVariableForPaint(paints[index], "color", variable);
    node.strokes = paints;
    return;
  }

  if (fix.kind === "bind-spacing") {
    const variable = await figma.variables.getVariableByIdAsync(String(fix.payload.variableId));
    if (!variable) {
      return;
    }
    node.setBoundVariable(String(fix.payload.field) as VariableBindableNodeField, variable);
  }
}

export async function applyFindingFix(finding: Finding): Promise<boolean> {
  if (!finding.fix) {
    return false;
  }

  const node = await figma.getNodeByIdAsync(finding.nodeId);
  if (!node || node.type === "DOCUMENT" || node.type === "PAGE") {
    return false;
  }

  await applyFix(node as SceneNode, finding.fix);
  return true;
}
