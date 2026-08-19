import { isDefaultName, structureKey, suggestedName } from "../helpers";
import type { CheckContext } from "../types";

export function checkComponents(ctx: CheckContext) {
  const clusters = new Map<string, Array<{ node: SceneNode; screen: FrameNode }>>();

  for (const { node, screen, hidden, depth } of ctx.nodes) {
    if (hidden) {
      continue;
    }

    if (node.type === "INSTANCE" && isDefaultName(node.name)) {
      ctx.add({
        ruleId: "component-instance-default-name",
        category: "components",
        severity: "warning",
        title: "Component instance has a default name",
        detail: `“${node.name}” should use the component or purpose name so screens stay searchable.`,
        node,
        screen,
      });
    }

    if (node.type === "COMPONENT" && isDefaultName(node.name)) {
      ctx.add({
        ruleId: "component-default-name",
        category: "components",
        severity: "error",
        title: "Component is still using a default name",
        detail: `Rename “${node.name}” before treating it as part of the design system.`,
        node,
        screen,
        fix: {
          kind: "rename",
          label: `Rename to “${suggestedName(node)}”`,
          payload: { name: suggestedName(node) },
        },
      });
    }

    if (depth === 0 || node.type === "INSTANCE") {
      continue;
    }

    const key = structureKey(node);
    if (!key) {
      continue;
    }

    const group = clusters.get(key) ?? [];
    group.push({ node, screen });
    clusters.set(key, group);
  }

  for (const [key, group] of clusters) {
    if (group.length < 3) {
      continue;
    }

    const uniqueScreens = new Set(group.map((item) => item.screen.id));
    ctx.add({
      ruleId: "component-repeated-structure",
      extra: key,
      category: "components",
      severity: uniqueScreens.size > 1 ? "warning" : "info",
      title: "Repeated UI is not a component",
      detail: `${group.length} similar frames share the same structure. Convert one to a component and replace the copies with instances.`,
      node: group[0].node,
      screen: group[0].screen,
      relatedNodes: group.slice(1, 8).map((item) => item.node),
    });
  }
}
