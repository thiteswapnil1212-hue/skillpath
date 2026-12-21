import { ImageResponse } from "next/og";

export const alt = "SkillPath — Learn with direction. 15 coding missions across 6 concepts.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px",
          background: "linear-gradient(145deg, #10161a 0%, #171411 100%)",
          color: "#f5efe4",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", fontSize: 28, letterSpacing: 6, textTransform: "uppercase", color: "#e8b96a", fontWeight: 700 }}>
          SkillPath
        </div>
        <div style={{ display: "flex", marginTop: 28, fontSize: 76, fontWeight: 800, lineHeight: 1.05 }}>
          Learn with direction.
        </div>
        <div style={{ display: "flex", marginTop: 32, fontSize: 34, lineHeight: 1.4, color: "#c9c2b4" }}>
          15 coding missions · 6 concepts · Python, JavaScript, TypeScript
        </div>
        <div style={{ display: "flex", marginTop: 20, fontSize: 30, lineHeight: 1.4, color: "#c9c2b4" }}>
          Hidden tests, explain-your-solution viva, notes-grounded mentor. Try the demo.
        </div>
      </div>
    ),
    { ...size },
  );
}
