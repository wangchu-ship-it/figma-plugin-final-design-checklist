export async function getSceneNode(id: string | null | undefined): Promise<SceneNode | null> {
  if (!id || id.includes("#") || id.includes("__")) {
    return null;
  }

  try {
    const node = await figma.getNodeByIdAsync(id);
    if (!node || node.type === "DOCUMENT" || node.type === "PAGE") {
      return null;
    }
    return node as SceneNode;
  } catch {
    return null;
  }
}

export async function getFrameNode(id: string | null | undefined): Promise<FrameNode | null> {
  const node = await getSceneNode(id);
  return node && node.type === "FRAME" ? node : null;
}
