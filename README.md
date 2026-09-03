# Chainjump website

This private repository is the source of truth for the application at
[`chainjump.org`](https://chainjump.org) and the rendered Markdown documentation
at [`docs.chainjump.org`](https://docs.chainjump.org).

The application creates ETH-to-XMR intents against the immutable Ethereum
mainnet contract at
[`0xf4990379eb483325373b8fa21c9c82f3aaafa56e`](https://etherscan.io/address/0xf4990379eb483325373b8fa21c9c82f3aaafa56e).
It has no account, database, or indexing backend. Contract reads, event history,
Ethereum writes, and Monero network observations happen in the browser. A small
server-side service refreshes both KuCoin tickers every 25 seconds and atomically
publishes one combined, read-only quote for all frontends.

## Protocol mapping

- The intent form derives the minimum XMR amount directly from fresh KuCoin
  ETH/USDT and XMR/USDT tickers. The large preview is always 1% below the fair
  ratio; independently, the contract minimum applies the user's slippage directly
  to that fair ratio with integer arithmetic. The browser reads both source prices
  in one request to the origin's continuously refreshed cache. The user never
  enters the minimum manually.
- The form calls `createIntent` with an ETH principal, a validated 95-character
  Monero mainnet standard address or subaddress, the calculated minimum XMR
  amount, a fresh minimum payment height, a RandomX threshold, and a settlement
  window.
- The browser takes the highest next-block height and difficulty reported by at
  least three independent synchronized Monero daemons.
- The history view reconstructs each wallet's intents from `IntentCreated`,
  `BestBidChanged`, `SwapSettled`, and `SwapExpired` logs. No hosted indexer is
  required.
- Refundable intents expose the contract's `expire` transaction in the history
  view.
- At startup, the application verifies Ethereum chain ID, deployed bytecode,
  and fixed contract parameters before enabling intent creation.

Chainjump's proof checks a payment-shaped Monero transaction, its inclusion
commitment, and chosen-key RandomX work. It does not establish canonical Monero
chain membership. The interface states this boundary before a user can sign.

## Repository layout

- `src/` contains the React application, protocol adapters, and unit tests.
- `server/` contains the dependency-free KuCoin cache poller and its tests.
- `content/index.md` is the pre-existing authored Markdown document, now served
  as the documentation site.
- `deploy/render.py` converts that Markdown to a self-contained documentation
  page.
- `deploy/nginx/chainjump.conf` serves the Vite bundle, the cached quote, and the
  rendered document on the docs hostname.
- `deploy/systemd/chainjump-kucoin-cache.service` keeps the market cache warm and
  forces its outbound KuCoin connections over IPv4.
- `deploy/deploy.sh` builds, stages, installs, validates, and reloads the live
  deployment under `/srv/chainjump-website`.

Generated `dist/` and `build/` directories are deployment artifacts and are not
committed. TLS certificates and private keys remain under `/etc/letsencrypt` and
are never stored in Git.

## Local development

Node.js 22 or newer is required.

```sh
npm ci
npm run dev
```

Run the unit, type, build, and deployment-structure validation with:

```sh
npm run validate
npm audit --audit-level=high
```

After installing Chromium once with `npx playwright install chromium`, run the
responsive and injected-wallet browser checks with `npm run test:e2e`.

## Production deployment

The server needs Nginx, Certbot, rsync, systemd, Node.js 22+, Python 3, and
`markdown-it-py` (the Ubuntu package is `python3-markdown-it`). Then run:

```sh
sudo ./deploy/deploy.sh
```

The script installs an exact staged copy under `/srv/chainjump-website`, installs
and verifies the KuCoin cache service, tests the Nginx configuration, and reloads
Nginx. `LETSENCRYPT_EMAIL` is required only when an apex or `.st` certificate does
not exist yet.

For the docs hostname, create an `A`/`AAAA` record (or a `CNAME` to
`chainjump.org`) that reaches the same origin. On the next deployment, the
script detects that DNS change and expands the existing `chainjump.org`
certificate to cover `docs.chainjump.org` before enabling the production
configuration.
