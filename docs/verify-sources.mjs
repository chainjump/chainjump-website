import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { decodeAbiParameters, encodeAbiParameters, keccak256, parseAbiParameters, toBytes } from "viem";
import redirects from "./redirects.mjs";

const root = new URL("../", import.meta.url);
const content = new URL("src/content/docs/", import.meta.url);
const snapshot = JSON.parse(await readFile(new URL("source-snapshot.json", import.meta.url), "utf8"));
const sources = new Map();
const documents = new Map();
const humanProvenance = new Map([
  ["solvers/important", "User-provided operator requirements, 2026-09-12; item 3 removed at the user's request, 2026-11-18"],
  ["bug-bounty", "User-provided security reporting requirements, reward scopes, XMR payment terms, and PGP public key, 2026-09-13"],
]);

// Read immutable Git objects: a later docs-only README edit must not silently
// change the evidence for a citation pinned to an earlier implementation.
for (const [repo, { revision, files }] of Object.entries(snapshot.repositories)) {
  assert(/^[a-f0-9]{40}$/.test(revision), `${repo}: require a full revision`);
  const cwd = fileURLToPath(new URL(`../${repo}/`, root));
  for (const [file, digest] of Object.entries(files)) {
    const bytes = execFileSync("git", ["show", `${revision}:${file}`], { cwd, maxBuffer: 8 * 1024 * 1024 });
    assert.equal(createHash("sha256").update(bytes).digest("hex"), digest, `${repo}:${file}: source digest mismatch`);
    sources.set(`${repo}:${file}`, bytes.toString("utf8"));
  }
}

const files = (await readdir(content, { recursive: true })).filter((file) => /\.mdx?$/.test(file));
assert.deepEqual(files.filter((file) => file !== "index.md").map((file) => file.replace(/\.mdx?$/, "")).sort(),
  Object.keys(snapshot.pages).sort(), "Every substantive page must have recorded provenance");

for (const [slug, { title, sources: refs, authorship = "ai", provenance }] of Object.entries(snapshot.pages)) {
  const markdown = await readFile(new URL(`${slug}.md`, content), "utf8");
  documents.set(slug, markdown);
  assert(markdown.includes(`title: ${JSON.stringify(title)}`), `${slug}: title differs from review manifest`);
  if (humanProvenance.has(slug)) {
    assert.equal(authorship, "human", `${slug}: the user-provided page must retain human authorship`);
    assert.equal(provenance, humanProvenance.get(slug));
    assert.equal(refs.length, 0, `${slug}: records user provenance rather than pinned source citations`);
  } else {
    assert.equal(authorship, "ai", `${slug}: unexpected authorship override`);
    assert(markdown.includes("## Sources"), `${slug}: missing sources section`);
  }
  for (const reference of refs) {
    assert(sources.has(reference), `${slug}: unrecorded source ${reference}`);
    const [repo, file] = reference.split(":");
    const revision = snapshot.repositories[repo].revision;
    assert(markdown.includes(`https://github.com/chainjump/${repo}/blob/${revision}/${file}`), `${slug}: missing pinned citation ${reference}`);
  }
  const links = [...markdown.matchAll(/https:\/\/github\.com\/chainjump\/([^/]+)\/(blob|tree)\/([^/)\s]+)([^)\s]*)/g)];
  for (const [, repo, kind, revision, path] of links) {
    assert.equal(snapshot.repositories[repo]?.revision, revision, `${slug}: unreviewed GitHub revision`);
    if (kind === "blob") assert(sources.has(`${repo}:${path.slice(1).split("#")[0]}`), `${slug}: uncatalogued source link`);
  }
  assert(!markdown.includes("github.com/chainjumper"), `${slug}: obsolete repository owner`);
  assert(!markdown.includes("/samples/"), `${slug}: leftover sample navigation`);
  for (const path of Object.keys(redirects)) {
    assert(!markdown.includes(`](${path}`), `${slug}: link to retired article ${path}`);
  }
}

const allDocs = [...documents.values()].join("\n");
const sourceText = [...sources.values()].join("\n");
for (const [identifier] of allDocs.matchAll(/\b(?:0x)?[a-f0-9]{64}\b/g)) {
  // The only additional identifiers are public hashes from the dated RPC check.
  assert((sourceText + JSON.stringify(snapshot.deploymentObservation)).toLowerCase().includes(identifier),
    `Unverified 32-byte identifier: ${identifier}`);
}

const contract = sources.get("chainjump:contracts/src/EthXmrIntentSwap.sol");
const errorsAndEvents = documents.get("reference/events-and-errors");
for (const [, name, fields] of contract.matchAll(/\berror\s+(\w+)\(([^)]*)\);/g)) {
  assert(errorsAndEvents.includes(`\`${name}(${fields})\``), `Undocumented custom error ${name}`);
}
const compact = (text) => text.replace(/\s+/g, " ");
for (const [event] of contract.matchAll(/event\s+\w+\([\s\S]*?\);/g)) {
  assert(compact(errorsAndEvents).includes(compact(event)), `Event ABI differs: ${event}`);
}

const configExample = sources.get("chainjump-solver:config/example.toml");
const configDocs = documents.get("solvers/setup/configuration");
const installation = documents.get("solvers/setup/installation");
const solverBuild = JSON.parse(await readFile(new URL(snapshot.solverBuildEvidence, import.meta.url), "utf8"));
assert.equal(solverBuild.result, "verified");
assert.match(solverBuild.revisions.chainjump_solver, /^[a-f0-9]{40}$/);
const deploymentGuide = sources.get("chainjump-solver:docs/FRESH_DEPLOYMENT.md");
for (const guide of [installation, deploymentGuide]) {
  assert(guide.includes(solverBuild.revisions.chainjump_solver.slice(0, 7)), "Identify the historical solver build");
  assert(guide.includes("git clone --branch main git@github.com:chainjump/chainjump-solver.git"));
  assert(!guide.includes("git -C chainjump-solver checkout --detach"), "Keep the solver on main");
  assert(guide.includes("git switch main &&\ngit pull --ff-only origin main"), "Update existing checkouts on main");
  for (const repo of ["chainjump", "randomx-sp1"]) {
    const revision = solverBuild.revisions[repo.replaceAll("-", "_")];
    assert.match(revision, /^[a-f0-9]{40}$/);
    assert(guide.includes(`git -C ${repo} checkout --detach ${revision}`),
      `Installation must check out the verified ${repo} build revision`);
  }
}
let section;
let fields = 0;
for (const line of configExample.split("\n")) {
  const heading = line.match(/^\[(\w+)\]$/);
  if (heading) section = heading[1];
  const field = line.match(/^(\w+)\s*=/);
  if (!field) continue;
  const sectionText = configDocs.split(`## ${section[0].toUpperCase()}${section.slice(1)}\n`)[1]?.split("\n## ")[0];
  assert(sectionText?.includes(`| \`${field[1]}\` |`), `Undocumented config field ${section}.${field[1]}`);
  fields++;
}

const fixture = JSON.parse(sources.get("chainjump-website:src/lib/fixtures/mainnet-deployment.json"));
const release = JSON.parse(sources.get("chainjump:artifacts/MANIFEST.json"));
const deployment = documents.get("reference/deployment");
for (const value of [fixture.address, fixture.deploymentBlock, fixture.deploymentBlockHash,
  fixture.deploymentTransaction, fixture.runtimeCodeHash, ...Object.values(fixture.parameters)]) {
  assert(deployment.includes(`\`${value}\``), `Missing deployment value ${value}`);
}
assert.equal(keccak256(fixture.runtimeBytecode), fixture.runtimeCodeHash, "Deployment fixture runtime hash");
const publicValues = documents.get("proofs/public-values");
for (const value of [release.program.elfSha256, release.program.vkey, release.program.succinctNetworkVkHash]) {
  assert(publicValues.includes(value), `Wrong or missing program identity ${value}`);
}
assert.equal(snapshot.deploymentObservation.address, fixture.address);
const getterNames = { SP1_VERIFIER: "sp1Verifier", PROGRAM_VKEY: "programVkey", BOND_BPS: "bondBps",
  AUCTION_SECONDS: "auctionSeconds", MIN_SETTLEMENT_WINDOW_SECONDS: "minimumSettlementWindowSeconds",
  MAX_SETTLEMENT_WINDOW_SECONDS: "maximumSettlementWindowSeconds" };
for (const observation of snapshot.deploymentObservation.observations) {
  assert.equal(observation.runtimeCodeHash, fixture.runtimeCodeHash);
  for (const [getter, key] of Object.entries(getterNames)) {
    assert.equal(String(observation.parameters[getter]).toLowerCase(), String(fixture.parameters[key]).toLowerCase());
  }
}

// Evaluate the published examples with base-unit integers, not floats.
const market = 100_000_000_000n; // Illustrative 0.1 XMR.
const fixed = 3_000_000_000n;
assert.equal(market * 9900n / 10000n - fixed, 96_000_000_000n);
assert.equal(market * 9850n / 10000n - fixed, 95_500_000_000n);
assert.equal(10n ** 16n * 500n / 10000n, 5n * 10n ** 14n);
const reserve = 120 + 3 * 120 + 1860 + 4 * 120 + 600;
assert.equal(reserve, 3420);
const candidates = Math.min(65, 1 + Math.floor((7200 - reserve) / 120));
assert.equal(candidates, 32);
const probabilityPpm = 1_000_000n * (5n ** 32n - 4n ** 32n) / (5n ** 32n);
assert.equal(probabilityPpm, 999207n);
for (const example of ["3,420", "999,207", "32 candidates"]) {
  assert(documents.get("solvers/operations/pricing-and-admission").includes(example));
}
assert(documents.get("guides/quotes-and-settings").includes("0.096 XMR"));
assert(documents.get("guides/quotes-and-settings").includes("0.0955 XMR"));
const uint64Max = 2n ** 64n - 1n;
assert.equal(`${uint64Max / 10n ** 12n}.${String(uint64Max % 10n ** 12n).padStart(12, "0")}`, "18446744.073709551615");
const maximumHash = 2n ** 256n - 1n;
const difficulty = 5n;
assert((maximumHash / difficulty) * difficulty <= maximumHash);
assert((maximumHash / difficulty + 1n) * difficulty > maximumHash);

const abi = parseAbiParameters("bytes32,bytes,uint64,uint64,uint128,bytes32,bytes32");
const zero32 = `0x${"00".repeat(32)}`;
const journal = encodeAbiParameters(abi, [zero32, `0x${"41".repeat(95)}`, 1n, 2n, 3n, zero32, zero32]);
const bytes = toBytes(journal);
assert.equal(bytes.length, 352);
assert.equal(bytes[63], 224);
assert.equal(bytes[255], 95);
assert.equal(bytes[351], 0);
assert.equal(decodeAbiParameters(abi, journal)[2], 1n);

console.log(`Verified ${sources.size} pinned source files, ${documents.size} pages, ${fields} configuration fields, contract events/errors, deployment identities, and arithmetic/ABI examples.`);
