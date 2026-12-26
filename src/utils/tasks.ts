export function findSimilar(title: string, existingTitles: string[]): string | null {
  const clean = title.trim().toLowerCase();
  if (clean.length < 3) return null;
  return (
    existingTitles.find((t) => {
      const other = t.toLowerCase();
      return other === clean || other.includes(clean) || clean.includes(other);
    }) ?? null
  );
}
