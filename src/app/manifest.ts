import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SkillPath — Learn with direction",
    short_name: "SkillPath",
    description: "Adaptive coding practice: 30 missions across 6 concepts in Python, JavaScript, and TypeScript, with hidden tests and explain-your-solution viva questions.",
    start_url: "/",
    scope: "/",
    id: "/",
    lang: "en-IN",
    display: "standalone",
    background_color: "#10161a",
    theme_color: "#10161a",
    icons: [
      {
        src: "/favicon.png",
        sizes: "any",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
