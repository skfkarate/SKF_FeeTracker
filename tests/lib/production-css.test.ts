// @vitest-environment node
import { cpSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, describe, expect, it } from "vitest";

const script = resolve("scripts/check-production-css.mjs");
const temporaryDirectories: string[] = [];
const routes = ["index", "dashboard", "students", "finances", "events", "performance", "management", "academy"];
const css = `
.login-layout { display: grid }
.app-frame, .app-main, .app-topbar, .content-shell, .surface-card, .list-row, .summary-strip { color: black }
.app-sidebar { display: none; position: fixed }
.mobile-nav { display: grid; position: fixed }
@media (min-width: 768px) { .app-sidebar { display: flex } .mobile-nav { display: none } }
`;

function fixture(layout: "next" | "adapter" | "vercel" | "prerender", stylesheet = css) {
  const root = mkdtempSync(resolve(tmpdir(), "team-skf-css-"));
  temporaryDirectories.push(root);
  const htmlRoot = resolve(root, layout === "next" ? ".next/server/app" : layout === "prerender" ? ".next/output/functions" : layout === "adapter" ? ".next/output/static" : ".vercel/output/static");
  const cssPath = resolve(root, layout === "next" ? ".next/static/chunks/app.css" : `${layout === "adapter" || layout === "prerender" ? ".next/output/static" : ".vercel/output/static"}/_next/static/chunks/app.css`);
  mkdirSync(htmlRoot, { recursive: true });
  mkdirSync(resolve(cssPath, ".."), { recursive: true });
  writeFileSync(cssPath, stylesheet);
  for (const route of routes) writeFileSync(resolve(htmlRoot, `${route}${layout === "prerender" ? ".prerender-fallback" : ""}.html`), '<link rel="stylesheet" href="/_next/static/chunks/app.css?deployment=test">');
  return { root, htmlRoot, cssPath };
}

function check(root: string) {
  return spawnSync(process.execPath, [script], { cwd: root, encoding: "utf8" });
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe("production CSS verification", () => {
  it.each(["next", "adapter", "vercel", "prerender"] as const)("verifies HTML-linked assets in %s output", (layout) => {
    expect(check(fixture(layout).root).status).toBe(0);
  });

  it("rejects a deployed stylesheet without the mobile layout", () => {
    const result = check(fixture("adapter", css.replace(".mobile-nav { display: grid; position: fixed }", "")).root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("missing required SUMI rules");
  });

  it("rejects a missing deployed workspace", () => {
    const { root, htmlRoot } = fixture("adapter");
    rmSync(resolve(htmlRoot, "finances.html"));
    expect(check(root).status).toBe(1);
  });

  it("rejects missing linked CSS", () => {
    const { root, cssPath } = fixture("adapter");
    rmSync(cssPath);
    expect(check(root).status).toBe(1);
  });

  it("prefers deployed artifacts over stale Next.js output", () => {
    const { root } = fixture("adapter", css.replace(".login-layout", ".old-login-layout"));
    const stale = resolve(root, ".next/server/app");
    mkdirSync(stale, { recursive: true });
    writeFileSync(resolve(stale, "index.html"), '<p>stale build</p>');
    expect(check(root).stderr).toContain("missing its SUMI layout");
  });

  it("checks a fresh standard build instead of an older Vercel CLI build", () => {
    const { root } = fixture("vercel", css.replace(".login-layout", ".old-login-layout"));
    const fresh = fixture("next");
    cpSync(resolve(fresh.root, ".next"), resolve(root, ".next"), { recursive: true });
    expect(check(root).status).toBe(0);
  });
});
