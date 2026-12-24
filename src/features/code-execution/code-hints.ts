/**
 * Code check: local static hints for common beginner mistakes.
 *
 * Lightweight line/token heuristics (no new dependencies; the TypeScript
 * compiler is a devDependency and is not bundled for the browser). Every
 * hint names the line and the fix in plain words, and a hint is shown
 * only when the pattern is actually detected. Code never leaves the
 * browser for this check.
 */

export interface CodeHint {
  id: string;
  /** 1-based line number. */
  line: number;
  message: string;
}

export type HintLanguage = "typescript" | "javascript" | "python";

function stripStringsAndComments(line: string, language: HintLanguage): string {
  let result = line.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g, '""');
  if (language === "python") {
    const hash = result.indexOf("#");
    if (hash !== -1) result = result.slice(0, hash);
  } else {
    const slashes = result.indexOf("//");
    if (slashes !== -1) result = result.slice(0, slashes);
  }
  return result;
}

function indentOf(line: string): number {
  const match = line.match(/^[\t ]*/);
  return match ? match[0].replace(/\t/g, "    ").length : 0;
}

function checkJavaScriptLike(lines: string[], functionName: string): CodeHint[] {
  const hints: CodeHint[] = [];
  const code = lines.map((line) => stripStringsAndComments(line, "javascript"));
  const joined = code.join("\n");

  code.forEach((line, index) => {
    const lineNumber = index + 1;
    // Assignment inside a condition: if (x = 5) — but not ==, ===, <=, >=, !=, =>.
    const condition = line.match(/\b(?:if|while)\s*\(([^)]*)\)/);
    if (condition && /[^=!<>+\-*/%&|^]=(?![=>])/.test(condition[1]) && !/\b(?:let|const|var)\b/.test(condition[1])) {
      hints.push({
        id: "assignment-in-condition",
        line: lineNumber,
        message: `Line ${lineNumber}: this condition uses a single "=" which assigns a value instead of comparing. Did you mean "===" to compare?`,
      });
    }
    // Off-by-one: i <= something.length reads one past the end.
    if (/<=/.test(line) && /\.length\b/.test(line) && /\bfor\b/.test(line)) {
      hints.push({
        id: "off-by-one-length",
        line: lineNumber,
        message: `Line ${lineNumber}: "<= ... .length" runs one step too far — the last valid index is length - 1. Use "<" with length instead.`,
      });
    }
    // while loop whose condition variable is never updated in the body.
    const whileMatch = line.match(/\bwhile\s*\(\s*([A-Za-z_$][\w$]*)\s*(?:[<>=!]=?|!==?)/);
    if (whileMatch) {
      const variable = whileMatch[1];
      const body = code.slice(index + 1, index + 12).join("\n");
      const updated = new RegExp(`\\b${variable}\\s*(?:\\+\\+|--|\\+=|-=|=)`).test(body);
      if (!updated && !/\bbreak\b/.test(body)) {
        hints.push({
          id: "while-without-update",
          line: lineNumber,
          message: `Line ${lineNumber}: this while loop checks "${variable}" but never changes it inside the loop, so it may run forever. Update "${variable}" in the loop body.`,
        });
      }
    }
  });

  // Return inside a loop before the loop can finish collecting.
  let loopDepth = 0;
  code.forEach((line, index) => {
    if (/\b(?:for|while)\b/.test(line) && line.includes("{")) loopDepth += 1;
    if (loopDepth > 0 && /\breturn\b/.test(line) && !/\bif\b/.test(line)) {
      hints.push({
        id: "return-inside-loop",
        line: index + 1,
        message: `Line ${index + 1}: this return is inside the loop, so the function exits on the first pass. If you are collecting a result, move the return after the loop.`,
      });
    }
    if (line.includes("}") && loopDepth > 0 && !/\b(?:for|while)\b/.test(line)) loopDepth -= 1;
  });

  code.forEach((line,index)=>{const m=line.match(/^\s*([A-Za-z_$][\w$]*)\s*=\s*\1\.(?:push|append)\s*\(/);if(m)hints.push({id:"assign-push-result",line:index+1,message:`Line ${index+1}: ${m[1]}.push(...) returns the new length, not the list — assigning it back replaces your list with a number. Just call ${m[1]}.push(...) on its own.`});});
  // Missing return in the mission function.
  if (functionName && joined.includes(functionName) && !/\breturn\b/.test(joined)) {
    const defLine = code.findIndex((line) => line.includes(functionName));
    hints.push({
      id: "missing-return",
      line: defLine + 1,
      message: `Line ${defLine + 1}: ${functionName} never returns a value, so the tests receive undefined. Add a return with your result.`,
    });
  }

  // Declared but unused variable.
  code.forEach((line, index) => {
    const declaration = line.match(/\b(?:let|const|var)\s+([A-Za-z_$][\w$]*)\s*=/);
    if (!declaration) return;
    const name = declaration[1];
    const uses = (joined.match(new RegExp(`\\b${name}\\b`, "g")) ?? []).length;
    if (uses <= 1) {
      hints.push({
        id: "unused-variable",
        line: index + 1,
        message: `Line ${index + 1}: "${name}" is created but never used again. Did you mean to use it in your result?`,
      });
    }
  });

  return hints;
}

function checkPython(lines: string[], functionName: string): CodeHint[] {
  const hints: CodeHint[] = [];
  const code = lines.map((line) => stripStringsAndComments(line, "python"));
  const joined = code.join("\n");

  code.forEach((line, index) => {
    const lineNumber = index + 1;
    const trimmed = line.trim();
    if (!trimmed) return;
    // = inside an if/while condition.
    const condition = trimmed.match(/^(?:if|elif|while)\s+(.+):\s*$/);
    if (condition && /[^=!<>+\-*/%&|^]=(?![=])/.test(condition[1])) {
      hints.push({
        id: "assignment-in-condition",
        line: lineNumber,
        message: `Line ${lineNumber}: this condition uses a single "=" which assigns a value. In Python, compare with "==" instead.`,
      });
    }
    // Missing colon after if/for/while/def/else/elif.
    if (/^(?:if|elif|else|for|while|def)\b/.test(trimmed) && !trimmed.endsWith(":") && !trimmed.endsWith("\\")) {
      hints.push({
        id: "missing-colon",
        line: lineNumber,
        message: `Line ${lineNumber}: this line starts a block and needs a ":" at the end.`,
      });
    }
    // Tab/space mix in indentation.
    const leading = line.match(/^[\t ]*/)?.[0] ?? "";
    if (leading.includes("\t") && leading.includes(" ")) {
      hints.push({
        id: "mixed-indentation",
        line: lineNumber,
        message: `Line ${lineNumber}: indentation mixes tabs and spaces, which Python rejects. Use spaces only.`,
      });
    }
    // while loop without update.
    const whileMatch = trimmed.match(/^while\s+([A-Za-z_]\w*)\s*(?:[<>=!]=?|!=)/);
    if (whileMatch) {
      const variable = whileMatch[1];
      const baseIndent = indentOf(line);
      const bodyLines: string[] = [];
      for (let next = index + 1; next < code.length; next += 1) {
        if (!code[next].trim()) continue;
        if (indentOf(code[next]) <= baseIndent) break;
        bodyLines.push(code[next]);
      }
      const body = bodyLines.join("\n");
      const updated = new RegExp(`\\b${variable}\\s*(?:\\+=|-=|=)`).test(body);
      if (!updated && !/\bbreak\b/.test(body)) {
        hints.push({
          id: "while-without-update",
          line: lineNumber,
          message: `Line ${lineNumber}: this while loop checks "${variable}" but never changes it inside the loop, so it may run forever. Update "${variable}" in the loop body.`,
        });
      }
    }
  });

  // Return inside a for/while loop at loop-body indentation, unconditional.
  code.forEach((line, index) => {
    if (!/^\s*(?:for|while)\b/.test(line)) return;
    const loopIndent = indentOf(line);
    for (let next = index + 1; next < code.length; next += 1) {
      if (!code[next].trim()) continue;
      const indent = indentOf(code[next]);
      if (indent <= loopIndent) break;
      if (/^\s*return\b/.test(code[next]) && indent === loopIndent + 4) {
        hints.push({
          id: "return-inside-loop",
          line: next + 1,
          message: `Line ${next + 1}: this return is inside the loop, so the function exits on the first pass. If you are collecting a result, move the return after the loop.`,
        });
      }
    }
  });

  code.forEach((line,index)=>{const m=line.match(/^\s*([A-Za-z_]\w*)\s*=\s*\1\.append\s*\(/);if(m)hints.push({id:"assign-append-result",line:index+1,message:`Line ${index+1}: ${m[1]}.append(...) changes the list and returns None — assigning it back makes ${m[1]} become None. Just call ${m[1]}.append(...) on its own line.`});});
  // print instead of return / missing return.
  if (functionName && joined.includes(`def ${functionName}`) && !/\breturn\b/.test(joined)) {
    const defLine = code.findIndex((line) => line.includes(`def ${functionName}`));
    const prints = /\bprint\s*\(/.test(joined);
    hints.push({
      id: "missing-return",
      line: defLine + 1,
      message: prints
        ? `Line ${defLine + 1}: ${functionName} prints but never returns, so the tests receive None. Return your result instead of only printing it.`
        : `Line ${defLine + 1}: ${functionName} never returns a value, so the tests receive None. Add a return with your result.`,
    });
  }

  return hints;
}

/** Detect common mistakes in the learner's current source. Pure and local. */
export function detectCodeHints(source: string, language: HintLanguage, functionName: string): CodeHint[] {
  const lines = source.split("\n");
  const hints = language === "python" ? checkPython(lines, functionName) : checkJavaScriptLike(lines, functionName);
  const seen = new Set<string>();
  return hints
    .filter((hint) => {
      const key = `${hint.id}:${hint.line}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.line - b.line)
    .slice(0, 6);
}
