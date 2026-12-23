import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { readReviewCatalog } from "./review_catalog.mjs";
import { readHistoryCatalog } from "./history_catalog.mjs";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const distRoot = resolve(root, process.argv[2] ?? "dist");
const index = await readFile(join(distRoot, "index.html"), "utf8");
const origin = "https://gomoku2d.byebyebryan.com";
/** @type {{path: string, title: string, description: string}[]} */
const pages = JSON.parse(await readFile(join(root, "src/app/public_pages.json"), "utf8"));
const published = new Map(pages.map(page => [page.path, page]));
const staticRoutes = [
  "dev", "dev/reviews", "dev/process", "guide", "lab", "match/local", "privacy",
  "profile", "player", "replay/shared", "rules", "settings", "terms", "visuals",
];

const reviews = await readReviewCatalog();
staticRoutes.push(...reviews.map((record) => `dev/reviews/${record.id}`));
const history = await readHistoryCatalog();
staticRoutes.push(
  "dev/reviews/history",
  ...history.screens.map((screen) => `dev/reviews/history/${screen.id}`),
);
const paths = ["/", ...staticRoutes.map(route => "/" + route + "/")];
if (published.size !== pages.length || pages.some(page => !paths.includes(page.path))) {
  throw new Error("Public metadata must use unique, exported routes");
}

/** @param {string} value */
function escapeHTML(value) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

// Every route keeps the same application and board image. Only the curated,
// stable pages get an indexable URL. Never canonicalize a replay to the homepage.
const shell = index.replace(/<title>[^<]*<\/title>/g, "")
  .replace(/<meta (?:name|property)="(?:robots|description|og:title|og:description|og:url|twitter:title|twitter:description)"[^>]*>/g, "")
  .replace(/<link rel="canonical"[^>]*>/g, "");

/** @param {string} path */
async function publish(path) {
  const page = published.get(path);
  const title = escapeHTML(page?.title ?? "Gomoku2D");
  const description = escapeHTML(page?.description ?? "Play Gomoku and Renju in your browser.");
  const head = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="robots" content="${page ? "index,follow" : "noindex,nofollow"}" />`,
  ];
  if (page) {
    head.push(`<link rel="canonical" href="${origin}${page.path}" />`,
      `<meta property="og:url" content="${origin}${page.path}" />`);
  }
  const file = path === "/404.html" ? "404.html" : path.slice(1) + "index.html";
  const target = join(distRoot, file);
  await mkdir(dirname(target), { recursive: true });
  const html = shell.replace("</head>", () => head.join("\n  ") + "\n</head>");
  if (html.match(/<title>/g)?.length !== 1 ||
      html.match(/<meta name="description"/g)?.length !== 1 ||
      html.match(/<meta name="robots"/g)?.length !== 1 ||
      (html.match(/rel="canonical"/g)?.length ?? 0) !== (page ? 1 : 0) ||
      (html.match(/property="og:url"/g)?.length ?? 0) !== (page ? 1 : 0)) {
    throw new Error("Ambiguous route metadata in " + file);
  }
  await writeFile(target, html);
}
await Promise.all([...paths, "/404.html"].map(publish));
await writeFile(join(distRoot, "sitemap.xml"), [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...pages.map(page => `  <url><loc>${origin}${page.path}</loc></url>`),
  '</urlset>', "",
].join("\n"));
await writeFile(join(distRoot, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`);
console.log(`Published ${paths.length} SPA entries, ${pages.length} public canonical pages, and the 404 fallback.`);
