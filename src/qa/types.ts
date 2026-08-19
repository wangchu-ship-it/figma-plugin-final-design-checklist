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

export type ReviewStatus = "open" | "resolved";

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
  ruleId: string;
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
  status: ReviewStatus;
  comment: string;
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
  resolvedCount: number;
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
  hex: string;
};

export type SpacingToken = {
  id: string;
  name: string;
  value: number;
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
  spacingTokens: SpacingToken[];
  radiusValues: Set<number>;
  fontFamilies: Set<string>;
  fontSizes: Set<number>;
  stylesBySignature: Map<string, TextStyle[]>;
  colorTokens: ColorToken[];
  hasTextStyles: boolean;
  hasColorTokens: boolean;
  hasSpacingTokens: boolean;
};

export type ReviewNote = {
  status: ReviewStatus;
  comment: string;
  updatedAt: number;
};

export type ReviewStore = Record<string, ReviewNote>;

export type CheckContext = {
  library: Library;
  screens: FrameNode[];
  nodes: WalkedNode[];
  review: ReviewStore;
  findings: Finding[];
  add: (input: NewFinding) => void;
};

export type NewFinding = {
  ruleId: string;
  category: FindingCategory;
  severity: Severity;
  title: string;
  detail: string;
  node: SceneNode;
  screen: FrameNode;
  extra?: string;
  relatedNodes?: SceneNode[];
  fix?: FindingFix;
};
