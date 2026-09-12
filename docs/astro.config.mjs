import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";
import inlineScriptCsp from "./integrations/inline-script-csp.mjs";

export default defineConfig({
  site: "https://docs.chainjump.org",
  outDir: "../build",
  publicDir: "../public",
  trailingSlash: "always",
  markdown: { syntaxHighlight: false },
  security: {
    // Astro hashes the framework's inline scripts/styles in each built page.
    // Pagefind runs its search index locally using WebAssembly.
    csp: {
      directives: [
        "default-src 'none'",
        "connect-src 'self'",
        "font-src 'self'",
        "img-src 'self' data: https:",
      ],
      scriptDirective: { resources: ["'self'", "'wasm-unsafe-eval'"] },
      styleDirective: {
        resources: [
          { resource: "'self'", kind: "element" },
          { resource: "'unsafe-inline'", kind: "attribute" },
        ],
      },
    },
  },
  integrations: [
    starlight({
      title: "Chainjump docs",
      description: "Documentation for Chainjump swaps, refunds, the protocol, and solvers.",
      favicon: "/favicon.svg",
      customCss: ["./src/styles/theme.css"],
      components: {
        Header: "./src/components/Header.astro",
        SiteTitle: "./src/components/SiteTitle.astro",
        ThemeProvider: "./src/components/ThemeProvider.astro",
        ThemeSelect: "./src/components/ThemeSelect.astro",
      },
      expressiveCode: {
        themes: ["github-light"],
        styleOverrides: {
          borderRadius: "12px",
          frames: { frameBoxShadowCssValue: "none" },
        },
      },
      credits: false,
    }),
    inlineScriptCsp(),
  ],
});
