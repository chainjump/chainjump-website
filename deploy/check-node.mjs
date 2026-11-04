// Minimum supported releases containing the October 2026 security fixes,
// including rejection of compromised eMudhra certificate chains.
const minimumVersions = { 22: [23, 4], 24: [22, 1], 26: [12, 1] };
const [major, minor, patch] = process.versions.node.split(".").map(Number);
const minimum = minimumVersions[major];
if (
  !minimum ||
  !Number.isInteger(patch) ||
  minor < minimum[0] ||
  (minor === minimum[0] && patch < minimum[1])
) {
  console.error(
    `Node.js ${process.versions.node} is unsupported. Use patched Node.js 22.23.4+, 24.22.1+, or 26.12.1+ within those release lines.`,
  );
  process.exit(1);
}
