import type { MetadataRoute } from "next";
import { locales } from "@/lib/lang";
import {
  fetchArtifactsServer,
  getCollectionSummariesServer,
} from "@/lib/serverArtifacts";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://btvh.vercel.app";
  const staticRoutes = [
    "",
    "/collection",
    "/search",
    "/map",
    "/timeline",
    "/references",
    "/badge",
    "/download",
    "/supporting",
  ];

  const entries: MetadataRoute.Sitemap = [];

  // Static routes across all 6 locales with full x-default and hreflang alternates
  for (const route of staticRoutes) {
    const alternatesLanguages: Record<string, string> = {
      "x-default": `${baseUrl}/vi${route}`,
    };
    for (const l of locales) {
      alternatesLanguages[l] = `${baseUrl}/${l}${route}`;
    }

    for (const locale of locales) {
      entries.push({
        url: `${baseUrl}/${locale}${route}`,
        changeFrequency: route === "" ? "daily" : "weekly",
        priority: route === "" ? 1.0 : route === "/collection" ? 0.9 : 0.8,
        alternates: {
          languages: alternatesLanguages,
        },
      });
    }
  }

  // Collections and artifacts: their content exists only in Vietnamese, and
  // every locale version declares /vi as canonical, so only /vi is listed.
  try {
    const collections = await getCollectionSummariesServer();
    for (const col of collections) {
      entries.push({
        url: `${baseUrl}/vi/collection/${col.id}`,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }
  } catch (err) {
    console.error("Failed to generate collections sitemap:", err);
  }

  try {
    const artifacts = await fetchArtifactsServer();
    for (const artifact of artifacts) {
      const d = artifact.created_at ? new Date(artifact.created_at) : null;
      entries.push({
        url: `${baseUrl}/vi/artifact/${artifact.id}`,
        ...(d && !isNaN(d.getTime()) ? { lastModified: d } : {}),
        changeFrequency: "monthly",
        priority: 0.7,
      });
    }
  } catch (err) {
    console.error("Failed to generate artifacts sitemap:", err);
  }

  return entries;
}
