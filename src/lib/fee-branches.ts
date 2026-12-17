/** Existing branch fee rosters are the authority for payment recording and credits. */
export function feeRosterBranch(branch: string): "Herohalli" | "MPSC" | null {
  const key = branch.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (["herohalli", "hero"].includes(key)) return "Herohalli";
  if (["mpsc", "mp", "mpsports", "mpsportsclub", "mpsalesclub"].includes(key)) return "MPSC";
  return null;
}

export function isGlobalBranchScope(scope: string) {
  return ["all", "both", "global"].includes(scope.trim().toLowerCase());
}

