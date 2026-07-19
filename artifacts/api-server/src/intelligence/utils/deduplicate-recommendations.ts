/**
 * Shared recommendation deduplication utility.
 *
 * Normalises a title to a canonical key for comparison:
 *   • lower-case
 *   • strip leading articles ("a ", "an ", "the ")
 *   • remove all punctuation
 *   • collapse whitespace
 *
 * This lets "Add a Build Script" and "Define a build script" resolve to
 * the same key, preventing the same advice from appearing twice.
 */
export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/^(a |an |the )/i, "")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Remove duplicate entries from `recs`, keeping only the first occurrence of
 * each normalised title.
 *
 * @param recs         Array of objects that have at least a `title` field.
 * @param existingTitles  Optional set of already-seen normalised titles to
 *                     filter against (e.g. titles from a different engine).
 */
export function deduplicateRecommendations<T extends { title: string }>(
  recs: T[],
  existingTitles: Set<string> = new Set(),
): T[] {
  const seen = new Set<string>(existingTitles);
  const result: T[] = [];
  for (const rec of recs) {
    const key = normalizeTitle(rec.title);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(rec);
    }
  }
  return result;
}
