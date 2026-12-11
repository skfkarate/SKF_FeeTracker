import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import postcss from "postcss";

const build = resolve(process.argv[2] ?? ".next");
const workspaces = ["dashboard", "students", "finances", "events", "performance", "management", "academy"];
const selectors = [".app-frame", ".app-main", ".app-topbar", ".content-shell", ".surface-card", ".list-row", ".summary-strip"];
const desktopMedia = /(?:min-width:\s*768px|width\s*>=\s*768px|768px\s*<=\s*width)/;

function readStylesheets(route) {
  const html = readFileSync(resolve(build, "server/app", `${route}.html`), "utf8");
  const hrefs = [...html.matchAll(/<link\b[^>]*>/g)]
    .map(([tag]) => tag.includes('rel="stylesheet"') && tag.match(/\bhref="(\/_next\/static\/[^"?]+\.css)(?:\?[^" ]*)?"/)?.[1])
    .filter(Boolean);
  if (hrefs.length === 0) throw new Error(`/${route} does not link a compiled CSS file.`);

  return [...new Set(hrefs)].map((href) => {
    const file = resolve(build, href.slice("/_next/".length));
    return postcss.parse(readFileSync(file, "utf8"), { from: file });
  });
}

function matchingRules(stylesheets, selector) {
  const found = [];
  for (const css of stylesheets) css.walkRules((rule) => {
    if (rule.selectors.includes(selector)) found.push(rule);
  });
  return found;
}

function hasDeclaration(stylesheets, selector, prop, value, media) {
  return matchingRules(stylesheets, selector).some((rule) => {
    const parent = rule.parent;
    if (media && (parent?.type !== "atrule" || parent.name !== "media" || !media.test(parent.params))) return false;
    if (!media && parent?.type !== "root") return false;
    return rule.nodes.some((node) => node.type === "decl" && node.prop === prop && node.value === value);
  });
}

const login = readStylesheets("index");
if (!matchingRules(login, ".login-layout").length) throw new Error("The sign-in page is missing its SUMI layout.");

for (const route of workspaces) {
  const styles = readStylesheets(route);
  const missing = selectors.filter((selector) => !matchingRules(styles, selector).length);
  const shell = [
    [".app-sidebar", "display", "none"],
    [".app-sidebar", "position", "fixed"],
    [".mobile-nav", "display", "grid"],
    [".mobile-nav", "position", "fixed"],
    [".app-sidebar", "display", "flex", desktopMedia],
    [".mobile-nav", "display", "none", desktopMedia],
  ];
  for (const [selector, prop, value, media] of shell) {
    if (!hasDeclaration(styles, selector, prop, value, media)) missing.push(`${selector} { ${prop}: ${value} }${media ? " at desktop widths" : ""}`);
  }
  if (missing.length) throw new Error(`/${route} is missing required SUMI rules: ${missing.join(", ")}`);
}

console.log("Verified responsive SUMI rules in the CSS linked by sign-in and all six workspaces.");
