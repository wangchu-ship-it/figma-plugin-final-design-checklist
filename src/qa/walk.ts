import type { WalkedNode } from "./types";

function shouldRecurse(node: SceneNode): boolean {
  return (
    node.type === "FRAME" ||
    node.type === "GROUP" ||
    node.type === "COMPONENT" ||
    node.type === "COMPONENT_SET" ||
    node.type === "SECTION" ||
    node.type === "BOOLEAN_OPERATION"
  );
}

export function walkScreen(screen: FrameNode): WalkedNode[] {
  const nodes: WalkedNode[] = [];

  const visit = (node: SceneNode, depth: number) => {
    const hidden = "visible" in node && !node.visible;
    nodes.push({ node, screen, depth, hidden });

    if (hidden || !shouldRecurse(node) || !("children" in node)) {
      return;
    }

    for (const child of node.children) {
      visit(child, depth + 1);
    }
  };

  visit(screen, 0);
  return nodes;
}
