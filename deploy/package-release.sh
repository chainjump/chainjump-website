#!/usr/bin/env bash

set -Eeuo pipefail
umask 022

if [[ $# != 1 ]]; then
    echo "Usage: $0 OUTPUT.tar.gz" >&2
    exit 2
fi

output="$(realpath -m -- "$1")"
repository_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
stage="$(mktemp -d)"
partial=""
cleanup() {
    rm -rf -- "${stage}"
    if [[ -n "${partial}" ]]; then rm -f -- "${partial}"; fi
}
trap cleanup EXIT

cd "${repository_root}"
node deploy/check-node.mjs
npm ci --no-audit --no-fund
npm run validate

# Copy the runtime inputs explicitly. The indexer imports the deployment record.
rsync --archive --relative \
    dist build site.json package.json package-lock.json \
    server/{api,event-index,kraken-quote-cache,protocol,rpc}.mjs \
    src/lib/fixtures/mainnet-deployment.json \
    deploy/{check-node.mjs,deploy.sh,nginx,renewal-hooks,systemd,tor} "${stage}/"
(
    cd "${stage}"
    npm ci --omit=dev --ignore-scripts --no-audit --no-fund
    node --input-type=module -e 'await import("./server/api.mjs")'
)

partial="$(mktemp -- "${output}.XXXXXX")"
tar -czf "${partial}" -C "${stage}" .
mv -fT -- "${partial}" "${output}"
