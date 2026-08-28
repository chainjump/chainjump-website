#!/usr/bin/env bash

set -Eeuo pipefail

readonly source_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
readonly deploy_root="/srv/chainjump-website"
readonly nginx_link="/etc/nginx/sites-enabled/chainjump-website"
readonly legacy_link="/etc/nginx/sites-enabled/chainjump.st"
readonly production_config="${deploy_root}/deploy/nginx/chainjump.conf"
readonly bootstrap_config="${deploy_root}/deploy/nginx/bootstrap.conf"
readonly build_root="${deploy_root}/build"
readonly acme_webroot="/var/lib/letsencrypt"
readonly org_certificate="/etc/letsencrypt/live/chainjump.org/fullchain.pem"
readonly st_certificate="/etc/letsencrypt/live/chainjump.st/fullchain.pem"

fail() {
    echo "Deployment failed: $*" >&2
    exit 1
}

activate_config() {
    local target="$1"
    local pending_link="${nginx_link}.new"

    ln -sfn "${target}" "${pending_link}"
    mv -Tf "${pending_link}" "${nginx_link}"
}

if [[ "${EUID}" -ne 0 ]]; then
    fail "run this script as root"
fi

for required_command in certbot nginx python3 rsync systemctl; do
    command -v "${required_command}" >/dev/null \
        || fail "required command not found: ${required_command}"
done

python3 -c 'import markdown_it' \
    || fail "required Python package not found: markdown-it-py"

"${source_root}/deploy/validate.sh"

install -d -o root -g root -m 0755 \
    "${deploy_root}" \
    "${acme_webroot}/.well-known/acme-challenge"

if [[ "${source_root}" != "${deploy_root}" ]]; then
    rsync --archive --delete --exclude='.git/' \
        "${source_root}/" "${deploy_root}/"
fi

install -d -o root -g root -m 0755 "${build_root}"
find "${build_root}" -mindepth 1 -delete
python3 "${deploy_root}/deploy/render.py" \
    "${deploy_root}/content/index.md" \
    "${build_root}/index.html"

if [[ -e "${legacy_link}" && ! -L "${legacy_link}" ]]; then
    fail "refusing to replace non-symlink ${legacy_link}"
fi

if [[ -e "${nginx_link}" && ! -L "${nginx_link}" ]]; then
    fail "refusing to replace non-symlink ${nginx_link}"
fi

if [[ ! -f "${org_certificate}" || ! -f "${st_certificate}" ]]; then
    letsencrypt_email="${LETSENCRYPT_EMAIL:-}"
    if [[ -z "${letsencrypt_email}" ]]; then
        fail "set LETSENCRYPT_EMAIL to obtain missing TLS certificates"
    fi

    activate_config "${bootstrap_config}"
    rm -f "${legacy_link}"
    nginx -t
    systemctl enable --now nginx
    systemctl reload nginx

    if [[ ! -f "${org_certificate}" ]]; then
        certbot certonly --webroot --webroot-path "${acme_webroot}" \
            --non-interactive --agree-tos --email "${letsencrypt_email}" \
            --cert-name chainjump.org \
            -d chainjump.org -d www.chainjump.org
    fi

    if [[ ! -f "${st_certificate}" ]]; then
        certbot certonly --webroot --webroot-path "${acme_webroot}" \
            --non-interactive --agree-tos --email "${letsencrypt_email}" \
            --cert-name chainjump.st \
            -d chainjump.st -d www.chainjump.st
    fi
fi

activate_config "${production_config}"
rm -f "${legacy_link}"

nginx -t
systemctl enable --now nginx
systemctl reload nginx
systemctl enable --now certbot.timer

echo "Deployed chainjump.org from ${source_root}."
