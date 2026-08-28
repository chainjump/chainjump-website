#!/usr/bin/env bash

set -euo pipefail

readonly repository_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
readonly public_root="${repository_root}/public"
readonly content_file="${public_root}/index.md"

mapfile -d '' public_files < <(find "${public_root}" -type f -print0)

if [[ "${#public_files[@]}" -ne 1 || "${public_files[0]}" != "${content_file}" ]]; then
    echo "public/ must contain exactly one file: public/index.md" >&2
    exit 1
fi

if [[ ! -s "${content_file}" ]]; then
    echo "public/index.md must not be empty" >&2
    exit 1
fi

bash -n "${repository_root}/deploy/deploy.sh"

grep -Fq 'root /srv/chainjump-website/public;' \
    "${repository_root}/deploy/nginx/chainjump.conf"
grep -Fq 'text/markdown md;' \
    "${repository_root}/deploy/nginx/chainjump.conf"
grep -Fq 'include /srv/chainjump-website/deploy/nginx/tls.conf;' \
    "${repository_root}/deploy/nginx/chainjump.conf"

echo "Repository validation passed."
