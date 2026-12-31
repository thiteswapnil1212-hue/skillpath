import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("teacher generation loading state", () => {
  it("requires teacher approval before publishing generated questions", () => {
    const source = readFileSync("src/components/teacher/assignment-studio.tsx", "utf8");
    expect(source).toMatch(/finally\s*\{\s*setGeneratingPdf\(false\);\s*\}/);
    expect(source).toContain("Approve question");
    expect(source).toContain("Approve all after review");
    expect(source).toContain("Publish approved questions");
    expect(source).toContain("questionList.some((question) => question.reviewStatus !== \"reviewed\"");
    expect(source).not.toContain('generationStatus: "grounded", reviewStatus: "reviewed"');
    expect(source).toContain("Editing a question removes its approval.");
    expect(source).not.toContain('saveAssignment("published", generatedQuestions');
  });

  it("puts upload and question generation before assignment details", () => {
    const source = readFileSync("src/components/teacher/assignment-studio.tsx", "utf8");
    expect(source.indexOf("Drop your notes or course file here")).toBeLessThan(source.indexOf("Generate questions\"}</button>"));
    expect(source.indexOf("Generate questions\"}</button>")).toBeLessThan(source.indexOf("Generated question drafts"));
    expect(source.indexOf("Generated question drafts")).toBeLessThan(source.indexOf("<h3 className=\"text-sm font-bold text-ink\">Add assignment details"));
  });
  it("offers an explicit teacher demo entry with honest copy", () => {
    const login = readFileSync("src/components/auth/login-form.tsx", "utf8");
    expect(login).toContain("Try {role} demo");
    expect(login).toContain("/api/teacher/demo-login");
    expect(login).not.toContain("any email and password to explore the demo");
    const teacher = readFileSync("src/app/teacher/page.tsx", "utf8");
    expect(teacher).toContain("Demo mode.");
    expect(teacher).toContain("Sample class and sample data");
    expect(teacher).toContain('<details id="teacher-how-to">');
    expect(teacher).not.toContain('<details id="teacher-how-to" open');
  });
});
