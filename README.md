# Chainjump website

The [2026-11-18 release](docs/RELEASE_STATUS_2026-11-18.md) passed the unchanged
full mainnet suite: one isolated and four parallel settlements, both expirations,
all six swap restarts and Monero failover. Its matching persistent solver retains
a bidding halt; automatic restart and encrypted backup restoration passed. Public
creation remains paused. The **2 XMR** website cap and **0.002 XMR** rehearsal
budget remain separate; a fully funded production solver and outside review remain
deferred. The [November 14 attempt](docs/RELEASE_STATUS_2026-11-14.md) retains its
original failed result.

This private repository is the source of truth for the application at
[`chainjump.org`](https://chainjump.org) and the Astro Starlight documentation
at [`docs.chainjump.org`](https://docs.chainjump.org).

The application creates ETH-to-XMR intents against the immutable Ethereum
mainnet contract at
[`0x73f27b7eec07f16ffd2919509093f57a0178d6fa`](https://etherscan.io/address/0x73f27b7eec07f16ffd2919509093f57a0178d6fa),
which binds the SP1 6.10.0 guest. September history and refunds remain available
at [`/september/#history`](https://chainjump.org/september/#history).
It has no hosted wallet or user-account service. A small backend indexes all
events from this deployment into persistent SQLite storage and exposes a
restricted, mainnet-only Ethereum read gateway. The browser uses same-origin
`/api/history` and `/api/rpc` routes. Wallet signing/submission and independent
Monero observations remain in the browser. The existing KuCoin service continues
to publish its combined quote every 25 seconds.

The Swap view requires users to continue through a mainnet-testing notice on
each page load. The notice explains the risk to real funds and links to the
swap guide. Its single Continue button opens the form for that page visit;
history, refunds, and pending transaction monitoring remain accessible without
acknowledging the notice. New submissions default to paused. The API reports
`swapsEnabled` only when its index is healthy and the operator explicitly sets
`CHAINJUMP_SWAPS_ENABLED=true`. The browser rechecks that status before review
and before a new wallet signature; pending confirmation and refunds remain usable.
Keep the setting false until qualified, funded solver capacity is available.

During testing, the frontend limits each intent's undiscounted market value to
**2 XMR**, before slippage. This website policy is separate from the deployment
rehearsal's **0.002 XMR** per-swap budget; new website swaps remain paused.
At the website limit the estimated receipt is **1.98 XMR**, and the default minimum
is **1.97 XMR**. The website uses zero fixed XMR deduction. Review and signing refresh
the market quote before checking the cap, and the balance button limits the ETH
amount using that quote while retaining the gas reserve. The policy is defined
by `MAXIMUM_INTENT_XMR` in `src/lib/quote.ts`; it is a website limit, not a contract
restriction or a guarantee of solver liquidity.

**Live Ethereum RPC reads are neither cached nor deduplicated.** Identical
accepted requests, concurrent or sequential, each make an upstream request.
JSON-RPC batches and Multicall are disabled on this path; viem value caches and
in-flight deduplication are explicitly disabled too. API responses use
`Cache-Control: no-store`, and Nginx proxy caching is off. The persistent event
index and existing KuCoin cache are separate, intentional data stores.

## Protocol mapping

- The intent form derives XMR amounts from fresh KuCoin ETH/USDT and XMR/USDT
  tickers. The preview is `floor(market XMR × 0.99)`; independently,
  the contract minimum is `floor(market XMR × (1 − selected slippage))`,
  using piconero integer arithmetic. Slippage defaults to 1.5% and user choices
  are never widened automatically. The bounded release has no fixed deduction;
  the general solver example retains its separately documented defaults.
  For 0.001 XMR market value, the default preview is 0.00099 XMR and the minimum
  is 0.000985 XMR. The form displays exact piconero amounts. Nonpositive net amounts
  block review; a minimum above the estimated bid triggers a warning without
  overriding the user's limit. Solver prices can still differ from this estimate.
  The browser reads both source prices in one request to the origin's continuously
  refreshed cache. The user never enters the minimum manually.
- The form calls `createIntent` with an ETH principal, a validated 95-character
  Monero mainnet standard address or subaddress, the calculated minimum XMR
  amount, a fresh minimum payment height, a RandomX threshold, and a settlement
  window.
- The browser takes the highest next-block height and difficulty reported by at
  least three independent synchronized Monero daemons. Difficulty must be positive
  and fit the contract's `uint128`; creation pauses if healthy nodes differ by
  more than three blocks or if the highest difficulty exceeds the lowest by more
  than 10%. The difficulty tolerance is a frontend safety policy, not a consensus
  rule.
- Monero observations and the browser's 30-second KuCoin quote polling start on
  entering Swap and stop scheduling reads on History. Returning to Swap refreshes
  both, and every new intent review independently refreshes Monero state, the
  quote, and the wallet balance before creating the reviewed snapshot.
- The backend backfills `IntentCreated`, `BestBidChanged`, `SwapSettled`, and
  `SwapExpired` once, with adaptive block ranges. It then follows new blocks on
  a 3-second schedule independent of visitor traffic, advancing chain timestamps
  even on empty blocks. SQLite stores canonical events, the latest indexed header,
  and the restart cursor outside the release directory. Like the solver, the
  indexer assumes only the current tip can be replaced: a block with one canonical
  successor is treated as stable. This is an application assumption, not Ethereum
  consensus finality. A replaced tip's events are atomically replaced, including
  by an empty event set. Detected deeper changes and regressed RPC heads fail
  closed; failed scans mark history stale and never claim full synchronization.
  No `finalized` polling or general multi-block rollback is performed.
  A normal single-successor cycle uses three RPC calls (latest header, new logs,
  and one range-end hash check); an unchanged tip uses one. Catch-up, tip
  replacements, event-block timestamps, and retries can require more. Existing
  databases resume without rebuilding events or resetting RPC usage; obsolete
  header checkpoints and finality metadata are pruned on a successful sync.
- `/api/history?user=0x...&limit=100` serves only the local index, including empty
  results for previously unseen wallets. Pagination cursors are pinned to a block
  hash; a changing snapshot returns 409 and the browser restarts pagination.
  Browser history loads once per wallet/network or view change and refreshes
  every 3 seconds while visible with active swaps or
  History open, and on focus/manual refresh. Refund eligibility uses the indexed
  block timestamp, never just a locally elapsed countdown. The UI exposes index
  height/age and disables refunds on stale snapshots or while catching up to a
  newly confirmed receipt.
- History polling, manual history refresh, and focusing the History view read
  only the local event index; they never trigger a wallet-balance RPC request.
  Balances refresh independently when opening/returning to Swap, connecting or
  changing the wallet/network in that view, and after that wallet's tracked
  transaction confirms (including a revert or cancellation). Max and a new
  intent review each request a fresh balance. There is no balance polling timer,
  RPC response cache, or request deduplication.
- Refundable intents expose the contract's `expire` transaction in the history
  view. When the website RPC returns a rate limit, refund preparation uses the
  connected wallet's RPC after checking mainnet; the wallet still requires its
  usual transaction approval. Other errors do not trigger this fallback.
- Intent and refund confirmations use one application-level tracker independent
  of wallet connection/network changes. Hash, sender, reviewed intent/refund terms,
  original nonce once observed, submission time, and the pre-signing block bound are stored in
  browser local storage, bound to this deployment. Reloads resume read-only
  tracking without another signature. Storage failure produces a warning rather
  than abandoning the transaction. UI timeouts never report an unproven on-chain
  failure; "Check again" follows the same submission. A nonce never observed is
  not guessed. Replacements/cancellations are located through historical nonce
  reads, with bounded block-body recovery if historical state is unavailable.
  The client checks immediately on restoration, then every 4 seconds for the
  first 5 minutes, every 15 seconds until one hour, and every minute thereafter.
  Reloading or checking manually preserves the original age. Older saved records
  without a submission time use the slow interval after the immediate check.
  This scheduling lives only in the browser; there are no server-side pending
  transaction timers. Rate-limit responses pause website RPC calls until their
  `Retry-After` time, including manual checks, without discarding pending records.
- Intent and refund success messages require matching contract events in the
  confirmed receipt, including when a wallet replaces or cancels a transaction.
- Before serving requests, the backend verifies Ethereum mainnet's chain ID,
  the pinned contract's exact runtime hash, and its deployment-block hash through
  each configured private RPC endpoint. The browser does not run a public-RPC
  startup quorum. It retains the pinned contract address/ABI, wallet mainnet
  checks, and pre-submission simulations through the restricted gateway.

Chainjump's proof checks a payment-shaped Monero transaction, its inclusion
commitment, and chosen-key RandomX work. It does not establish canonical Monero
chain membership. The interface states this boundary before a user can sign.

### Recipient-bound nullifier compatibility

The browser interface is compatible with protocol revision
`f15a5a5b7409d968e8c10b6382ae7f2ced364870` (v0.5, SP1 6.10.0). The recipient-bound nullifier update
preserves `createIntent`, `expire`, and all four history events used here. The
browser ABI and gateway call allowlist contain only these two user actions;
unused contract getters are not exposed through the gateway. Only the contract
and solver consume settlement nullifiers:
`usedOutputKey` is indexed by
`keccak256(abi.encode(recipientAddress, outputKey))`, not by the raw output key.
The website neither submits settlements nor queries that mapping, so no browser
nullifier calculation or event-decoding changes are needed.

The current bindings in `src/lib/contract.ts` identify the deployment read back
through both configured Ethereum endpoints on 2026-11-18:

- Deployment block: `26,438,763`.
- Deployment transaction:
  [`0x384da69e86e5647d35c22dcf9e2ffe126eec65a010208f5a1e27fb96d82eca87`](https://etherscan.io/tx/0x384da69e86e5647d35c22dcf9e2ffe126eec65a010208f5a1e27fb96d82eca87).
- Runtime Keccak-256:
  `0x90cbbc4307ac0fbe199a5eac40711a7b93c12904dab4950b3096966b61dbbcb2`.

The public deployment record and runtime bytecode are retained in
`src/lib/fixtures/mainnet-deployment.json` for offline regression tests. The
separate readback matched the canonical creation transaction and all seven
immutable getters, and reproduced the previously simulated runtime byte for byte.
The source deployment record is the harness's
`reports/sp1-6.10.0-20261118/deployment.json`; private run journals and RPC
credentials are not copied into this repository. Address, history start block, and runtime
hash must be updated together. The backend checks the reviewed deployment before
opening its loopback listener; its exact runtime hash also pins the immutable
contract parameters. The frontend relies on that backend verification rather
than querying independent public Ethereum providers.

### Live cutover and previous intents

The current index uses `/var/lib/chainjump-api/history-sp1-6.10.0-20261118.sqlite`.
The earlier published November index remains at `history-sp1-6.10.0.sqlite`.
The November 13 and 14 candidates were unpublished and have no website index;
their failed-run records remain retained separately. Their contracts are drained.
`chainjump-september-api.service` retains the original `history.sqlite` and
serves `/september/api/` through loopback port 8788. The September view uses
`v05-mainnet-deployment.json` for every history, receipt and refund check and
rejects new-intent simulations. Its existing `chainjump.pending.v1` browser
records remain intact; current-deployment records use a contract-specific key.
New swaps remain paused, with the existing 2 XMR website limit unchanged.

The earlier v0.4-to-September migration was approved without v0.4 frontend
access on 2026-09-07. That historical choice does not apply to the current
September history/refund view. A read-only check at Ethereum block `25,926,036` found one
unbid, already-refundable intent on
[`0xf4990379eb483325373b8fa21c9c82f3aaafa56e`](https://etherscan.io/address/0xf4990379eb483325373b8fa21c9c82f3aaafa56e):
`0x19249909bbfa14e50eb708ac97227ea864a8d723b83328ed0845cb556de0bc87`,
with `0.001 ETH` principal. Publishing this frontend does not submit that refund
or modify the previous contract; its on-chain refund mechanism remains unchanged.

## Repository layout

- `src/` contains the React application, protocol adapters, and unit tests.
- `server/` contains the Ethereum index/gateway, tests, and existing KuCoin poller.
- `docs/` contains the Starlight configuration and small brand/theme overrides.
- `docs/src/content/docs/` contains authored Markdown and MDX documentation.
- `src/theme.css` defines the fonts, colors, and logo styling shared by the app
  and docs.
- `deploy/nginx/chainjump.conf` serves the Vite bundle and cached quote, routes the
  two read APIs through the loopback backend, and serves the docs hostname.
- `deploy/systemd/chainjump-kucoin-cache.service` keeps the market cache warm and
  forces its outbound KuCoin connections over IPv4.
- `deploy/systemd/chainjump-api.service` runs the read API as a sandboxed dynamic
  user with persistent storage under `/var/lib/chainjump-api`.
- `deploy/renewal-hooks/reload-nginx.sh` checks and reloads Nginx after Certbot
  successfully renews either Chainjump certificate.
- `deploy/deploy.sh` builds, stages, installs, validates, and reloads the live
  deployment under `/srv/chainjump-website`.

Generated `dist/` and `build/` directories are deployment artifacts and are not
committed. TLS certificates and private keys remain under `/etc/letsencrypt` and
are never stored in Git.

## Local development

Use Node.js 24.22.2, pinned in `.nvmrc`. Supported release lines require at least
22.23.4, 24.22.1, or 26.12.1, including the
[October 2026 security fixes](https://nodejs.org/en/blog/vulnerability/october-2026-security-releases).

```sh
npm ci
npm run dev
```

Run `npm run server` in a separate shell with `CHAINJUMP_WEB_RPC_PRIMARY` and a
writable `CHAINJUMP_INDEX_PATH` configured privately. For local browser testing,
include the exact dev origin in `CHAINJUMP_WEB_ORIGINS` (comma-separated). Vite
forwards the two Ethereum API routes to `127.0.0.1:8787`. Browser tests mock these
routes and never submit live wallet transactions.

Run the unit, type, build, and deployment-structure validation with:

```sh
npm run validate
npm audit --audit-level=high
```

After installing Chromium once with `npx playwright install chromium`, run the
responsive and injected-wallet browser checks with `npm run test:e2e`.

### Documentation

The docs use [Astro Starlight](https://starlight.astro.build/) and build to static
files in `build/`. They have their own Astro project under `docs/`, using the
root package lockfile and dependencies. The React application continues to build
to `dist/`. `npm run build` builds both sites.

```sh
npm run docs:dev
npm run docs:build
npm run docs:preview
```

The development server defaults to port 4321; the production preview is at
`http://127.0.0.1:4174`. Search indexes are generated during the build, so use the
production preview to exercise search. `npm run test:e2e` covers both the app and
docs, including docs search and mobile navigation under the production CSP.

The 30 documentation pages cover user guides, protocol design and security, the
proof specification, solver setup and operations, development, and reference
material. For example, `guides/create-swap.md` becomes `/guides/create-swap/`.
`guides/swap-onchain.md` follows Create a swap and explains `createIntent`, its
parameters, Etherscan submission, and Monero explorer data.
Every page needs frontmatter:

```md
---
title: "Create a swap"
description: Create and review an ETH-to-XMR intent.
sidebar:
  order: 1
---

## Review the terms

Write source-backed documentation here, with pinned references.
```

`docs/astro.config.mjs` defines ordered sidebar sections with nested Design,
Security, Proof specification, Setup, and Operations groups. Each leaf group
automatically lists pages from its configured directory. Starlight generates
the on-page table of contents from headings and opens active sidebar ancestors.

`docs/src/components/Authorship.astro`, included by the title and hero overrides,
adds a visible **AI-generated** label to the generated articles and the 404.
The human-provided `solvers/important.md` page appears directly under Solver
operators, before Setup and Operations, and is labeled **Human-generated**.
The top-level `bug-bounty.md` page appears directly after Introduction, is labeled
**Human-generated**, and contains the user's security reporting requirements,
reward scopes, XMR payment terms, and invalid issues. Its table of contents links
to the repository scopes and invalid issues.
Its **PGP KEY** link points to `https://chainjump.org/security-pgp-key.txt`.
`public/security-pgp-key.txt` is an exact copy of the supplied `security.asc`;
update both files together when rotating the public key. Both site builds publish
the text file, and validation checks its contents against the original.
The introduction (`index.md`) contains exactly **Coming soon**, without attribution,
body text, or previous/next links. Static validation checks these requirements,
internal links and anchors, assets, and CSP; browser checks cover every page at
a narrow viewport as well as search, hierarchy, and the introduction exception.

Every AI-generated article includes source links pinned to reviewed Git revisions.
`docs/source-snapshot.json` records 67 source-file hashes across five repositories
and a public-only, dated deployment observation, plus the human provenance of
IMPORTANT and Bug bounty. With the pinned sibling checkouts available, run
`npm run docs:verify-sources` to check the source objects, citations,
all contract events/errors, all 65 example configuration fields, deployment and
program identities, and documented arithmetic/ABI examples. This command needs
source-repository access; ordinary static build validation does not. Update prose
and review evidence together when implementation behavior changes. These checks
are not an independent protocol audit. Public edit links remain disabled because
the repository is private.

The docs share the app's light theme through `src/theme.css`. Documentation
layout adjustments live in `docs/src/styles/theme.css`; the framework continues
to provide the sidebar, search, heading links, and responsive layout.

Astro generates a CSP meta tag with script/style hashes for every page. A small
build integration adds hashes for Starlight's unbundled inline scripts and moves
the policy before the first script; release validation checks this coverage.
Nginx adds the framing and form restrictions in its response header. Pagefind search
runs locally and requires same-origin fetches and WebAssembly; no hosted search
service or external font requests are needed. The deploy script copies the
entire docs build, including `_astro/`, `pagefind/`, the sitemap, and `404.html`.
Missing docs URLs return the branded 404 page with a 404 status.

Retired pages are mapped in `docs/redirects.mjs` and
`deploy/nginx/docs-redirects.conf`. Nginx returns permanent redirects, including
for URLs without trailing slashes; Astro generates no-script redirect documents
for static previews. Validation checks both mappings, destination anchors, and
exclusion from navigation/search. The introduction and human-authored content
are preserved independently of editorial changes to generated articles.

#### Documentation source review

The [source snapshot](docs/source-snapshot.json) records the exact reviewed
revisions and file hashes for each repository. Some repositories require
authorized GitHub access.

Keep contract rules, deployed parameters, website defaults, and example solver
policies distinct. Update prose, citations, and source hashes together after
reviewing behavior; changing a pin merely to pass verification is insufficient.
Documentation validation does not rerun paid proof jobs or establish an audit.
The dated deployment observation uses both configured Chainstack endpoints;
they share a provider.

#### Protocol release references

Follow the protocol's pinned [deployment guide](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/docs/DEPLOYMENT.md)
and the harness [runbook](https://github.com/chainjump/chainjump-deployment-test/blob/bb9e0c4807268b9e14167c35d1cbec334acdc197/docs/RUNBOOK.md).
Bind source, compiler settings, parent ELF/key, verifier route, and constructor
arguments before deployment. Record the deployed runtime hash including
immutables, transaction, canonical block/hash, chain ID, and getter values.
Changed code or parameters require a new address; active obligations retain
their original deployment and guest. Solver rollout requirements are documented
in the installation guide.

The harness exercises one isolated and four parallel settlements, no-bid expiry,
and winning-bid expiry. Its `0.0001 ETH` principal, absolute difficulty `1`, and
zero fixed XMR deduction are test settings, not production defaults. The current
rehearsal pins solver `5d3b1fea3d67f62b55a3699925b838813d65f52d`; historical runs
retain their own recorded revisions. Keep runtime secrets and recovery material
out of reports.

Release proof measurements and fees remain in the pinned
[validation](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/docs/VALIDATION.md)
and [provenance](https://github.com/chainjump/chainjump/blob/f15a5a5b7409d968e8c10b6382ae7f2ced364870/docs/PROVENANCE.md)
records. Older guest proofs do not verify a newer program, and historical costs
or test results do not describe current service availability or fees.

## Production deployment

The server needs Nginx, Certbot, rsync, curl, systemd, Tor, and a supported patched
Node.js release as listed above. Update the OS trust store through authenticated
APT repositories before downloading runtime updates. Verify official Node.js
release signatures and archive checksums before installation.

The Ubuntu 24.04 origin uses Nginx's signed stable APT repository. Stable 1.30.7
fixes the November 18, 2026 vulnerabilities, including CVE-2026-118899 on TLS 1.3
requests with a body. The host's `Unattended-Upgrade::Origins-Pattern` includes
`site=nginx.org,origin=nginx,archive=stable,codename=noble,component=nginx`.
Deployment activates the site at `/etc/nginx/conf.d/chainjump-website.conf`,
which both package layouts load. [NGINX package instructions](https://nginx.org/en/linux_packages.html#Ubuntu)
and [release notes](https://nginx.org/2026.html).

On this host, keep the removed Ubuntu `nginx-common` package in its residual
configuration state. Purging it deletes the active `/etc/nginx` directory and
the Nginx logs.

Create `/etc/chainjump-website/rpc.env` from `deploy/rpc.env.example`, root-owned
with mode 0600. Prefer website-specific endpoints; shared endpoints also share
the provider's account quotas with the solver.
One endpoint is sufficient; a second HTTPS endpoint is optional failover. Neither
URLs nor credentials belong in Git, `VITE_` variables, or the frontend bundle.
Then run:

```sh
sudo ./deploy/deploy.sh
```

To rotate RPC endpoints, first check each replacement with `eth_chainId` (must
return `0x1`) and `eth_getBlockByNumber` for a recent `latest` block. Verify the
pinned contract runtime and deployment block through each endpoint using
`verifyDeployment` in `server/event-index.mjs`. Then update
`CHAINJUMP_WEB_RPC_PRIMARY` and, when used, `CHAINJUMP_WEB_RPC_SECONDARY` in the
private environment file, preserving its ownership and mode. Restart
`chainjump-api.service`, wait for `http://127.0.0.1:8787/api/health` to report
`healthy: true`, and check a read through `https://chainjump.org/api/rpc`.
The existing index resumes from its saved cursor. An endpoint-only change
requires no frontend rebuild or full deployment. The solver's separate settings
live in the deployment-test repository's ignored `config/deployment.toml` and
generated solver configuration; updating them does not update this website.

The script installs an exact staged copy and locked production dependencies under
`/srv/chainjump-website`, verifies backend synchronization and the KuCoin service,
tests Nginx, and reloads it. Both Node services prefer `/usr/local/bin` before
`/usr/bin`, reject runtimes below the security minimum at startup, and use the
OS CA store through `--use-openssl-ca`. Deployment also checks SQLite support.
`LETSENCRYPT_EMAIL` is required only when an apex or `.st` certificate does
not exist yet. Deployment also installs an executable Certbot deploy hook at
`/etc/letsencrypt/renewal-hooks/deploy/chainjump-reload-nginx` before enabling
`certbot.timer`, so renewed certificates are loaded by Nginx. This hook covers
existing certificates too and does not reload Nginx for unrelated certificates.

For the docs hostname, create an `A`/`AAAA` record (or a `CNAME` to
`chainjump.org`) that reaches the same origin. On the next deployment, the
script detects that DNS change and expands the existing `chainjump.org`
certificate to cover `docs.chainjump.org` before enabling the production
configuration.

### Tor mirror

The public onion hostname is pinned in `site.json` and `deploy/nginx/chainjump.conf`.
The app uses that address; documentation uses its `docs.` subdomain. The footer
links to the mirror after GitHub, and the HTTPS sites advertise `Onion-Location`.
Both addresses serve the same release, API, index, and market cache. The onion
listener is bound only to `127.0.0.1:8080`; Tor forwards port 80 to it. HTTPS-only
upgrades remain on the public HTTPS sites. Documentation links stay on the mirror.

Install Tor from the [Tor Project's package repository](https://support.torproject.org/little-t-tor/getting-started/installing/).
The deployment installs `deploy/tor/chainjump.conf` under `/etc/tor/torrc.d/`,
includes it from `/etc/tor/torrc`, and reloads `tor@default.service`.
Its SOCKS listener is local-only at `127.0.0.1:9050` for Tor connectivity checks.

**The onion identity stays only in `/var/lib/tor/chainjump/`, owned by `debian-tor`
with no group/other access.** Tor generates and uses the keys locally. Never read,
print, commit, upload, or copy them into deployment artifacts or cloud backups.
Only the public `hostname` file is read by deployment. A matching local identity
must already exist: deployment fails if it is missing or different, preventing
an accidental address change. Host recovery must preserve that identity locally.

All onion visitors reach the API as `127.0.0.1` and share the existing client
allowance: by default 120 live requests/minute, four concurrent requests, and
10,000 upstream attempts/day. They also remain subject to the service-wide caps.
Nginx overwrites the client-IP header, so callers cannot select another allowance.
The public hostname is explicitly allowed by the API's origin check.

## RPC restrictions and operational limits

The public gateway accepts one bounded JSON-RPC request at a time, never a batch,
and does not forward browser-supplied URLs, headers, state overrides, arbitrary
contract calls, traces, log scans, or transaction submissions. Simulations allow
only canonical calls from this UI to the pinned contract, with a 500,000-gas
ceiling. Transaction/receipt hashes and tracking block ranges are validated;
receipt/replacement reads necessarily include cancelled or replacement
transactions outside the contract. These are limited reads, not authentication
that proves the caller owns a transaction.

Requests/responses are bounded at 16 KiB/4 MiB. The gateway limits each client to
four concurrent RPC requests and the service to sixteen, with unweighted token
limits (default 120/IP/minute and 1,200 globally/minute, allowing bursts).
The browser queues live reads at four concurrent requests per page, starting the
next request as soon as a slot opens. Each queued RPC request remains separate;
receipt/block consistency checks still apply. Every request consumes one token.
Nginx overwrites the client-IP
header and adds an outer 10-request/second IP limit. Origin checks are additional
browser hygiene, not an anti-bot guarantee. API access logs are disabled to avoid
recording wallet-query associations, and upstream error messages are sanitized.

Persistent UTC-day request caps default to **10,000 live requests per IP**,
**500,000 live requests globally**, and **100,000 background-index requests**.
Each deployment API maintains its own counters; the Nginx outer limit is shared.
Every upstream attempt—including failover and failure—is counted before it is
sent. Client and global counters advance atomically; rejected calls consume
neither daily budget. Invalid requests still consume the short-term allowance.
History reads and the background index never consume a client's live allowance.
Per-IP daily counters use a keyed identifier with a daily rotating key, store no
wallet queries or raw IP addresses, and expire after the UTC day. The key and
counters survive restarts. Shared IPs share an allowance; changing IPs does not
bypass the global caps. Daily exhaustion returns HTTP 429 with `Retry-After`
until midnight UTC. History stays readable; live confirmation tracking resumes
after the cooldown, including for refunds prepared through the wallet fallback.
If a newly submitted refund's nonce lookup is quota-blocked, the browser makes
up to three lookups through the submitting wallet, one second apart after errors.
It verifies mainnet, the submitted hash, and sender before saving the actual nonce
in the pending record. This preserves replacement/cancellation recovery after a
reload and quota reset; it never guesses a nonce from the account's current count.
These are request caps, not currency or provider-RU budgets. They can be adjusted
in the private environment file. The minute settings are now
`CHAINJUMP_WEB_RPC_CLIENT_REQUESTS_PER_MINUTE` and
`CHAINJUMP_WEB_RPC_GLOBAL_REQUESTS_PER_MINUTE` (replace the old `UNITS_PER_MINUTE`
settings); the new daily setting is `CHAINJUMP_WEB_RPC_CLIENT_DAILY_LIMIT`.
Different credentials do not by themselves guarantee separate provider account quotas;
reserve capacity at the provider if website and solver allocations share one.

`curl --fail http://127.0.0.1:8787/api/health` checks local synchronization.
The index remains queryable but marked stale during upstream failures after the
initial backfill; startup does not expose incomplete history as an empty wallet.
Keep the SQLite database/WAL together when backing up a running service, or stop
the service and back up the database. Release deployment never deletes index
state or resets the daily request budget. Application Ethereum reads use the
same-origin gateway or event index, with the bounded refund-preparation fallback
described above. Wallet signing/submission uses the wallet provider. Independent
multi-daemon Monero checks are unchanged.
