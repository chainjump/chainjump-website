// Retired articles now point to the sections that retain their useful content.
// Nginx serves HTTP 301s; Astro emits no-script fallbacks for static previews.
export default {
  "/reference/sources/": "/developers/build-and-test/#documentation-validation",
  "/reference/units-and-identifiers/": "/reference/contract/#units",
  "/security/replay-protection/": "/security/trust-model/#replay-protection",
  "/developers/deployment-and-upgrades/": "/reference/deployment/#integrating-safely",
};
