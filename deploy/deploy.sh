#!/usr/bin/env bash

set -Eeuo pipefail

readonly source_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
readonly deploy_root="/srv/chainjump-website"
readonly nginx_link="/etc/nginx/conf.d/chainjump-website.conf"
readonly legacy_links=(
    /etc/nginx/sites-enabled/chainjump-website
    /etc/nginx/sites-enabled/chainjump.st
)
readonly production_config="${deploy_root}/deploy/nginx/chainjump.conf"
readonly bootstrap_config="${deploy_root}/deploy/nginx/bootstrap.conf"
readonly kraken_service="chainjump-kraken-cache.service"
readonly kraken_service_source="${deploy_root}/deploy/systemd/${kraken_service}"
readonly kraken_service_target="/etc/systemd/system/${kraken_service}"
readonly kraken_cache_file="/var/cache/chainjump/kraken-quote.json"
readonly api_service="chainjump-api.service"
readonly api_environment="/etc/chainjump-website/rpc.env"
readonly acme_webroot="/var/lib/letsencrypt"
readonly org_certificate="/etc/letsencrypt/live/chainjump.org/fullchain.pem"
readonly st_certificate="/etc/letsencrypt/live/chainjump.st/fullchain.pem"
readonly renewal_hook_directory="/etc/letsencrypt/renewal-hooks/deploy"
readonly renewal_hook_source="${deploy_root}/deploy/renewal-hooks/reload-nginx.sh"
readonly renewal_hook_target="${renewal_hook_directory}/chainjump-reload-nginx"

staging_root=""

prebuilt=false
if [[ $# == 1 && $1 == --prebuilt ]]; then
    prebuilt=true
elif [[ $# != 0 ]]; then
    echo "Usage: $0 [--prebuilt]" >&2
    exit 2
fi

fail() {
    echo "Deployment failed: $*" >&2
    exit 1
}

cleanup() {
    if [[ -n "${staging_root}" && -d "${staging_root}" ]]; then
        rm -rf -- "${staging_root}"
    fi
}

activate_config() {
    local target="$1"
    local pending_link="${nginx_link}.new"
    local legacy_link

    ln -sfn "${target}" "${pending_link}"
    # Both package layouts load conf.d. Move the active link on migration and
    # retire stale links if a previous deployment already moved it.
    for legacy_link in "${legacy_links[@]}"; do
        [[ -L "${legacy_link}" ]] || continue
        if [[ -L "${nginx_link}" ]]; then
            unlink "${legacy_link}"
        else
            mv -T -- "${legacy_link}" "${nginx_link}"
        fi
    done
    mv -Tf "${pending_link}" "${nginx_link}"
}

certificate_has_host() {
    local certificate="$1"
    local hostname="$2"
    local check_result

    [[ -f "${certificate}" ]] || return 1
    check_result="$(openssl x509 -in "${certificate}" -noout -checkhost "${hostname}" 2>/dev/null)" \
        || return 1
    grep -Fq "does match certificate" <<<"${check_result}"
}

docs_points_to_origin() {
    local origin_addresses
    local docs_addresses
    local address

    origin_addresses="$(getent ahosts chainjump.org 2>/dev/null | awk '{print $1}' | sort -u || true)"
    docs_addresses="$(getent ahosts docs.chainjump.org 2>/dev/null | awk '{print $1}' | sort -u || true)"
    [[ -n "${origin_addresses}" && -n "${docs_addresses}" ]] || return 1

    while IFS= read -r address; do
        if grep -Fxq "${address}" <<<"${origin_addresses}"; then
            return 0
        fi
    done <<<"${docs_addresses}"
    return 1
}

if [[ "${EUID}" -ne 0 ]]; then
    fail "run this script as root"
fi
if [[ "${source_root}" == "${deploy_root}" ]]; then
    fail "run this script from a separate staging directory or source checkout"
fi

export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
for required_command in certbot curl getent nginx node openssl rsync runuser stat systemctl tor; do
    command -v "${required_command}" >/dev/null \
        || fail "required command not found: ${required_command}"
done

node "${source_root}/deploy/check-node.mjs" \
    || fail "A supported Node.js release with the October 2026 security fixes is required"
/usr/bin/env PATH=/usr/local/bin:/usr/bin:/bin node --input-type=module \
    -e 'import { DatabaseSync } from "node:sqlite"; const db = new DatabaseSync(":memory:"); db.close()' \
    || fail "The API service requires Node.js with node:sqlite"
[[ -s "${api_environment}" ]] || fail "configure the private website RPC environment at ${api_environment} first"
[[ "$(stat -c '%u:%a' "${api_environment}")" == "0:600" ]] \
    || fail "${api_environment} must be owned by root with mode 0600"

# Read only the public hostname. Tor's private keys never enter the release tree.
onion_hostname="$(node -p 'require(process.argv[1]).onionHostname' "${source_root}/site.json")"
[[ "${onion_hostname}" =~ ^[a-z2-7]{56}\.onion$ ]] || fail "invalid public onion hostname"
[[ -s /var/lib/tor/chainjump/hostname ]] || fail "the local Tor identity must already exist"
[[ "$(</var/lib/tor/chainjump/hostname)" == "${onion_hostname}" ]] \
    || fail "the local Tor hostname does not match site.json"
onion_permissions="$(stat -c '%a' /var/lib/tor/chainjump)"
(( (8#${onion_permissions} & 077) == 0 )) || fail "the Tor identity directory must be private"

for link in "${nginx_link}" "${legacy_links[@]}"; do
    if [[ -e "${link}" && ! -L "${link}" ]]; then
        fail "refusing to replace non-symlink ${link}"
    fi
done

if [[ "${prebuilt}" == true ]]; then
    [[ ! -e "${source_root}/.git" ]] || fail "extract the release into its own directory"
    for path in dist/index.html build/index.html server/api.mjs node_modules/viem/package.json; do
        [[ -s "${source_root}/${path}" ]] || fail "incomplete prebuilt release: ${path}"
    done
    staging_root="${source_root}"
    node --input-type=module -e 'await import(process.argv[2])' check-release "${staging_root}/server/api.mjs"
else
    command -v npm >/dev/null || fail "npm is required to build from source"
    (
        cd "${source_root}"
        npm ci --no-audit --no-fund
        npm run validate
    )

    staging_root="$(mktemp -d /tmp/chainjump-deploy.XXXXXX)"
    trap cleanup EXIT

    rsync --archive --delete \
        --exclude='.git/' \
        --exclude='node_modules/' \
        --exclude='dist/' \
        --exclude='build/' \
        --exclude='.astro/' \
        --exclude='test-results/' \
        --exclude='playwright-report/' \
        --exclude='.playwright/' \
        --exclude='*.log' \
        --exclude='.env*' \
        --exclude='*.sqlite*' \
        --exclude='hs_ed25519_*' \
        --exclude='private_key' \
        --exclude='.DS_Store' \
        "${source_root}/" "${staging_root}/"

    (
        cd "${staging_root}"
        npm ci --omit=dev --ignore-scripts --no-audit --no-fund
    )
    install -d -m 0755 "${staging_root}/dist" "${staging_root}/build"
    rsync --archive --delete "${source_root}/dist/" "${staging_root}/dist/"
    rsync --archive --delete "${source_root}/build/" "${staging_root}/build/"
fi

install -d -o root -g root -m 0755 \
    "${deploy_root}" \
    "${acme_webroot}/.well-known/acme-challenge"
# Install the backend first. Keep the currently served app/docs intact until
# the index is ready and Nginx has enabled the API routes.
rsync --archive --delete --chown=root:root --exclude='/dist/' --exclude='/build/' \
    "${staging_root}/" "${deploy_root}/"
# An extracted release may be staged in a private directory.
chmod 0755 "${deploy_root}"
# Import from the installed release, not the source tree: dependency packages
# can have their own dist/build directories and must survive the copy intact.
/usr/bin/env PATH=/usr/local/bin:/usr/bin:/bin node --input-type=module \
    -e 'await import(process.argv[2])' check-release "${deploy_root}/server/api.mjs" \
    || fail "the installed API release could not load its runtime dependencies"

install -m 0644 "${deploy_root}/deploy/systemd/${api_service}" "/etc/systemd/system/${api_service}"
systemctl daemon-reload
systemctl enable "${api_service}"
systemctl restart "${api_service}"
api_ready=false
for _ in {1..180}; do
    if curl --silent --fail --max-time 2 http://127.0.0.1:8787/api/health >/dev/null; then
        api_ready=true
        break
    fi
    sleep 1
done
systemctl is-active --quiet "${api_service}" || fail "${api_service} did not remain active"
[[ "${api_ready}" == true ]] || fail "${api_service} did not synchronize within three minutes"

previous_cache_inode="$(stat -c '%i' "${kraken_cache_file}" 2>/dev/null || true)"
install -m 0644 "${kraken_service_source}" "${kraken_service_target}"
systemctl daemon-reload
systemctl enable "${kraken_service}"
systemctl restart "${kraken_service}"

cache_refreshed=false
for _ in {1..80}; do
    current_cache_inode="$(stat -c '%i' "${kraken_cache_file}" 2>/dev/null || true)"
    if [[ -s "${kraken_cache_file}" \
        && -n "${current_cache_inode}" \
        && "${current_cache_inode}" != "${previous_cache_inode}" ]]; then
        cache_refreshed=true
        break
    fi
    sleep 0.25
done
systemctl is-active --quiet "${kraken_service}" \
    || fail "${kraken_service} did not remain active"
if [[ "${cache_refreshed}" != true ]]; then
    fail "${kraken_service} did not publish a fresh quote within 20 seconds"
fi

docs_dns_ready=false
if docs_points_to_origin; then
    docs_dns_ready=true
fi

needs_certificate_bootstrap=false
if [[ ! -f "${org_certificate}" || ! -f "${st_certificate}" ]]; then
    needs_certificate_bootstrap=true
fi

if [[ "${needs_certificate_bootstrap}" == true ]]; then
    letsencrypt_email="${LETSENCRYPT_EMAIL:-}"
    if [[ (! -f "${org_certificate}" || ! -f "${st_certificate}") \
        && -z "${letsencrypt_email}" ]]; then
        fail "set LETSENCRYPT_EMAIL to obtain missing TLS certificates"
    fi

    activate_config "${bootstrap_config}"
    nginx -t
    systemctl enable --now nginx
    systemctl reload nginx

    if [[ ! -f "${org_certificate}" ]]; then
        org_domains=(-d chainjump.org -d www.chainjump.org)
        if [[ "${docs_dns_ready}" == true ]]; then
            org_domains+=(-d docs.chainjump.org)
        fi
        certbot certonly --webroot --webroot-path "${acme_webroot}" \
            --non-interactive --agree-tos --email "${letsencrypt_email}" \
            --cert-name chainjump.org "${org_domains[@]}"
    fi

    if [[ ! -f "${st_certificate}" ]]; then
        certbot certonly --webroot --webroot-path "${acme_webroot}" \
            --non-interactive --agree-tos --email "${letsencrypt_email}" \
            --cert-name chainjump.st \
            -d chainjump.st -d www.chainjump.st
    fi
fi

# The production HTTP vhost already serves ACME challenges for the docs name.
# Expand an existing certificate without first replacing the live HTTPS config,
# so a transient DNS or CA failure cannot take the apex site offline.
if [[ "${docs_dns_ready}" == true ]] \
    && ! certificate_has_host "${org_certificate}" docs.chainjump.org; then
    certbot certonly --webroot --webroot-path "${acme_webroot}" \
        --non-interactive --agree-tos --expand \
        --cert-name chainjump.org \
        -d chainjump.org -d www.chainjump.org -d docs.chainjump.org
fi

[[ -f "${org_certificate}" ]] || fail "chainjump.org TLS certificate is missing"
[[ -f "${st_certificate}" ]] || fail "chainjump.st TLS certificate is missing"
if [[ "${docs_dns_ready}" == true ]]; then
    certificate_has_host "${org_certificate}" docs.chainjump.org \
        || fail "chainjump.org TLS certificate does not cover docs.chainjump.org"
fi

install -d -m 0755 /etc/tor/torrc.d
install -m 0644 "${deploy_root}/deploy/tor/chainjump.conf" /etc/tor/torrc.d/chainjump.conf
if ! grep -Fxq '%include /etc/tor/torrc.d/chainjump.conf' /etc/tor/torrc; then
    printf '\n%%include /etc/tor/torrc.d/chainjump.conf\n' >> /etc/tor/torrc
fi
runuser -u debian-tor -- tor --verify-config -f /etc/tor/torrc
systemctl enable --now tor.service
systemctl reload-or-restart tor@default.service
systemctl is-active --quiet tor@default.service || fail "Tor did not remain active"

activate_config "${production_config}"

nginx -t
systemctl enable --now nginx
systemctl reload nginx
# Publish only after the read API and its routes are available. Delay updates
# and removals so newly referenced assets arrive before old assets disappear.
install -d -o root -g root -m 0755 "${deploy_root}/dist" "${deploy_root}/build"
rsync --archive --delete-delay --delay-updates --chown=root:root "${staging_root}/dist/" "${deploy_root}/dist/"
rsync --archive --delete-delay --delay-updates --chown=root:root "${staging_root}/build/" "${deploy_root}/build/"

# Retire the previous website feed after the Kraken cache and the new UI are live.
if [[ -f /etc/systemd/system/chainjump-kucoin-cache.service ]]; then
    systemctl disable --now chainjump-kucoin-cache.service
    rm -f -- /etc/systemd/system/chainjump-kucoin-cache.service
    systemctl daemon-reload
fi
rm -f -- /var/cache/chainjump/kucoin-quote.json

# Directory hooks also apply to certificates obtained before this deployment;
# certonly/webroot does not install Nginx's automatic renewal integration.
install -d -o root -g root -m 0755 "${renewal_hook_directory}"
install -o root -g root -m 0755 "${renewal_hook_source}" "${renewal_hook_target}"
systemctl enable --now certbot.timer

echo "Deployed the Chainjump app and documentation from ${source_root}."
if [[ "${docs_dns_ready}" != true ]]; then
    echo "Warning: docs.chainjump.org does not resolve to the chainjump.org origin; its TLS certificate was not requested." >&2
fi
