import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

const SITE = (process.env.VITE_SITE_URL ?? "").replace(/\/$/, "");

/**
 * Technical SEO files that need the public site URL (set VITE_SITE_URL on the host):
 * fills the canonical, hreflang and social URLs, and writes robots.txt and sitemap.xml.
 * Without a URL those tags are removed rather than shipped with a wrong address.
 */
function seo(): Plugin {
  return {
    name: "team-wallet-seo",
    transformIndexHtml(html) {
      if (SITE) return html.replaceAll("__SITE_URL__", SITE);
      return html.split("\n").filter((line) => !line.includes("__SITE_URL__")).join("\n");
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "robots.txt",
        source: `User-agent: *\nAllow: /\n${SITE ? `\nSitemap: ${SITE}/sitemap.xml\n` : ""}`,
      });
      if (SITE) {
        const lastmod = new Date().toISOString().slice(0, 10);
        this.emitFile({
          type: "asset",
          fileName: "sitemap.xml",
          source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n  <url>\n    <loc>${SITE}/</loc>\n    <lastmod>${lastmod}</lastmod>\n    <xhtml:link rel="alternate" hreflang="en-IN" href="${SITE}/"/>\n  </url>\n</urlset>\n`,
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), seo()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  // In development the web app calls /api on its own origin and Vite forwards it to the API.
  server: { proxy: { "/api": "http://localhost:3000" } },
  build: { target: "es2022", sourcemap: false },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
