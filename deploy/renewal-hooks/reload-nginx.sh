#!/usr/bin/env bash

set -euo pipefail

# Certbot invokes deploy hooks only after successfully issuing/renewing a
# certificate. Do not reload this site's server for unrelated certificate jobs.
case "${RENEWED_LINEAGE:-}" in
    /etc/letsencrypt/live/chainjump.org|/etc/letsencrypt/live/chainjump.st)
        nginx -t
        systemctl reload nginx
        ;;
esac
