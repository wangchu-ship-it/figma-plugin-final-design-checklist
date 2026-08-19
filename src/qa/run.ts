import { checkColors } from "./checks/colors";
import { checkComponents } from "./checks/components";
import { checkCrossScreen } from "./checks/crossScreen";
import { checkHygiene } from "./checks/hygiene";
import { checkLayout } from "./checks/layout";
import { checkPatterns } from "./checks/patterns";
import { checkSpacing } from "./checks/spacing";
import { checkTypography } from "./checks/typography";
import { createContext } from "./helpers";
import { loadLibrary } from "./library";
import type { QaReport } from "./types";
import { walkScreen } from "./walk";

export async function runQa(screens: FrameNode[]): Promise<QaReport> {
  const library = await loadLibrary();
  const nodes = screens.flatMap(walkScreen);
  const ctx = createContext(library, screens, nodes);

  checkHygiene(ctx);
  checkSpacing(ctx);
  checkTypography(ctx);
  checkColors(ctx);
  checkComponents(ctx);
  checkLayout(ctx);
  checkPatterns(ctx);
  checkCrossScreen(ctx);

  const counts = { error: 0, warning: 0, info: 0 };
  for (const finding of ctx.findings) {
    counts[finding.severity] += 1;
  }

  return {
    screenCount: screens.length,
    nodeCount: nodes.length,
    library: {
      textStyles: library.textStyles.length,
      paintStyles: library.paintStyles.length,
      colorVariables: library.colorVariables.length,
      spacingTokens: library.hasSpacingTokens ? library.spacingValues.size : 0,
    },
    counts,
    findings: ctx.findings,
  };
}
