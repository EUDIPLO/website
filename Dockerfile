# eudiplo.dev as a static site served by nginx (unprivileged, port 8080).
#
# Build the site first, the image only copies dist/:
#   npm ci && npm run build      (needs an EUDIPLO checkout, see README)
#   docker build -t eudiplo-website .
#   docker run --rm -p 8080:8080 eudiplo-website
#
# TLS is left to the reverse proxy on the server.
# Tag and digest: the digest pins the image (OpenSSF Scorecard), the tag lets
# Dependabot find newer versions (so Sonar's docker:S8431 is accepted here).
FROM docker.io/nginxinc/nginx-unprivileged:1.30.4-alpine@sha256:adf5042a17f4ecdd200c595fa9ffd1be37efb18f89a830bd1a00e4ab4d59d42c

LABEL org.opencontainers.image.source="https://github.com/EUDIPLO/website" \
      org.opencontainers.image.description="eudiplo.dev: the EUDIPLO website and blog" \
      org.opencontainers.image.licenses="Apache-2.0"

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY dist/ /usr/share/nginx/html/

# The base image already runs as nginx (uid 101); stated here so it is explicit.
USER 101

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
