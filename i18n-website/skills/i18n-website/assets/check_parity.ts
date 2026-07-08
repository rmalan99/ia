#!/usr/bin/env bun
/**
 * scripts/check_parity.ts
 *
 * Audits key parity across lang/<locale>.ts files against a source-of-truth.
 *
 * Usage:
 *   bun run assets/check_parity.ts lang/ es
 *   bun run assets/check_parity.ts lang/ es --strict
 *
 * Exit 0 if parity holds, 1 with per-locale diff if not.
 *
 * Strategy: extracts the object literal from each `export const <locale> = { ... } as const;`
 * via regex, strips TS syntax (unquoted keys, trailing commas, type assertions), parses as JSON,
 * then walks the tree to collect keys. For robust parsing prefer tsx/ts-node over bun if files
 * use advanced TS features.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, basename, extname } from "node:path";

type Tree = { [key: string]: Tree | string | unknown[] };

function fail(msg: string): never {
  console.error(`error: ${msg}`);
  process.exit(2);
}

function listLocaleFiles(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((f) => extname(f) === ".ts")
      .map((f) => join(dir, f));
  } catch {
    fail(`cannot read directory: ${dir}`);
  }
}

function extractObjectLiteral(source: string, exportName: string): string {
  const headerRe = new RegExp(`export\\s+const\\s+${exportName}\\s*[=:]\\s*`);
  const headerMatch = source.match(headerRe);
  if (!headerMatch) {
    fail(`could not find export const ${exportName} = ...`);
  }
  const start = headerMatch.index! + headerMatch[0].length;
  let depth = 0;
  let end = -1;
  for (let i = start; i < source.length; i++) {
    const c = source[i];
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end === -1) fail(`unbalanced braces in ${exportName}`);
  return source.slice(start, end + 1);
}

function toJsonLike(tsLiteral: string): string {
  let s = tsLiteral;
  s = s.replace(/\/\*[\s\S]*?\*\//g, "");
  s = s.replace(/^\s*\/\/.*$/gm, "");
  s = s.replace(/(\{|\,)\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/g, '$1"$2":');
  s = s.replace(/,(\s*[\}\]])/g, "$1");
  return s;
}

function parseTree(filePath: string): Tree {
  const source = readFileSync(filePath, "utf8");
  const name = basename(filePath, ".ts");
  const literal = extractObjectLiteral(source, name);
  const jsonLike = toJsonLike(literal);
  try {
    return JSON.parse(jsonLike) as Tree;
  } catch (e) {
    fail(`failed to parse ${filePath}: ${(e as Error).message}\n--- snippet ---\n${jsonLike.slice(0, 400)}`);
  }
}

function collectKeys(node: Tree | unknown[] | string, prefix = ""): Set<string> {
  const keys = new Set<string>();
  if (Array.isArray(node)) return keys;
  if (typeof node !== "object" || node === null) return keys;
  const obj = node as Tree;
  for (const k of Object.keys(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    keys.add(path);
    const child = obj[k];
    if (child && typeof child === "object" && !Array.isArray(child)) {
      const sub = collectKeys(child as Tree, path);
      sub.forEach((sk) => keys.add(sk));
    }
  }
  return keys;
}

function diffKeys(source: Set<string>, other: Set<string>): { missing: string[]; extra: string[] } {
  const missing: string[] = [];
  const extra: string[] = [];
  source.forEach((k) => {
    if (!other.has(k)) missing.push(k);
  });
  other.forEach((k) => {
    if (!source.has(k)) extra.push(k);
  });
  missing.sort();
  extra.sort();
  return { missing, extra };
}

function main() {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.error("usage: check_parity.ts <lang-dir> <source-locale> [--strict]");
    process.exit(2);
  }
  const dir = args[0];
  const sourceLocale = args[1];
  const strict = args.includes("--strict");

  if (!statSync(dir, { throwIfNoEntry: false })) fail(`directory not found: ${dir}`);

  const files = listLocaleFiles(dir);
  if (files.length === 0) fail(`no .ts files found in ${dir}`);

  const sourceFile = files.find((f) => basename(f, ".ts") === sourceLocale);
  if (!sourceFile) fail(`source locale '${sourceLocale}' not found in ${dir}`);

  const sourceTree = parseTree(sourceFile);
  const sourceKeys = collectKeys(sourceTree);

  let failures = 0;

  for (const file of files) {
    const locale = basename(file, ".ts");
    if (locale === sourceLocale) continue;
    const tree = parseTree(file);
    const keys = collectKeys(tree);
    const { missing, extra } = diffKeys(sourceKeys, keys);

    if (missing.length === 0 && extra.length === 0) {
      console.log(`✓ ${locale}: parity OK (${keys.size} keys)`);
    } else {
      failures++;
      console.log(`✗ ${locale}: parity FAILED`);
      if (missing.length) {
        console.log(`    missing (${missing.length}):`);
        missing.slice(0, 50).forEach((k) => console.log(`      - ${k}`));
        if (missing.length > 50) console.log(`      ... and ${missing.length - 50} more`);
      }
      if (extra.length) {
        console.log(`    extra (${extra.length}):`);
        extra.slice(0, 50).forEach((k) => console.log(`      + ${k}`));
        if (extra.length > 50) console.log(`      ... and ${extra.length - 50} more`);
      }
    }
  }

  if (strict && failures > 0) {
    console.log(`\n${failures} locale(s) failed parity check.`);
    process.exit(1);
  }
  process.exit(failures > 0 ? 1 : 0);
}

main();