export type FindingCategory =
  | "spacing"
  | "typography"
  | "colors"
  | "components"
  | "layout"
  | "hygiene"
  | "patterns"
  | "cross-screen";

export type Severity = "error" | "warning" | "info";

export type FixKind =
  | "rename"
  | "apply-text-style"
  | "apply-paint-style"
  | "bind-fill-variable"
  | "bind-stroke-variable"
  | "bind-spacing"
  | "set-item-spacing";

export type FindingFix = {
  kind: FixKind;
  label: string;
  payload: Record<string, string | number>;
};

export type Finding = {
  id: string;
  category: FindingCategory;
  severity: Severity;
  title: string;
  detail: string;
  nodeId: string;
  nodeName: string;
  screenId: string;
  screenName: string;
  relatedNodeIds?: string[];
  fix?: FindingFix;
};

export type LibrarySummary = {
  textStyles: number;
  paintStyles: number;
  colorVariables: number;
  spacingTokens: number;
};

export type QaReport = {
  screenCount: number;
  nodeCount: number;
  library: LibrarySummary;
  counts: Record<Severity, number>;
  findings: Finding[];
};

export type WalkedNode = {
  node: SceneNode;
  screen: FrameNode;
  depth: number;
  hidden: boolean;
};

export type ColorToken = {
  id: string;
  name: string;
  kind: "variable" | "style";
  r: number;
  g: number;
  b: number;
  a: number;
};

export type TextSignature = {
  family: string;
  style: string;
  size: number;
  lineHeight: string;
};

export type Library = {
  textStyles: TextStyle[];
  paintStyles: PaintStyle[];
  colorVariables: Variable[];
  floatVariables: Variable[];
  spacingValues: Set<number>;
  radiusValues: Set<number>;
  fontFamilies: Set<string>;
  fontSizes: Set<number>;
  stylesBySignature: Map<string, TextStyle[]>;
  colorTokens: ColorToken[];
  hasTextStyles: boolean;
  hasColorTokens: boolean;
  hasSpacingTokens: boolean;
};

export type CheckContext = {
  library: Library;
  screens: FrameNode[];
  nodes: WalkedNode[];
  findings: Finding[];
  add: (input: NewFinding) => void;
};

export type NewFinding = {
  category: FindingCategory;
  severity: Severity;
  title: string;
  detail: string;
  node: SceneNode;
  screen: FrameNode;
  relatedNodes?: SceneNode[];
  fix?: FindingFix;
};
