import type { Artifact } from "@/contexts/artifact";
import type { Locale } from "@/lib/lang";
import { searchArtifacts } from "@/lib/search";

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return { r, g, b };
  }
  if (clean.length === 6) {
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    return { r, g, b };
  }
  return null;
}

// Redmean formula: tính khoảng cách màu theo cảm nhận thị giác của mắt người
export function getColorDistance(hex1: string, hex2: string): number {
  const rgb1 = hexToRgb(hex1);
  const rgb2 = hexToRgb(hex2);
  if (!rgb1 || !rgb2) return 9999;

  const rMean = (rgb1.r + rgb2.r) / 2;
  const deltaR = rgb1.r - rgb2.r;
  const deltaG = rgb1.g - rgb2.g;
  const deltaB = rgb1.b - rgb2.b;
  return Math.sqrt(
    (2 + rMean / 256) * deltaR * deltaR +
      4 * deltaG * deltaG +
      (2 + (255 - rMean) / 256) * deltaB * deltaB
  );
}

// Ngưỡng khoảng cách tối đa để coi là màu tương đồng (đã nới rộng để bao quát các sắc độ đậm/nhạt cùng tông màu)
const COLOR_SIMILARITY_THRESHOLD = 100;

export function getFilteredArtifacts(
  query: string,
  cats: number[],
  artifacts: Artifact[],
  locale: Locale,
  colors?: string[] | string,
  excludeCats: number[] = [],
  excludeColors: string[] = [],
  /** Match ANY of these (OR); used by the AI search filter sets (?kw=...) */
  keywords: string[] = [],
) {
  if (!artifacts || !Array.isArray(artifacts)) return [];

  let results: (Artifact & { searchScore?: number; colorDistance?: number })[] = [
    ...artifacts,
  ];

  // 1. Lọc theo danh mục / tag (Logic AND: Hiện vật phải chứa TẤT CẢ các danh mục "Bao gồm")
  const validCats = (cats || []).filter(Boolean);
  if (validCats.length > 0) {
    results = results.filter((artifact) => {
      if (
        !artifact ||
        !artifact.categories ||
        !Array.isArray(artifact.categories)
      )
        return false;
      return validCats.every((selectedId) =>
        artifact.categories.includes(selectedId),
      );
    });
  }

  // 2. Lọc loại trừ danh mục (Logic NOT: Hiện vật KHÔNG ĐƯỢC chứa BẤT KỲ danh mục "Loại trừ" nào)
  const validExcludeCats = (excludeCats || []).filter(Boolean);
  if (validExcludeCats.length > 0) {
    results = results.filter((artifact) => {
      if (
        !artifact ||
        !artifact.categories ||
        !Array.isArray(artifact.categories)
      )
        return true;
      return !validExcludeCats.some((excludedId) =>
        artifact.categories.includes(excludedId),
      );
    });
  }

  // 3. Lọc loại trừ màu sắc (Logic NOT: Hiện vật KHÔNG ĐƯỢC chứa BẤT KỲ màu nào tương đồng với màu "Loại trừ")
  const rawExcludeColors = (excludeColors || []).map((c) => c.trim()).filter(Boolean);
  if (rawExcludeColors.length > 0) {
    results = results.filter((artifact) => {
      const hexMatches = (artifact.colors || "").match(/#[0-9a-fA-F]{6}/gi) || [];
      if (hexMatches.length === 0) return true;
      const hasExcludedColor = rawExcludeColors.some((excColor) =>
        hexMatches.some((hex) => getColorDistance(excColor, hex) <= COLOR_SIMILARITY_THRESHOLD)
      );
      return !hasExcludedColor;
    });
  }

  // 4. Lọc bao gồm màu sắc (Logic AND: Hiện vật phải có sắc độ tương đồng với TẤT CẢ các màu "Bao gồm")
  const rawIncludeColors = Array.isArray(colors)
    ? colors
    : typeof colors === "string" && colors.trim()
    ? [colors]
    : [];
  const validIncludeColors = rawIncludeColors.map((c) => c.trim()).filter(Boolean);

  if (validIncludeColors.length > 0) {
    results = results
      .map((artifact) => {
        const hexMatches = (artifact.colors || "").match(/#[0-9a-fA-F]{6}/gi) || [];
        if (hexMatches.length === 0) return null;

        const matchesAll = validIncludeColors.every((incColor) =>
          hexMatches.some((hex) => getColorDistance(incColor, hex) <= COLOR_SIMILARITY_THRESHOLD)
        );

        if (!matchesAll) return null;

        const allDistances = validIncludeColors.map((incColor) => {
          const dists = hexMatches.map((hex) => getColorDistance(incColor, hex));
          return Math.min(...dists);
        });
        const avgDist = allDistances.reduce((a, b) => a + b, 0) / allDistances.length;

        return { ...artifact, colorDistance: avgDist };
      })
      .filter((a): a is Artifact & { colorDistance: number } => a !== null);
  }

  // 5. Lọc và xếp hạng theo từ khóa tìm kiếm (query)
  // (field-weighted, accent-insensitive, prefix + typo tolerant: lib/search.ts)
  const cleanedQuery = query.trim();

  if (cleanedQuery) {
    // The index is keyed by the full artifact list (cached across calls);
    // keep only the ones that survived the category / color filters.
    const survivors = new Map(results.map((a) => [a.id, a]));
    results = searchArtifacts(cleanedQuery, artifacts, locale).flatMap(
      ({ artifact, score }) => {
        const kept = survivors.get(artifact.id);
        return kept ? [{ ...kept, searchScore: score }] : [];
      },
    );
  }

  // 5b. Từ khóa mở rộng (Logic OR: chỉ cần khớp MỘT từ khóa). Mỗi từ khóa
  // được tìm riêng như một query; điểm của hiện vật = điểm cao nhất.
  const validKeywords = [...new Set(keywords.map((k) => k.trim()).filter(Boolean))];
  if (validKeywords.length > 0) {
    const best = new Map<string, number>();
    for (const kw of validKeywords) {
      for (const { artifact, score } of searchArtifacts(kw, artifacts, locale)) {
        if (score > (best.get(artifact.id) ?? 0)) best.set(artifact.id, score);
      }
    }
    results = results.flatMap((a) => {
      const kwScore = best.get(a.id);
      if (kwScore === undefined) return [];
      return [{ ...a, searchScore: (a.searchScore ?? 0) + kwScore }];
    });
  }
  const ranked = Boolean(cleanedQuery) || validKeywords.length > 0;

  // 6. Sắp xếp kết quả tối ưu
  if (ranked && validIncludeColors.length > 0) {
    results.sort((a, b) => {
      const scoreDiff = (b.searchScore ?? 0) - (a.searchScore ?? 0);
      if (Math.abs(scoreDiff) > 0.1) return scoreDiff;
      return (a.colorDistance ?? 9999) - (b.colorDistance ?? 9999);
    });
  } else if (validIncludeColors.length > 0) {
    results.sort((a, b) => (a.colorDistance ?? 9999) - (b.colorDistance ?? 9999));
  } else if (ranked) {
    results.sort((a, b) => (b.searchScore ?? 0) - (a.searchScore ?? 0));
  }

  return results;
}
