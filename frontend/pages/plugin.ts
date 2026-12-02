// The Vite plugin for the static pages (the knowledge base at /help/, the legal pages later):
// served on request in dev, so an edit shows on reload; written into dist/ at build, with
// sitemap.xml. A placeholder or broken link fails both (see render.ts).
import path from "node:path";
import { runnerImport, type Plugin } from "vite";
import { buildFromDisk, sitemap, type BuiltPage, type Values } from "./render.ts";
import { codeValues } from "./values.ts";

/** Paths the pages own; the PWA's service worker must not answer them with the app shell. */
export const STATIC_PAGES = /^\/help(\/|$)/;

export function staticPages({ root, siteUrl }: { root: string; siteUrl: string }): Plugin {
  // The app's modules, loaded through Vite (they import each other without file extensions,
  // which the config file itself can't). Loaded once; restart the dev server after changing them.
  let values: Promise<Values> | undefined;
  const loadValues = () =>
    (values ??= (async () => {
      const options = { configFile: false as const, root, logLevel: "silent" as const };
      const [summary, rest] = await Promise.all([
        runnerImport<typeof import("../src/lib/summary.ts")>(path.join(root, "src/lib/summary.ts"), options),
        runnerImport<typeof import("../src/lib/rest.ts")>(path.join(root, "src/lib/rest.ts"), options),
      ]);
      return { siteUrl, ...codeValues(summary.module, rest.module) };
    })());
  const build = async (): Promise<BuiltPage[]> => buildFromDisk(root, await loadValues());

  return {
    name: "static-pages",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = (req.url ?? "").split("?")[0]!;
        if (!STATIC_PAGES.test(url)) return next();
        // Like the S3 website endpoint in production: a page's address ends in a slash.
        if (!url.endsWith("/")) {
          res.writeHead(302, { Location: `${url}/` }).end();
          return;
        }
        try {
          const page = (await build()).find((p) => p.url === url);
          res.writeHead(page ? 200 : 404, { "Content-Type": "text/html; charset=utf-8" });
          res.end(page ? page.html : "Not found");
        } catch (e) {
          res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" }).end((e as Error).message);
        }
      });
    },
    async generateBundle() {
      const pages = await build();
      for (const page of pages) this.emitFile({ type: "asset", fileName: page.file, source: page.html });
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemap(pages, siteUrl) });
    },
  };
}
