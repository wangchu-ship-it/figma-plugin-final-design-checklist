figma.showUI(__html__, { width: 360, height: 240, themeColors: true });

figma.ui.onmessage = (message: { type: string }) => {
  if (message.type === "close") {
    figma.closePlugin();
  }
};
