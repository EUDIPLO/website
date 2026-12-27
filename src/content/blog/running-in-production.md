---
title: "From `eudiplo demo` to production: what changes"
description: The demo runs on your laptop in one command. Production needs a public HTTPS URL, a real database, secrets you never lose, backups that don't undo revocations, a WAF and monitoring.
date: 2026-12-10
tags: [deep-dive, operations, deployment]
image:
  src: running-in-production.webp
  alt: "Illustration: A small laptop with an arrow to a large server rack that is guarded by a shield and watched by a heartbeat monitor. Diplo watches from the left."
draft: true
---

On Friday afternoon, the developer of the Brightwater Rowing Club runs `eudiplo demo` on a laptop. Two minutes later the web client is open, the demo tenant is set up, and the first credential offer shows its QR code on the screen. On Monday the board asks: "Great. When can members get their membership card?"

That is the moment this post is about. The demo is built to make the first try painless: one command, no decisions, predictable credentials. Every one of those shortcuts is a problem once real members and real wallets depend on the service. Here is what changes on the way from a laptop to production, why, and how EUDIPLO helps with each step.

## What the demo gives you, and why it stops there

`eudiplo demo` starts a Compose project on your machine with these settings:

- the backend at `http://localhost:3000` and the web client at `http://localhost:4200`, bound to `127.0.0.1`,
- a SQLite database file and uploaded files in a local folder,
- signing keys stored in that database,
- a randomly generated `MASTER_SECRET` in a file next to the project,
- the management client `root` with the secret `root`,
- a demo tenant with bundled demo keys.

The CLI even says so when it starts: "Demo mode - not for production." Each line above is fine on a laptop and wrong on a server.

[![Two columns. On the laptop: http://localhost, SQLite file, files in a local folder, MASTER_SECRET in a text file, client root/root and demo keys, nothing in front, nobody watching. In production: a public HTTPS URL with a public CA certificate, PostgreSQL with scheduled backups, S3 or a persistent volume, MASTER_SECRET in a secret manager and backed up, generated client secrets and your own keys in a KMS, a reverse proxy with WAF and rate limits, metrics, logs, alerts and eudiplo doctor.](/blog/running-in-production/1-laptop-vs-production.svg)](/blog/running-in-production/1-laptop-vs-production.svg)

## The obvious shortcut, and why it falls short

The tempting move is to copy the demo to a server, open port 3000 and call it done. Three things go wrong quickly.

**Wallets cannot reach it.** EUDIPLO writes `PUBLIC_URL` into every credential offer, every piece of metadata and every redirect. In the demo that is `http://localhost:3000`. A phone that scans the QR code tries to reach `localhost`, which is the phone itself. And even with the right host name, wallets require HTTPS with a certificate from a public CA. A self-signed certificate works with `curl -k`; wallets reject it.

**Everybody knows the keys to the door.** `root`/`root` is printed on the screen and written in the docs. The demo tenant's keys ship with the project, so anyone can sign a credential that looks like it came from you.

**The data has no safety net.** One database file, one secret in a text file, no backups. Lose the `MASTER_SECRET`, and the private keys and session data in the database can no longer be decrypted. Restore an old backup the wrong way, and members whose cards you revoked have valid cards again. More on that below.

None of this is hard to fix. It just has to be done on purpose, and EUDIPLO's docs collect it in one place: the [production checklist](https://docs.eudiplo.dev/operate/production-checklist). Let's walk through it.

## 1. A public HTTPS address

Wallets talk to your instance over the internet, from phones on mobile networks. So the backend needs a host name, a public certificate and a `PUBLIC_URL` that matches both:

```env
PUBLIC_URL=https://eudiplo.example.com
TLS_ENABLED=false
```

The usual setup is a reverse proxy in front that terminates TLS and forwards to the backend on plain HTTP. The backend does not read `X-Forwarded-*` headers; it builds every URL from `PUBLIC_URL`. A few rules for the proxy, all from the [TLS guide](https://docs.eudiplo.dev/operate/tls):

- **Serve the backend at the root of its host name.** Tenant IDs are path segments (`/issuers/<tenant>/…`), so the backend cannot live under a path prefix. Only the web client can.
- **Bind the backend to the loopback interface.** In Compose, `EUDIPLO_BIND_ADDRESS=127.0.0.1` makes the proxy the only way in.
- **Don't buffer server-sent events** from `/api/session/:id/events`, and allow request bodies up to 50 MB if you import configuration archives.
- **Send `Strict-Transport-Security` from the proxy, and no other security headers.** The backend sets the others, such as `Content-Security-Policy`, on every response itself; behind a proxy it leaves only this one to you.

With Caddy, the certificate is requested and renewed for you:

```text
eudiplo.example.com {
    reverse_proxy 127.0.0.1:3000
}

console.example.com {
    reverse_proxy 127.0.0.1:4200
}
```

The backend can also serve TLS itself (`TLS_ENABLED=true` with `TLS_CERT_PATH` and `TLS_KEY_PATH`). It fails closed when a file is missing, and it reads certificates only at startup, so you restart it after each renewal. A proxy is usually the easier choice.

## 2. Two doors on one host: what the WAF has to know

Your instance has two very different kinds of visitors, and both arrive at the same host name.

[![One host name, two surfaces. Wallets and users' browsers on mobile networks reach the protocol endpoints, such as /issuers/, /presentations/ and /.well-known/, from anywhere: no IP filters, no CAPTCHAs, high per-IP rate limits, path forwarded unchanged. Your backends, the web client and the CLI reach /api/* only from known networks, with a rate limit on the token endpoint. Behind the reverse proxy, the backend listens on 127.0.0.1:3000; PostgreSQL, object storage and Vault are not reachable from other hosts.](/blog/running-in-production/2-two-doors.svg)](/blog/running-in-production/2-two-doors.svg)

- **The management API (`/api/*`)** is for your own backends, the web client and the CLI. Restrict it to known networks: an IP allow list, a VPN or an identity-aware proxy. Apart from the token request itself and the Swagger UI, every call also needs a bearer token, so the network rule is a second layer. Match the prefix case-insensitively, because the backend routes `/API/session` like `/api/session`.
- **The protocol endpoints** (everything else) are for wallets. They must stay open to the internet.

EUDIPLO has no built-in rate limiting or IP filtering, so this layer does both. And it has to be gentle with wallets, as the [WAF guide](https://docs.eudiplo.dev/operate/waf) explains:

- **No browser challenges.** Wallets are HTTP clients. They can't solve a CAPTCHA or a JavaScript challenge; the request just fails.
- **Generous per-IP limits.** Many phones share one address on a mobile network.
- **Forward the path unchanged.** DPoP proofs sign the method and URL. Rewriting the path, changing its case or adding a trailing slash breaks token and credential requests.
- **Expect false positives.** Wallet messages are long base64url strings, which often contain `--`. Rules that look for SQL comments then block requests at random: the same wallet works once and gets a `403` the next time. The guide lists the OWASP CRS rule IDs that fire and the exclusions that fix them, plus the AWS WAF body size rule to override.

Run new WAF rules in detection mode first, then issue and present several times with every wallet you support. One successful run proves little when the failures are random.

## 3. A real database and storage that survives

The demo's SQLite file is fine for one backend process: tests, demos and small single-VM installations. For anything beyond that, and for every setup with more than one backend replica, use PostgreSQL:

```env
DB_TYPE=postgres
DB_HOST=postgres.internal
DB_PORT=5432
DB_USERNAME=eudiplo
DB_PASSWORD=<password>
DB_DATABASE=eudiplo
DB_SSL=true
```

Set `DB_SSL=true` when the database is not on the same host, and keep `DB_SSL_REJECT_UNAUTHORIZED` at its default `true`. The backend applies schema migrations when it starts. Migrations cannot be undone, so take a backup before every upgrade.

Uploaded files, such as logos and credential images, need a home that outlives the container: a persistent volume for local storage, or an S3-compatible bucket when several replicas run. Watch out for setups that look persistent and aren't. The Kubernetes `minimal` overlay mounts `/app/config` as an `emptyDir`, so its SQLite database is gone when the pod restarts.

## 4. Secrets you never lose

`MASTER_SECRET` is the most important value in your deployment. With the default `ENCRYPTION_KEY_SOURCE=env`, it derives the key that encrypts private keys and session data in the database. Generate it once, store it in a secret manager, back it up, and never change it while the data exists:

```bash
openssl rand -base64 32   # MASTER_SECRET
openssl rand -base64 24   # AUTH_CLIENT_SECRET, DB_PASSWORD, ...
```

If you prefer to keep the key out of the backend's environment, EUDIPLO can read it from Vault, AWS or Azure instead ([encryption keys](https://docs.eudiplo.dev/operate/encryption-keys)). One trap: the bundled Vault of the `full` preset runs in development mode and keeps everything in memory. Every restart of its container deletes what it holds. With the Compose files and the Kubernetes overlay that is the encryption key, and the backend won't start again until you write the saved copy back. With the CLI it is the signing keys created there, and those are gone for good. This Vault is for evaluation, not for production.

The rest of the secrets checklist, briefly:

- no `root`/`root`, no demo tenant, no bundled demo keys,
- `AUTH_CLIENT_SECRET` is random (with the built-in server, rotate it later with `POST /api/client/<id>/rotate-secret`),
- each application gets its own API client with only the roles it needs, usually `issuance:offer` and `presentation:request`,
- signing keys live in the KMS your security model requires,
- secrets in tenant config files are references, not literal values.

## 5. Backups, and what a restore does to revocations

Backups are where production differs most from "copy the database file". A restore needs every part together: the database, object storage, the encryption key, signing keys in a KMS, the configuration and the environment file.

The database holds a surprise. It contains the **status lists**, the published lists that tell verifiers whether a credential has been revoked. Restore Monday's backup on Wednesday, and every revocation from Tuesday is gone. A member whose card you revoked on Tuesday has a valid card again, both in the restored list and in the next token EUDIPLO publishes.

[![A timeline. Monday: database backup. Tuesday: the club revokes the card of member 4711. Wednesday: the database is restored. Top lane, restore everything: the status list is back at Monday, the revoked card is valid again. Bottom lane, keep the event register apart: the register still holds Tuesday's revocation, EUDIPLO reconciles the status lists at startup and the card is revoked again.](/blog/running-in-production/3-restore.svg)](/blog/running-in-production/3-restore.svg)

EUDIPLO's answer is the **event register**. It records every status change and is never pruned. When the backend starts, it compares each status list with the register and re-applies revocations and suspensions that the list is missing. It never reinstates anything: a change back to valid is reported for you to decide. That only works if **the register is not restored from the same backup**, so keep it apart:

```bash
# regularly, and right before a restore
eudiplo events export --output before-restore-<tenant>.jsonl
```

The export needs a token of the tenant with the `audit:read` role, in `EUDIPLO_TOKEN` or `--token`.

The [database guide](https://docs.eudiplo.dev/operate/database) has the full restore procedure. In short: export the register, stop every backend instance, save the `register_event` table, restore the backup, put the saved table back, start one instance and let it reconcile, then check each tenant (role `tenant:admin`):

```bash
eudiplo status-lists reconcile --dry-run --register-export before-restore-<tenant>.jsonl
```

Leave `STATUS_LIST_RECONCILE_ON_STARTUP` at its default `true`. Without an export taken before the restore, the changes after the backup are lost and must be repeated by hand. And test a restore on a separate instance before you need one.

## 6. Monitoring: someone has to notice

The demo has nobody watching. In production, someone should hear about errors before the members do.

The backend pushes metrics, traces and logs over OTLP/HTTP to an OpenTelemetry collector; there is no `/metrics` endpoint to scrape. The repository's `monitor/` folder has a ready-made stack with Prometheus, Tempo, Loki, Grafana and Alertmanager, a dashboard and alert rules, for example for a high error rate, slow responses, a memory leak, repeated restarts and a backend that is down. One detail matters: all alerts go to Alertmanager, but its bundled receiver has no integration. Add your email, Slack or webhook receiver, or the alerts fire into the void ([monitoring](https://docs.eudiplo.dev/operate/monitoring)). And the stack cleans up after itself: by default, metrics go after 200 hours or 10 GB, traces after 14 days and logs after 31 days. Change that in `monitor/.env` if you need them longer.

```env
OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4318
```

Add a functional check on top. `eudiplo doctor --strict` checks the whole deployment, for example a public URL without HTTPS or a TLS certificate close to expiry, and treats every warning as a failure. Run it after every change and on a schedule, with `EUDIPLO_CLIENT_ID` and `EUDIPLO_CLIENT_SECRET` set, since missing credentials are a warning too:

```bash
eudiplo doctor --instance production --strict
```

Two things monitoring won't remind you of: EUDIPLO does not renew access and registration certificates from your registrar, so put their expiry dates in your calendar. And the event register grows without limit, so plan database capacity for it.

## 7. Sizing: measure, don't guess

How big a server does the rowing club need? The honest answer is that EUDIPLO's docs name only a floor, a memory limit of at least 512 MiB for the backend container. Everything above it depends on your credentials, your keys and your traffic, so they give you a way to measure instead.

The k6 suite in [EUDIPLO/load-test](https://github.com/EUDIPLO/load-test) runs token requests, pre-authorized issuance, complete OID4VP presentations and status list downloads against a deployment. The `mixed` scenario runs them at the same time, competing for the same database and CPUs as in production, which makes it the one to use for a capacity figure. Seed sessions first, so slow queries show up as they would after months of use:

```bash
mkdir -p results   # must be writable for user 1000
docker run --rm \
  -e BASE_URL=https://eudiplo-test.example.com \
  -e TENANT_ID=load-test \
  -e CLIENT_ID=load-test-client \
  -e CLIENT_SECRET \
  -e CREDENTIAL_CONFIG_ID=membership-card \
  -e REQUEST_ID=membership-check \
  -e K6_PROFILE=load -e SEED_SESSIONS=20000 \
  -v "$PWD/results:/results" \
  ghcr.io/eudiplo/load-test:1 mixed
```

`CREDENTIAL_CONFIG_ID` and `REQUEST_ID` are the IDs of the credential and presentation configurations to test with. `-e CLIENT_SECRET` without a value passes on the variable exported in your shell, so the secret doesn't end up in the command.

Use a dedicated test environment: the scenarios create sessions and revoke credentials. Raise the load with the `stress` and `spike` profiles until latency grows and k6 reports dropped iterations; that is where your deployment saturates. The load tests also exercise your WAF with many real wallet requests, which is a good way to find the random false positives from section 2 ([load testing](https://docs.eudiplo.dev/operate/load-testing)).

## Where to run it: three deployment options

All three options run the same two images, `ghcr.io/eudiplo/eudiplo` and `ghcr.io/eudiplo/eudiplo-client`. They differ in what manages them.

[![Three cards. One VM with the CLI: eudiplo init, up, upgrade and doctor manage a Compose project; use it for one instance on one server. Compose without the CLI: docker compose with the files in deployment/docker-compose; use it when you keep your own Compose files. Kubernetes: kubectl apply -k with the overlays in deployment/k8s; bring your own database, object storage and secrets. Below: all three run the same images, and the bundled PostgreSQL, RustFS and Vault are single-instance development services.](/blog/running-in-production/4-deployment-options.svg)](/blog/running-in-production/4-deployment-options.svg)

**One VM with the CLI.** The simplest path for one instance on one server. `eudiplo init` with the `standard` preset writes a Compose project with the backend, the web client, PostgreSQL and RustFS object storage, generates the secrets into an owner-only `.eudiplo.env`, and pins the image version. Pick the CLI's own version (`eudiplo --version`) or a newer one:

```bash
eudiplo init ~/eudiplo --instance production --preset standard \
  --public-url https://eudiplo.example.com \
  --client-url https://console.example.com --image-tag 11.3.0
```

Add `EUDIPLO_BIND_ADDRESS=127.0.0.1`, start it with `eudiplo up`, put Caddy in front, and allow only ports 22, 80 and 443 in a firewall in front of the VM. Docker publishes container ports past host firewalls such as `ufw`, so the firewall has to sit outside the host. `eudiplo upgrade --image-tag …` handles upgrades later. The [production VM cookbook](https://docs.eudiplo.dev/cookbooks/production-vm) walks through every step.

**Compose without the CLI.** The same Compose file, managed with `docker compose` yourself. This fits when your Compose files already live in an infrastructure repository. You pick a profile (`--profile standard`), replace every placeholder secret in `.env`, and pin `EUDIPLO_IMAGE` and `EUDIPLO_CLIENT_IMAGE` to a release tag ([Compose without the CLI](https://docs.eudiplo.dev/operate/docker-compose)).

**Kubernetes.** Kustomize overlays in `deployment/k8s`. They are a starting point: for production, keep the base manifests and point EUDIPLO at a managed database, object store and secret store in your own overlay. Pin both images to the same version there; the base manifests carry a fixed tag that releases don't update. Several replicas can share one PostgreSQL database and one S3 bucket. Let one replica finish the migrations before you scale up, and allow for the status list reconciliation in your startup and readiness probe timeouts ([Kubernetes](https://docs.eudiplo.dev/operate/kubernetes)).

Whichever you pick, the bundled PostgreSQL, RustFS and Vault services are single-instance development services. For production, use services with persistent storage and backups of their own.

## Takeaways

- The demo trades safety for speed on purpose: localhost, SQLite, `root`/`root` and demo keys. None of it belongs on a server.
- Wallets need a public HTTPS URL with a public certificate, and `PUBLIC_URL` must match it, because EUDIPLO writes it into every offer.
- One host name has two surfaces: keep `/api/*` to known networks, keep wallet endpoints open, and tune the WAF so it doesn't block wallets at random.
- `MASTER_SECRET` encrypts your keys. Store it, back it up and never change it.
- A database restore rolls back revocations. Export the event register and keep it apart, and EUDIPLO re-applies them at startup.
- Monitoring, `eudiplo doctor --strict` and a load test on your own setup tell you whether it works and how much it can take.
- One VM with the CLI, Compose or Kubernetes all run the same images; pick by what you already operate.

## Try it yourself

- Checklist: [Production checklist](https://docs.eudiplo.dev/operate/production-checklist)
- Cookbook: [Production on one VM](https://docs.eudiplo.dev/cookbooks/production-vm)
- Overview: [Operate EUDIPLO](https://docs.eudiplo.dev/operate/), with presets and deployment options
- Restore without losing revocations: [Database](https://docs.eudiplo.dev/operate/database)
- Wallet-friendly firewall rules: [Web application firewall](https://docs.eudiplo.dev/operate/waf)
- Capacity: [Load testing](https://docs.eudiplo.dev/operate/load-testing)
