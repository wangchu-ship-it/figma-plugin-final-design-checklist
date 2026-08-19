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
import { loadReview } from "./review";
import type { Finding, QaReport, ReviewStore } from "./types";
import { walkScreen } from "./walk";

function toReport(
  findings: Finding[],
  screenCount: number,
  nodeCount: number,
  library: QaReport["library"],
): QaReport {
  const open = findings.filter((finding) => finding.status !== "resolved");
  const counts = { error: 0, warning: 0, info: 0 };
  for (const finding of open) {
    counts[finding.severity] += 1;
  }

  return {
    screenCount,
    nodeCount,
    library,
    counts,
    resolvedCount: findings.length - open.length,
    findings,
  };
}

export function applyReviewToReport(report: QaReport, review: ReviewStore): QaReport {
  const findings = report.findings.map((finding) => {
    const note = review[finding.id];
    if (!note) {
      return finding;
    }
    return { ...finding, status: note.status, comment: note.comment };
  });

  return toReport(findings, report.screenCount, report.nodeCount, report.library);
}

export async function runQa(screens: FrameNode[]): Promise<QaReport> {
  const library = await loadLibrary();
  const review = loadReview();
  const nodes = screens.flatMap(walkScreen);
  const ctx = createContext(library, screens, nodes, review);

  checkHygiene(ctx);
  checkSpacing(ctx);
  checkTypography(ctx);
  checkColors(ctx);
  checkComponents(ctx);
  checkLayout(ctx);
  checkPatterns(ctx);
  checkCrossScreen(ctx);

  return toReport(ctx.findings, screens.length, nodes.length, {
    textStyles: library.textStyles.length,
    paintStyles: library.paintStyles.length,
    colorVariables: library.colorVariables.length,
    spacingTokens: library.spacingTokens.length,
  });
}
