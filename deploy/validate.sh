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
    https://mainnet.gateway.tenderly.co \
    https://eth.drpc.org \
    https://rpc.mevblocker.io \
    https://chad.fiatfaucet.com \
    https://xmr.cryptostorm.is \
    https://xmr.surveillance.monster \
    https://xmr4.doggett.tech:18089 \
    https://xmr-node.cakewallet.com:18081; do
    grep -Fq "${rpc_origin}" "${repository_root}/deploy/nginx/chainjump.conf"
done

grep -Fq 'proxy_pass https://api.kucoin.com/api/v1/market/orderbook/level1?symbol=ETH-USDT;' \
    "${repository_root}/deploy/nginx/chainjump.conf"
grep -Fq 'proxy_pass https://api.kucoin.com/api/v1/market/orderbook/level1?symbol=XMR-USDT;' \
    "${repository_root}/deploy/nginx/chainjump.conf"
if grep -Fiq 'coingecko' "${repository_root}/deploy/nginx/chainjump.conf"; then
    echo "CoinGecko must not be present in the production market path" >&2
    exit 1
fi

echo "Repository validation passed."
