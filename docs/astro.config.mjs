import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";
import inlineScriptCsp from "./integrations/inline-script-csp.mjs";
import redirects from "./redirects.mjs";

export default defineConfig({
  site: "https://docs.chainjump.org",
  outDir: "../build",
  publicDir: "../public",
  trailingSlash: "always",
  redirects,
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
      sidebar: [
        { slug: "index" },
        { slug: "bug-bounty" },
        {
          label: "User guides",
          items: [{ autogenerate: { directory: "guides" } }],
        },
        {
          label: "Protocol",
          items: [
            { label: "Design", items: [{ autogenerate: { directory: "protocol" } }] },
            { label: "Security", collapsed: true, items: [{ autogenerate: { directory: "security" } }] },
            { label: "Proof specification", collapsed: true, items: [{ autogenerate: { directory: "proofs" } }] },
          ],
        },
        {
          label: "Solver operators",
          collapsed: true,
          items: [
            { slug: "solvers/important" },
            { label: "Setup", items: [{ autogenerate: { directory: "solvers/setup" } }] },
            { label: "Operations", items: [{ autogenerate: { directory: "solvers/operations" } }] },
          ],
        },
        { label: "Developers", collapsed: true, items: [{ autogenerate: { directory: "developers" } }] },
        { label: "Reference", collapsed: true, items: [{ autogenerate: { directory: "reference" } }] },
      ],
      customCss: ["./src/styles/theme.css"],
      components: {
        Header: "./src/components/Header.astro",
        Hero: "./src/components/Hero.astro",
        PageTitle: "./src/components/PageTitle.astro",
        SiteTitle: "./src/components/SiteTitle.astro",
        ThemeProvider: "./src/components/ThemeProvider.astro",
        ThemeSelect: "./src/components/ThemeSelect.astro",
        TwoColumnContent: "./src/components/TwoColumnContent.astro",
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
