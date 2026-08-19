import type { CheckContext, NewFinding, TextSignature } from "./types";

const DEFAULT_NAMES =
  /^(Frame|Group|Rectangle|Ellipse|Line|Vector|Polygon|Star|Boolean|Component|Section|Text|Image|Video|Slice|Instance|Variant)(\s+\d+)?$/i;

export const GENERIC_NAMES = new Set([
  "frame",
  "group",
  "rectangle",
  "container",
  "wrapper",
  "content",
  "row",
  "column",
  "stack",
  "item",
  "copy",
]);

export const DEFAULT_SPACING_SCALE = [
  0, 2, 4, 6, 8, 10, 12, 16, 20, 24, 28, 32, 40, 48, 56, 64, 80, 96, 120, 128, 160, 200,
];

export function createContext(
  library: CheckContext["library"],
  screens: FrameNode[],
  nodes: CheckContext["nodes"],
): CheckContext {
  const findings: CheckContext["findings"] = [];
  let sequence = 0;

  return {
    library,
    screens,
    nodes,
    findings,
    add(input: NewFinding) {
      if (findings.length >= 400) {
        return;
      }

      findings.push({
        id: `${input.category}:${input.node.id}:${sequence++}`,
        category: input.category,
        severity: input.severity,
        title: input.title,
        detail: input.detail,
        nodeId: input.node.id,
        nodeName: input.node.name,
        screenId: input.screen.id,
        screenName: input.screen.name,
        relatedNodeIds: input.relatedNodes?.map((node) => node.id),
        fix: input.fix,
      });
    },
  };
}

export function autoLayout(
  node: SceneNode,
): FrameNode | ComponentNode | InstanceNode | null {
  if (node.type !== "FRAME" && node.type !== "COMPONENT" && node.type !== "INSTANCE") {
    return null;
  }

  return node.layoutMode === "NONE" ? null : node;
}

export function hasChildren(
  node: BaseNode,
): node is FrameNode | GroupNode | ComponentNode | ComponentSetNode | SectionNode {
  return (
    "children" in node &&
    node.type !== "INSTANCE" &&
    node.type !== "BOOLEAN_OPERATION" &&
    node.type !== "PAGE"
  );
}

export function isDefaultName(name: string): boolean {
  return DEFAULT_NAMES.test(name.trim()) || /^Copy(\s+\d+)?$/i.test(name.trim());
}

export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/copy(\s+\d+)?$/g, "")
    .replace(/\d+/g, "")
    .replace(/[_/:-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function onScale(value: number, scale: Set<number>): boolean {
  if (scale.has(value) || scale.has(Math.round(value))) {
    return true;
  }

  for (const allowed of scale) {
    if (Math.abs(allowed - value) < 0.51) {
      return true;
    }
  }

  return false;
}

export function lineHeightKey(lineHeight: LineHeight | PluginAPI["mixed"]): string {
  if (lineHeight === figma.mixed) {
    return "mixed";
  }
  if (lineHeight.unit === "AUTO") {
    return "AUTO";
  }
  return `${lineHeight.unit}:${round(lineHeight.value, 1)}`;
}

export function textSignature(
  fontName: FontName,
  fontSize: number,
  lineHeight: LineHeight,
): TextSignature {
  return {
    family: fontName.family,
    style: fontName.style,
    size: round(fontSize, 1),
    lineHeight: lineHeightKey(lineHeight),
  };
}

export function signatureKey(signature: TextSignature): string {
  return `${signature.family}::${signature.style}::${signature.size}::${signature.lineHeight}`;
}

export function colorKey(r: number, g: number, b: number, a = 1): string {
  return `${round(r, 3)},${round(g, 3)},${round(b, 3)},${round(a, 2)}`;
}

export function colorDistance(
  a: { r: number; g: number; b: number },
  b: { r: number; g: number; b: number },
): number {
  return Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2);
}

export function solidPaints(paints: ReadonlyArray<Paint> | PluginAPI["mixed"]): SolidPaint[] {
  if (paints === figma.mixed) {
    return [];
  }

  return paints.filter(
    (paint): paint is SolidPaint => paint.type === "SOLID" && paint.visible !== false,
  );
}

export function firstText(node: SceneNode): string | null {
  if (node.type === "TEXT") {
    const value = node.characters.replace(/\s+/g, " ").trim();
    return value.length > 0 ? value.slice(0, 40) : null;
  }

  if (node.type === "INSTANCE" || !hasChildren(node)) {
    return null;
  }

  for (const child of node.children) {
    const value = firstText(child);
    if (value) {
      return value;
    }
  }

  return null;
}

export function suggestedName(node: SceneNode): string {
  const text = firstText(node);
  if (text) {
    return text;
  }

  const layout = autoLayout(node);
  if (layout) {
    return layout.layoutMode === "HORIZONTAL" ? "Row" : "Stack";
  }

  if (node.type === "FRAME") {
    return "Container";
  }

  return node.type.charAt(0) + node.type.slice(1).toLowerCase().replace(/_/g, " ");
}

export function structureKey(node: SceneNode): string | null {
  if (!hasChildren(node) || node.children.length < 2) {
    return null;
  }

  const visible = node.children.filter((child) => child.visible);
  if (visible.length < 2) {
    return null;
  }

  const layout = autoLayout(node);
  const types = visible.map((child) => child.type).join(",");
  return `${layout ? layout.layoutMode : "NONE"}|${types}|${visible.length}`;
}
