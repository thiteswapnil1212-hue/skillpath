import type { MetadataRoute } from "next";
import { CONCEPT_GRAPH } from "@/features/adaptive-learning/concept-graph";

const SITE_URL = "https://skillpath-rose.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes = ["", "/learn", "/arena", "/assessment", "/mock-test", "/practice", "/glossary", "/bookmarks", "/parent-report", "/student", "/teacher"].map((path) => ({
    url: `${SITE_URL}${path}`,
    changeFrequency: "weekly" as const,
    priority: path === "" ? 1 : 0.8,
  }));
  const conceptRoutes = CONCEPT_GRAPH.map((concept) => ({
    url: `${SITE_URL}/learn/${concept.id}`,
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));
  return [...staticRoutes, ...conceptRoutes];
}
