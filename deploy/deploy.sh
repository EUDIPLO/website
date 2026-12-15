#!/bin/sh
# Deploys one image of eudiplo.dev. Run by the deploy workflow over SSH as a
# forced command, so the only thing the workflow's key can do is this:
#
#   command="/opt/eudiplo-website/deploy.sh",restrict ssh-ed25519 AAAA... github-actions
#
# The tag comes in as the SSH command (SSH_ORIGINAL_COMMAND), for example
# production-12345678, or as the first argument when run by hand. Running it
# with an older tag rolls back. If the new container does not get healthy,
# the previous tag is started again.
set -eu
cd "$(dirname "$0")"

tag="${SSH_ORIGINAL_COMMAND:-${1:-}}"
if ! printf '%s' "$tag" | grep -Eqx 'production-[0-9]+'; then
  echo "Expected an image tag like production-<run id>, got '$tag'" >&2
  exit 2
fi

previous=""
if [ -f .env ]; then
  previous="$(sed -n 's/^WEBSITE_TAG=//p' .env)"
fi

WEBSITE_TAG="$tag" docker compose pull --quiet
printf 'WEBSITE_TAG=%s\n' "$tag" > .env
if docker compose up -d --wait --wait-timeout 60; then
  echo "eudiplo.dev now runs ghcr.io/eudiplo/website:$tag (was ${previous:-none})"
  docker image prune -af --filter "label=org.opencontainers.image.source=https://github.com/EUDIPLO/website" >/dev/null
  exit 0
fi

echo "ghcr.io/eudiplo/website:$tag did not get healthy" >&2
if [ -n "$previous" ]; then
  printf 'WEBSITE_TAG=%s\n' "$previous" > .env
  docker compose up -d --wait --wait-timeout 60 && echo "Rolled back to $previous" >&2
fi
exit 1
