import { readFileSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import basicSsl from "@vitejs/plugin-basic-ssl";
import { defineConfig, type Plugin, type Rollup } from "vite";
import { renderCard } from "./app/card.ts";
import { attr } from "./app/html.ts";
import { uiStrings } from "./app/strings.ts";
import type { Trail } from "./app/trail-types.ts";
import { loadTrail, resolveTrailDir, shownCaption, type SourceTrail } from "./build/trail.ts";

const srcDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(srcDir, "..");
const trailDir = resolveTrailDir(repoRoot);
const unlisted = process.env.THEMENWEG_UNLISTED === "1";
/** The site's address, where the build is told it (src/build/deploy.ts, the Pages workflow): a link's preview picture needs it whole. */
const siteUrl = process.env.THEMENWEG_SITE_URL ? process.env.THEMENWEG_SITE_URL.replace(/\/?$/, "/") : undefined;
// What the define gives the site, for card.ts when it renders the pages' markup here.
(globalThis as { __THEMENWEG_DEMO__?: boolean }).__THEMENWEG_DEMO__ = unlisted;
const VIRTUAL = "virtual:trail";
const RESOLVED = "\0" + VIRTUAL;

/**
 * The trail's mark as the page's icon, written into the page so the first
 * paint, a bookmark and a link's preview have it: in a build the file the
 * trail module's import made of it, or the file itself where that import
 * inlined it.
 */
function markUrl(mark: string, bundle: Rollup.OutputBundle | undefined): string {
  if (!bundle) return `/@fs/${mark.replace(/\\/g, "/")}`;
  const built = builtFile(mark, bundle);
  return built ? `./${built}` : inlined(mark);
}

/** A picture as the build inlines a small one. */
function inlined(file: string): string {
  const type = extname(file).toLowerCase() === ".svg" ? "image/svg+xml" : `image/${extname(file).slice(1).toLowerCase().replace("jpg", "jpeg")}`;
  return `data:${type};base64,${readFileSync(file).toString("base64")}`;
}

/** Where the build put a file of the trail folder that the trail module imports, unless it inlined it. */
function builtFile(file: string, bundle: Rollup.OutputBundle): string | undefined {
  return Object.values(bundle).find((o) => o.type === "asset" && o.originalFileNames.some((f) => resolve(srcDir, f) === file))?.fileName;
}

/** The trail as the site gets it (virtual:trail), each file of the trail folder as `url` gives it. */
function siteTrail(t: SourceTrail, url: (file: string) => string) {
  const { dir: _d, report: _r, signpostMinutes: _m, warnings: _w, unusedSources: _u, unsourced: _n, stylesheet: _s, cover, footer, mark, ...rest } = t;
  return {
    ...rest,
    mark: mark && url(mark),
    cover: cover && (({ file, ...im }) => ({ ...im, ...shownCaption(im), url: url(file) }))(cover),
    footer: { text: footer.text, logos: footer.logos.map(({ file, ...l }) => ({ ...l, url: url(file) })) },
    items: t.items.map(({ dir: _dir, images, audio, recordings, ...item }) => ({
      ...item,
      audio: Object.fromEntries(Object.entries(audio).map(([lang, { file }]) => [lang, { url: url(file) }])),
      recordings: recordings.map(({ file, ...r }) => (file ? { ...r, url: url(file) } : r)),
      images: images.map(({ file, ...im }) => ({ ...im, ...shownCaption(im), url: url(file) })),
    })),
  };
}

/** The trail's name and description for the page's head, in its source language; a demo says so (secrets/README.md, THEMENWEG_UNLISTED). */
function trailHead(t: SourceTrail) {
  const lang = t.languages[0];
  const s = uiStrings(lang);
  return {
    title: unlisted ? `${t.items[0].title[lang]} (${s.demo})` : t.items[0].title[lang],
    description: unlisted ? [s.demoNote, t.subtitle[lang]].filter(Boolean).join(" ") : t.subtitle[lang] ?? "",
  };
}

/** A station page's description: the first words of its text, in a search result's room. */
function summary(html: string): string {
  const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  const text = html
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) =>
      e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : entities[e.toLowerCase()] ?? m,
    )
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= 160) return text;
  const cut = text.slice(0, 156);
  return `${cut.slice(0, cut.lastIndexOf(" "))} …`;
}

// Read where Apache reads it, as a CMS's server commonly does (secrets/README.md, folder.<target>.env).
const HTACCESS = `# Themenweg: a page is checked with the server on every visit, so a new build
# reaches a browser that kept an older one; the files in assets/ carry their
# content in their names and keep the server's caching. Should the server
# answer this folder with error 500, it doesn't allow these lines: delete them.
<IfModule mod_headers.c>
  <FilesMatch "\\.html$">
    Header set Cache-Control "no-cache"
  </FilesMatch>
${unlisted ? `  Header set X-Robots-Tag "noindex, nofollow"\n` : ""}</IfModule>
`;

/**
 * Serves the trail folder as the module `virtual:trail`, names the page after
 * the trail, and in a build writes a page per station beside it (<id>/,
 * main.ts, addresses), each with its head and its card's markup in the source
 * language: what a search engine, a link's preview and a browser without the
 * script get. The script replaces the card as it starts.
 */
function trailPlugin(): Plugin {
  return {
    name: "themenweg-trail",
    resolveId: (id) => (id === VIRTUAL ? RESOLVED : undefined),
    load(id) {
      if (id !== RESOLVED) return;
      const t = loadTrail(trailDir);
      for (const w of t.warnings) this.warn(`${w} (fields the format doesn't know)`);
      const imports: string[] = [];
      // The trail's own look, after the engine's stylesheet (main.ts imports that first).
      if (t.stylesheet) imports.push(`import ${JSON.stringify(t.stylesheet.replace(/\\/g, "/"))};`);
      const asset = (file: string) => {
        const name = `__img${imports.length}`;
        imports.push(`import ${name} from ${JSON.stringify(file.replace(/\\/g, "/"))};`);
        return `@@${name}@@`;
      };
      const json = JSON.stringify(siteTrail(t, asset)).replace(/"@@(__img\d+)@@"/g, "$1");
      return `${imports.join("\n")}\nexport default ${json};\n`;
    },
    transformIndexHtml(html, ctx) {
      const t = loadTrail(trailDir);
      const lang = t.languages[0];
      const { title, description } = trailHead(t);
      const extra = unlisted ? [`<meta name="robots" content="noindex, nofollow" />`] : [];
      return html
        .replace(/<html lang="[^"]*"/, `<html lang="${attr(lang)}"`)
        .replace(/<title>[^<]*<\/title>/, `<title>${attr(title)}</title>`)
        .replace(/<meta name="description" content="[^"]*"/, `<meta name="description" content="${attr(description)}"`)
        .replace(/<meta name="theme-color" content="[^"]*"/, `<meta name="theme-color" content="${attr(t.theme.accentDark ?? "#ffffff")}"`)
        .replace("fill='%23333'", `fill='${encodeURIComponent(t.theme.accentDark ?? "#333")}'`)
        .replace(/(<link rel="icon" href=")[^"]*"/, (tag, start) => (t.mark ? `${start}${attr(markUrl(t.mark, ctx.bundle))}"` : tag))
        .replace("</head>", `${extra.map((m) => `  ${m}\n`).join("")}  </head>`);
    },
    // After Vite's own, which puts index.html in the bundle.
    generateBundle: { order: "post", handler(_, bundle) {
      // On Cloudflare Pages the robots meta tag as a header, for every file (secrets/README.md, THEMENWEG_UNLISTED).
      if (unlisted) this.emitFile({ type: "asset", fileName: "_headers", source: "/*\n  X-Robots-Tag: noindex, nofollow\n" });
      this.emitFile({ type: "asset", fileName: ".htaccess", source: HTACCESS });

      const index = bundle["index.html"];
      const CARD = `<article id="card" class="card"></article>`;
      const template = index?.type === "asset" ? String(index.source) : "";
      if (!template.includes(CARD)) return this.error("The built index.html, which the pages are made from, isn't there or has no empty card");
      const t = loadTrail(trailDir);
      const lang = t.languages[0];
      const s = uiStrings(lang);
      const trail = trailHead(t);
      // A link shared in a chat shows the page's name, its description and, where the build knows the site's address, its picture.
      const whole = (file: string | undefined) => {
        const built = file && builtFile(file, bundle);
        return siteUrl && built ? siteUrl + built : undefined;
      };
      const paths: string[] = [];
      for (const item of t.items) {
        const n = item.n;
        const path = n === 0 ? "" : `${item.id}/`;
        // From the page to the site's root.
        const up = n === 0 ? "./" : "../";
        const site = siteTrail(t, (file) => {
          const built = builtFile(file, bundle);
          return built ? up + built : inlined(file);
        }) as Trail;
        const card = renderCard(site, n, lang, s, (k) => up + (k === 0 ? "" : `${site.items[k].id}/`));
        const title = n === 0 ? trail.title : `${card.label} – ${trail.title}`;
        const description = (n > 0 && summary(item.body[lang] ?? "")) || trail.description;
        const image = (n > 0 && whole(item.images[0]?.file)) || whole(t.cover?.file);
        const head = [
          `<meta property="og:title" content="${attr(title)}" />`,
          description && `<meta property="og:description" content="${attr(description)}" />`,
          siteUrl && `<meta property="og:url" content="${attr(siteUrl + path)}" />`,
          siteUrl && !unlisted && `<link rel="canonical" href="${attr(siteUrl + path)}" />`,
          image && `<meta property="og:image" content="${attr(image)}" />`,
          image && `<meta name="twitter:card" content="summary_large_image" />`,
        ].filter(Boolean);
        let html = template;
        if (n > 0) html = html.replace(/(\s(?:src|href)=")\.\//g, "$1../");
        html = html
          .replace(/<title>[^<]*<\/title>/, () => `<title>${attr(title)}</title>`)
          .replace(/<meta name="description" content="[^"]*"/, () => `<meta name="description" content="${attr(description)}"`)
          .replace("</head>", () => `${head.map((m) => `  ${m}\n`).join("")}  </head>`)
          .replace(CARD, () => `<article id="card" class="card"><header class="card-head">${card.head}</header><div class="card-body">${card.body}</div><footer class="card-end">${card.end}</footer></article>`);
        if (n === 0) (index as Rollup.OutputAsset).source = html;
        else this.emitFile({ type: "asset", fileName: `${path}index.html`, source: html });
        paths.push(path);
      }
      // For whoever holds the domain's search console; robots.txt is the domain's, not the site's.
      if (siteUrl && !unlisted)
        this.emitFile({
          type: "asset",
          fileName: "sitemap.xml",
          source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `  <url><loc>${attr(siteUrl + p)}</loc></url>`).join("\n")}\n</urlset>\n`,
        });
    } },
    // A change in the trail folder reloads the page with the folder read again.
    configureServer(server) {
      server.watcher.add(trailDir);
      const onChange = (file: string) => {
        if (relative(trailDir, file).startsWith("..")) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: "full-reload" });
      };
      server.watcher.on("change", onChange);
      server.watcher.on("add", onChange);
      server.watcher.on("unlink", onChange);
    },
  };
}

// `npm run dev:https` (mode "https"): the same dev server over https with a
// self-signed certificate, on its own port, for phones on the home network.
// Location and the compass work only on secure pages, and a phone reaches
// this computer by its address, which plain http doesn't make secure. The
// certificate is made once and kept (src/node_modules/.vite-https/basic-ssl), so a
// phone warns about it once rather than at every start; a new one comes with
// a fresh node_modules or after 397 days. Its own cache, so it can run beside
// `npm run dev` without the two re-bundling each other's dependencies.
export default defineConfig(({ mode }) => ({
  root: srcDir,
  cacheDir: mode === "https" ? "node_modules/.vite-https" : undefined,
  // Relative asset paths: the build works at any address, e.g. a GitHub
  // Pages project site under /<repo>/.
  base: "./",
  // A demo says so on every screen (secrets/README.md, THEMENWEG_UNLISTED).
  define: { __THEMENWEG_DEMO__: JSON.stringify(unlisted) },
  plugins: [trailPlugin(), ...(mode === "https" ? [basicSsl({ name: "themenweg-dev", ttlDays: 397 })] : [])],
  server: {
    // Reachable from phones on the home network, not just this computer.
    host: true,
    port: mode === "https" ? 5443 : 5173,
    strictPort: mode === "https",
    // The engine and the trail folder, which THEMENWEG_TRAIL may name outside the repository.
    fs: { allow: [repoRoot, trailDir] },
  },
  preview: { host: true, port: 4173 },
  // Syntax lowered to the oldest browsers the map runs in (WebGL2: iOS 15,
  // docs/backlog.md, Stack); the default, baseline-widely-available, keeps
  // syntax (class static blocks) that Safari parses only from 16.4.
  worker: { format: "es" },
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 1500, target: ["safari15", "chrome100", "firefox100"] },
}));
