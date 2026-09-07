#!/usr/bin/env bash

set -euo pipefail

readonly repository_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
readonly content_root="${repository_root}/content"
readonly content_file="${content_root}/index.md"

mapfile -d '' content_files < <(find "${content_root}" -type f -print0)

if [[ "${#content_files[@]}" -ne 1 || "${content_files[0]}" != "${content_file}" ]]; then
    echo "content/ must contain exactly one file: content/index.md" >&2
    exit 1
fi

if [[ ! -s "${content_file}" ]]; then
    echo "content/index.md must not be empty" >&2
    exit 1
fi

bash -n "${repository_root}/deploy/deploy.sh"
bash -n "${repository_root}/deploy/renewal-hooks/reload-nginx.sh"
node --check "${repository_root}/server/kucoin-quote-cache.mjs"
for script in api event-index protocol rpc; do
    node --check "${repository_root}/server/${script}.mjs"
done
# Import without making the module look like the process entry point; this
# checks dependencies without starting the API or opening its production DB.
node --input-type=module -e 'await import(process.argv[2])' check-release "${repository_root}/server/api.mjs"

python3 -c 'import pathlib, sys; compile(pathlib.Path(sys.argv[1]).read_text(), sys.argv[1], "exec")' \
    "${repository_root}/deploy/render.py"

temporary_directory="$(mktemp -d)"
trap 'rm -rf "${temporary_directory}"' EXIT
python3 "${repository_root}/deploy/render.py" \
    "${content_file}" "${temporary_directory}/index.html"
grep -Fq '<!doctype html>' "${temporary_directory}/index.html"
grep -Fq '<main>' "${temporary_directory}/index.html"

grep -Fq 'server_name chainjump.org;' \
    "${repository_root}/deploy/nginx/chainjump.conf"
grep -Fq 'root /srv/chainjump-website/dist;' \
    "${repository_root}/deploy/nginx/chainjump.conf"
grep -Fq 'server_name docs.chainjump.org;' \
    "${repository_root}/deploy/nginx/chainjump.conf"
grep -Fq 'root /srv/chainjump-website/build;' \
    "${repository_root}/deploy/nginx/chainjump.conf"
grep -Fq 'include /srv/chainjump-website/deploy/nginx/tls.conf;' \
    "${repository_root}/deploy/nginx/chainjump.conf"
grep -Fq 'try_files $uri $uri/ /index.html;' \
    "${repository_root}/deploy/nginx/chainjump.conf"

for rpc_origin in \
    https://chad.fiatfaucet.com \
    https://xmr.cryptostorm.is \
    https://xmr.surveillance.monster \
    https://xmr4.doggett.tech:18089 \
    https://xmr-node.cakewallet.com:18081; do
    grep -Fq "${rpc_origin}" "${repository_root}/deploy/nginx/chainjump.conf"
done

if grep -Eq 'mainnet\.gateway\.tenderly\.co|eth\.drpc\.org|rpc\.mevblocker\.io' \
    "${repository_root}/deploy/nginx/chainjump.conf" "${repository_root}/src/lib/ethereum.ts"; then
    echo "Public Ethereum RPC endpoints must not be allowed or used by the browser" >&2
    exit 1
fi

grep -Fq 'location = /api/kucoin/quote {' \
    "${repository_root}/deploy/nginx/chainjump.conf"
grep -Fq 'alias /var/cache/chainjump/kucoin-quote.json;' \
    "${repository_root}/deploy/nginx/chainjump.conf"
if grep -Fq '/api/kucoin/eth-usdt' "${repository_root}/deploy/nginx/chainjump.conf" \
    || grep -Fq '/api/kucoin/xmr-usdt' "${repository_root}/deploy/nginx/chainjump.conf"; then
    echo "Legacy per-ticker KuCoin routes must not be present" >&2
    exit 1
fi
if grep -Fiq 'coingecko' "${repository_root}/deploy/nginx/chainjump.conf"; then
    echo "CoinGecko must not be present in the production market path" >&2
    exit 1
fi

grep -Fq 'ExecStart=/usr/bin/node /srv/chainjump-website/server/kucoin-quote-cache.mjs' \
    "${repository_root}/deploy/systemd/chainjump-kucoin-cache.service"
grep -Fq 'RestrictAddressFamilies=AF_INET AF_UNIX' \
    "${repository_root}/deploy/systemd/chainjump-kucoin-cache.service"

for route in /api/history /api/rpc; do
    grep -Fq "location = ${route} {" "${repository_root}/deploy/nginx/chainjump.conf"
done
grep -Fq 'proxy_cache off;' "${repository_root}/deploy/nginx/chainjump.conf"
grep -Fq 'proxy_set_header X-Chainjump-Client-IP $remote_addr;' "${repository_root}/deploy/nginx/chainjump.conf"
grep -Fq 'EnvironmentFile=/etc/chainjump-website/rpc.env' "${repository_root}/deploy/systemd/chainjump-api.service"
grep -Fq 'StateDirectory=chainjump-api' "${repository_root}/deploy/systemd/chainjump-api.service"
grep -Fq 'DynamicUser=true' "${repository_root}/deploy/systemd/chainjump-api.service"

# Release exclusions must match only the top-level frontend/docs output, never
# a dependency's nested dist/build directories. Exercise the actual copy rule.
install -d "${temporary_directory}/release/dist" "${temporary_directory}/release/build" \
    "${temporary_directory}/release/node_modules/example/dist" "${temporary_directory}/installed"
touch "${temporary_directory}/release/dist/app.js" "${temporary_directory}/release/build/index.html" \
    "${temporary_directory}/release/node_modules/example/dist/index.js"
release_exclusions="$(sed -n '/^rsync --archive --delete --chown=root:root /p' "${repository_root}/deploy/deploy.sh")"
[[ "${release_exclusions}" == "rsync --archive --delete --chown=root:root --exclude='/dist/' --exclude='/build/' "* ]]
rsync --archive --delete --exclude='/dist/' --exclude='/build/' \
    "${temporary_directory}/release/" "${temporary_directory}/installed/"
[[ -f "${temporary_directory}/installed/node_modules/example/dist/index.js" ]]
[[ ! -e "${temporary_directory}/installed/dist" && ! -e "${temporary_directory}/installed/build" ]]

echo "Repository validation passed."
