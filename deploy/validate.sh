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
    echo "public/index.md must not be empty" >&2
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

grep -Fq 'root /srv/chainjump-website/build;' \
    "${repository_root}/deploy/nginx/chainjump.conf"
grep -Fq 'include /srv/chainjump-website/deploy/nginx/tls.conf;' \
    "${repository_root}/deploy/nginx/chainjump.conf"

echo "Repository validation passed."
