---
title: "Deployment and release changes"
description: "Deploy immutable protocol releases, distinguish test harness settings, and publish the website and docs."
sidebar:
  order: 2
---

Contract deployment, solver rollout, and static documentation publication are separate operations. Changing one does not update the others automatically.

## Protocol deployment identity

The swap contract fixes its verifier, guest key, bond, auction duration, and window bounds at construction. There is no owner or upgrade route. Deploying changed code or parameters creates a new address and a new swap-ID/nullifier domain.

Before deployment, bind the reviewed source, exact ELF hash, parent program key, verifier route, compiler settings, and constructor arguments. Verify the resulting **deployed runtime hash with immutables**, not the unlinked compiler artifact hash. Record the deployment transaction, canonical block/hash, chain ID, address, and read-back parameter values.

The protocol deployment tooling targets Ethereum mainnet. Use the pinned deployment guide rather than inventing constructor values from a solver example. A syntactically valid configuration with placeholder addresses is not an approved deployment.

## Solver rollout

Drain existing obligations before changing deployment, guest, or operating identities. Preserve state and artifacts for unfinished transactions, payments, and proof requests. New software must recover records created by its predecessor; a restart does not reset external nonces or unsent-versus-sent ambiguity.

Update runtime attestation, deployment scan start, guest artifact, and requester settings coherently. Keep exactly one active owner of the funds and durable state. Review private RPC behavior and proof whitelist availability with the new release.

## Deployment-test harness

`chainjump-deployment-test` orchestrates release preparation, deployment, dust intents, solver execution, and verification. It is not the protocol implementation or the production solver runtime. Its CLI separates preparation, deployment, execution, and verification, with explicit confirmations on spending actions. Follow its pinned runbook for exact commands and recovery procedures.

The documented seven-intent test scenario includes an isolated settlement, four parallel settlements, no-bid expiry, and winning-bid expiry with the 5% bond penalty. The harness's **0.0001 ETH principal, absolute difficulty 1, and zero fixed pricing deduction are test settings**. Difficulty 1 is not a mainnet security recommendation, and the production solver example deducts 0.003 XMR.

Harness revisions pin the protocol and RandomX used here, but pin solver `47bbe39de6149da960833b97c7a0b69d75e4fea9`, an earlier revision than this documentation's solver snapshot. Keep historical test evidence labeled with the actual revisions it exercised. Never publish runtime secret directories, private RPC credentials, wallet material, or recovery keys with test reports.

## Website and docs publication

The React app builds to `dist/`; Starlight docs build to `build/`. Production Nginx serves each hostname from its own output, with the application read services behind same-origin routes.

```sh
npm run validate
npm run test:e2e
sudo ./deploy/deploy.sh
```

The deployment script builds and validates, stages locked production dependencies, installs the release, checks backend synchronization and the quote service, validates Nginx, and reloads the service configuration. Preserve private website endpoint settings in the server's owner-only environment file; do not inject them into frontend `VITE_` variables.

For a docs-only release, publish the complete validated `build/` atomically or with staged/delayed file replacement, including `_astro/`, `pagefind/`, sitemaps, and the branded 404. Keep a rollback copy. No contract or solver restart is required by a static documentation change.

After publication, check live routes, search, sidebar hierarchy, CSP, and the introduction/AI attribution rules. A local build alone does not establish that the right files reached the live hostname.

## Sources

- [chainjump · docs/DEPLOYMENT.md](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/docs/DEPLOYMENT.md)
- [chainjump · contracts/src/EthXmrIntentSwap.sol](https://github.com/chainjump/chainjump/blob/f6625ded8455d65d8df9c01ab6d5cb9934bb4e3f/contracts/src/EthXmrIntentSwap.sol)
- [chainjump-solver · docs/DEPLOYMENT_CHECKLIST.md](https://github.com/chainjump/chainjump-solver/blob/f2aa8013d0a2ca3abda4799dee04d2dc5b80c71e/docs/DEPLOYMENT_CHECKLIST.md)
- [chainjump-deployment-test · README.md](https://github.com/chainjump/chainjump-deployment-test/blob/2787e04b9768c410c24fc5c7f6d0601c8c961af4/README.md)
- [chainjump-deployment-test · docs/RUNBOOK.md](https://github.com/chainjump/chainjump-deployment-test/blob/2787e04b9768c410c24fc5c7f6d0601c8c961af4/docs/RUNBOOK.md)
- [chainjump-deployment-test · revisions.toml](https://github.com/chainjump/chainjump-deployment-test/blob/2787e04b9768c410c24fc5c7f6d0601c8c961af4/revisions.toml)
- [chainjump-website · deploy/deploy.sh](https://github.com/chainjump/chainjump-website/blob/8131bff219560a0c937d2de388f23b12aaa8c244/deploy/deploy.sh)
