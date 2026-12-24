import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const PRODUCT_DIRS = ["app", "components", "contexts", "hooks", "lib"];
const SOURCE_EXT = /\.(ts|tsx)$/;

function walk(dir: string): string[] {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(rel));
    else if (SOURCE_EXT.test(entry.name)) out.push(rel);
  }
  return out;
}

const productFiles = PRODUCT_DIRS.flatMap(walk);
const T_CALL = /(?<![A-Za-z0-9_])t\(/g;

interface ParsedCall {
  args: string[];
  end: number;
}

/** Scan a t( … ) call, respecting nested parens, strings and template literals. */
function parseCall(source: string, start: number): ParsedCall | null {
  let depth = 1;
  let quote: string | null = null;
  let current = "";
  const args: string[] = [];
  // Tracks which brace opened each depth bump so a template interpolation
  // expression resumes its backtick string on the matching `}`.
  const braces: Array<"template" | "plain"> = [];
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      current += ch;
      if (ch === "\\") {
        i++;
        current += source[i] ?? "";
      } else if (quote === "`" && ch === "$" && source[i + 1] === "{") {
        i++;
        current += "{";
        depth++;
        braces.push("template");
        quote = null;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === "(" || ch === "[") {
      depth++;
    } else if (ch === "{") {
      depth++;
      braces.push("plain");
    } else if (ch === ")" || ch === "]") {
      depth--;
      if (depth === 0) {
        args.push(current);
        while (args.length > 0 && args[args.length - 1].trim() === "") args.pop();
        return { args: args.map((arg) => arg.trim()), end: i };
      }
    } else if (ch === "}") {
      depth--;
      const kind = braces.pop();
      if (kind === "template") {
        quote = "`";
      }
    }
    if (ch === "," && depth === 1) {
      args.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  return null;
}

function lineOf(source: string, index: number) {
  return source.slice(0, index).split("\n").length;
}

describe("trilingual product UI", () => {
  it('has no single-argument literal t("...") calls', () => {
    const offenders: string[] = [];
    for (const file of productFiles) {
      const source = fs.readFileSync(path.join(ROOT, file), "utf8");
      for (const match of source.matchAll(T_CALL)) {
        const pre = source.slice(Math.max(0, (match.index ?? 0) - 12), match.index);
        if (/(function|const|let|var)\s+$/.test(pre)) continue;
        const call = parseCall(source, (match.index ?? 0) + match[0].length);
        if (!call) continue;
        if (call.args.length === 1 && call.args[0].startsWith("...")) continue;
        if (
          call.args.length === 1 &&
          (call.args[0].startsWith('"') ||
            call.args[0].startsWith("'") ||
            call.args[0].startsWith("`"))
        ) {
          offenders.push(`${file}:${lineOf(source, match.index ?? 0)} ${match[0]}${call.args[0]})`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("passes explicit non-empty English, Amharic and Afaan Oromoo strings", () => {
    const offenders: string[] = [];
    for (const file of productFiles) {
      const source = fs.readFileSync(path.join(ROOT, file), "utf8");
      for (const match of source.matchAll(T_CALL)) {
        const pre = source.slice(Math.max(0, (match.index ?? 0) - 12), match.index);
        if (/(function|const|let|var)\s+$/.test(pre)) continue;
        const call = parseCall(source, (match.index ?? 0) + match[0].length);
        if (!call) continue;
        // Spread triples (`t(...labelOf(...))`) supply all three languages.
        if (call.args.length === 1 && call.args[0].startsWith("...")) continue;
        if (call.args.length !== 3) {
          offenders.push(
            `${file}:${lineOf(source, match.index ?? 0)} expected 3 args, got ${call.args.length}: t(${call.args[0].slice(0, 40)}…)`,
          );
          continue;
        }
        for (const arg of call.args) {
          const trimmed = arg.trim();
          if (
            !trimmed ||
            trimmed === "undefined" ||
            trimmed === "null" ||
            /^["']\s*["']$/.test(trimmed) ||
            /^``$/.test(trimmed)
          ) {
            offenders.push(
              `${file}:${lineOf(source, match.index ?? 0)} empty translation arg: t(${call.args[0].slice(0, 40)}…)`,
            );
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("removes per-element font-amharic special-casing", () => {
    const offenders = productFiles.filter((file) =>
      fs.readFileSync(path.join(ROOT, file), "utf8").includes("font-amharic"),
    );
    expect(offenders).toEqual([]);
  });

  it("syncs <html lang> from the active language", () => {
    const source = fs.readFileSync(
      path.join(ROOT, "contexts/LanguageContext.tsx"),
      "utf8",
    );
    expect(source).toContain("document.documentElement.lang = language");
  });

  it("has locale dictionaries with matching key parity", () => {
    const load = (locale: string) =>
      JSON.parse(
        fs.readFileSync(
          path.join(ROOT, `public/locales/${locale}.json`),
          "utf8",
        ),
      ) as Record<string, string>;
    const en = load("en");
    const am = load("am");
    const om = load("om");
    expect(Object.keys(am).sort()).toEqual(Object.keys(en).sort());
    expect(Object.keys(om).sort()).toEqual(Object.keys(en).sort());
    for (const key of Object.keys(en)) {
      expect(en[key]).toBe(key);
      expect(am[key].trim().length).toBeGreaterThan(0);
      expect(om[key].trim().length).toBeGreaterThan(0);
    }
  });
});
