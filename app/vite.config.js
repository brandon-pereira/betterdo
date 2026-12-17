/*  global process */
import fs from "fs/promises";
import path from "path";

import { transform } from "esbuild";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import svgr from "vite-plugin-svgr";
import { plugin as markdown, Mode } from "vite-plugin-markdown";
import { VitePWA } from "vite-plugin-pwa";
import wyw from "@wyw-in-js/vite";

import rootPackage from "../package.json" with { type: "json" };

const isProduction = process.env.NODE_ENV === "production";
// Overridable so a production build can run against the local API (`yarn preview`).
const SERVER_URL = process.env.SERVER_URL ?? (isProduction ? "https://betterdo.app" : "http://localhost:4000");
const APP_URL = process.env.APP_URL ?? (isProduction ? "https://betterdo.app" : "http://localhost:4001");
const APP_BASE = process.env.APP_BASE ?? (isProduction ? "/app/" : "/");

const aliases = {
  "@components": path.resolve(import.meta.dirname, "src/components"),
  "@hooks": path.resolve(import.meta.dirname, "src/hooks"),
  "@utilities": path.resolve(import.meta.dirname, "src/utilities"),
  "@customTypes": path.resolve(import.meta.dirname, "src/customTypes")
};

const criticalCssPath = path.resolve(import.meta.dirname, "src/critical.css");
const criticalCssLink = /<link[^>]*id="critical-css"[^>]*>/;

// Inlines the skeleton's critical.css into index.html so it paints from the HTML alone,
// instead of Vite merging it into the main stylesheet that first paint would wait on.
function inlineCriticalCss() {
  return {
    name: "inline-critical-css",
    transformIndexHtml: {
      order: "pre",
      async handler(html) {
        if (!criticalCssLink.test(html)) {
          throw new Error("[app] index.html is missing the critical-css link");
        }
        const { code } = await transform(await fs.readFile(criticalCssPath, "utf8"), { loader: "css", minify: true });
        return html.replace(criticalCssLink, () => `<style id="critical-css">${code.trim()}</style>`);
      }
    },
    handleHotUpdate({ file, server }) {
      if (file === criticalCssPath) {
        server.ws.send({ type: "full-reload" });
      }
    }
  };
}

// Vite only checks its pre-bundled dependencies at startup, so after a `yarn install` the running dev server
// would keep serving stale copies (e.g. two Reacts). Yarn writes install-state.gz last, once an install is done.
function restartOnInstall() {
  const installState = path.resolve(import.meta.dirname, "../.yarn/install-state.gz");
  return {
    name: "restart-on-install",
    apply: "serve",
    configureServer(server) {
      server.watcher.add(installState);
      server.watcher.on("change", file => {
        if (file === installState) {
          server.config.logger.info("[app] Dependencies changed, restarting...", { timestamp: true });
          server.restart(true);
        }
      });
    }
  };
}

export default defineConfig({
  plugins: [
    restartOnInstall(),
    svgr({ include: "**/*.svg" }),
    react(),
    wyw(),
    markdown({ mode: [Mode.HTML] }),
    inlineCriticalCss(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "service-worker.ts",
      registerType: "autoUpdate",
      manifest: false,
      injectRegister: false,
      devOptions: {
        enabled: false,
        type: "module",
        navigateFallback: "index.html"
      }
    })
  ],
  resolve: {
    alias: aliases
  },
  define: {
    __VERSION__: `"${rootPackage.version}"`,
    __SERVER_URL__: `"${SERVER_URL}"`,
    __APP_URL__: `"${APP_URL}"`
  },
  base: APP_BASE,
  server: {
    port: 4001
  }
});
