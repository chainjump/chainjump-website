# Repository instructions

## Production deployment

- Validate, commit, and push website changes from the development checkout. Deploy every commit pushed to `origin/main` to the production VPS at `89.35.131.155` before handing the work back. Report any failed push or deployment.
- Build that commit on a trusted builder with `./deploy/package-release.sh <archive.tar.gz>`. Transfer the archive over SSH to `root@89.35.131.155`, extract it in a fresh root-owned staging directory, and run `./deploy/deploy.sh --prebuilt` there. Keep developer Git credentials on the builder. [Production deployment runbook](README.md#production-deployment)
- Verify that the public app and docs load and that `https://chainjump.org/api/health` reports `healthy: true`.
- Never host the public app, docs, API, quote service, or onion mirror on the development machine (`ubuntu-24`, `89.125.66.13`), even as a fallback. Keep its retired website services masked and bind local test previews to loopback.

## Tor onion private keys

- Agents are forbidden from reading or printing Tor onion private keys under any circumstances or through any mechanism. This includes direct file access and indirect access through tools, shell commands, scripts, libraries, subprocesses, logs, debuggers, encodings, or other transformations.
- Never inspect, extract, hash, copy, commit, upload, or transmit onion private-key contents, including to model context, external services, or cloud storage. Do not run recursive content searches or archives over the Tor identity directory.
- The production onion identity stays on the VPS under `/var/lib/tor/chainjump/`, outside this repository and deployment artifacts. The same protections apply to the retired identity on the development machine. Only Tor may manage and use these keys during normal service operation. This does not authorize agents to inspect their contents.
- Reading the public `hostname` file and checking filesystem ownership/permission metadata without opening private-key files are permitted.
