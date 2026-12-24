---
title: "Automate everything: the EUDIPLO CLI and SDK"
description: Stop clicking and stop hand-writing HTTP calls. How the eudiplo CLI keeps tenants in Git and checks every change, and how @eudiplo/sdk-core issues and verifies from your backend.
date: 2026-12-10
tags: [deep-dive, cli, sdk, automation]
image:
  src: cli-and-sdk.webp
  alt: "Illustration: A terminal window and a puzzle-piece building block, both connected by arrows to a server, while Diplo watches from the right."
draft: true
---

Picture a sports club, Northwind Athletics, that hands out digital membership cards to its members' EUDI Wallets and checks them at the gym door. It runs EUDIPLO three times: on a laptop for development, on a staging server and in production.

On Monday, someone renames the card from "Membership" to "Membership card" in the Web Client on staging. It looks good, so on Thursday they do the same in production. Or they mean to. Two weeks later a member's wallet shows the old name, and nobody can say which instance has which setting, who changed it, or when.

Meanwhile the club's app team wants a QR code on the member portal that starts a check. They read the API reference, write a token request, a POST with a JSON body, a polling loop, and a retry when the token expires. Then they write it again for the second app.

Both teams have the same problem: work that a computer should do is done by hand. This post shows the two tools EUDIPLO has for it. The **CLI** is for the people who run EUDIPLO. The **SDK** is for the people who build on it.

[![Two teams and one EUDIPLO. The operations team uses the eudiplo CLI: it runs and checks the deployment, and it keeps the tenant configuration as files in Git. The app team's backend uses @eudiplo/sdk-core to create offers and requests through the management API. Wallets talk to the public protocol endpoints and never see either tool.](/blog/cli-and-sdk/1-two-teams.svg)](/blog/cli-and-sdk/1-two-teams.svg)

## Why clicking and hand-written scripts fall short

**Clicking through the Web Client on every instance.** It is the fastest way to try something once. It is the slowest way to do the same thing three times. Each instance drifts a little from the others, there is no review before a change goes live, and the only record is the audit log of each instance.

[![Configuration drift. A person changes the credential name on staging and forgets production. Development still shows "Membership", staging shows "Membership card", production shows "Membership". With a tenant folder in Git, one file is applied to all three instances and all three show the same name.](/blog/cli-and-sdk/2-drift.svg)](/blog/cli-and-sdk/2-drift.svg)

**Writing `curl` scripts against the API.** Better: the change is now written down. But the script only knows how to *send* a change. It cannot tell you what the change will do before you run it, or that a field name is misspelled until the server answers `400`. It needs a token, so a secret ends up in the script or in the CI logs. And if the script fails halfway, half the change is applied.

**Hand-written HTTP in the application.** It works, but every team rewrites the same parts: fetching a token and renewing it before it expires after 24 hours, building the request body, polling the session until the wallet has answered, telling "still waiting" from "failed" from "expired". Nothing tells you at compile time that a request body is wrong.

What both teams want is the same idea in two shapes: **describe what you want once, let a tool check it, and let the tool do the calls.**

## The idea: desired state for operators, typed calls for developers

For operators, the idea is called *configuration as code*. Instead of changing an instance step by step, you write down the state you want, in files, and keep them in Git. A tool then does four things with them:

1. **Validate** the files without a running instance, so a mistake fails in CI and not in production.
2. **Plan**: ask the instance what applying the files would change, resource by resource.
3. **Apply exactly that plan**, and refuse if the instance changed in the meantime.
4. **Protect** what the files manage, so nobody overwrites it by hand.

For developers, the idea is a *client library*: a package that knows the API's shape, handles authentication, and offers one function per task, such as "create an offer" or "wait for this session".

## The EUDIPLO CLI

The `eudiplo` command runs and checks deployments and manages their configuration. Install it on Linux or macOS (Apple silicon) with the install script, or anywhere with Node.js through npm:

```bash
curl -fsSL https://eudiplo.dev/install.sh | bash
npm install -g @eudiplo/cli   # the alternative with Node.js
```

### Instances: one name per deployment

Every command acts on an **instance**: a registered deployment with a name, a target and its public API URL. The CLI knows three targets:

| Target       | Created by                                 | What the CLI can do with it                                  |
| ------------ | ------------------------------------------ | ------------------------------------------------------------ |
| `compose`    | `eudiplo demo`, `eudiplo init`             | start, stop, logs, restart, pull and upgrade the images       |
| `kubernetes` | `eudiplo instance add --target kubernetes` | `ps`, `logs`, `restart`; it never applies manifests          |
| `external`   | `eudiplo instance add` (the default)       | no lifecycle commands                                        |

`doctor`, `status`, `open` and the `config` commands work for every target. You switch between instances by name instead of by URL:

```bash
eudiplo instance ls                  # list, the default is marked
eudiplo instance use production      # make it the default
eudiplo doctor --instance staging    # or pick one per command
```

The instance file holds no secrets. Commands that call the management API read their credentials from the environment: `EUDIPLO_CLIENT_ID` and `EUDIPLO_CLIENT_SECRET` for `doctor`, a ready token in `EUDIPLO_TOKEN` (or `--token`) for the others, such as `config plan`. The commands that export, plan and import a configuration need a token of that tenant with the role `tenant:admin`.

### Demo or init

Two commands create a local Compose deployment:

- `eudiplo demo` starts a throwaway demo with a demo tenant. It binds to `127.0.0.1` and you sign in with `root` / `root`.
- `eudiplo init` creates a deployment you keep. It generates a client secret, writes `.eudiplo.env` with owner-only permissions, `eudiplo.compose.yaml`, and a `config/` folder that the backend imports on start.

`init` asks for its settings, and in a script you pass them as flags:

```bash
eudiplo init eudiplo-northwind --instance northwind --preset minimal \
  --no-demo-tenant --client --yes --start
```

Both use ports 3000 and 4200, so stop the demo with `eudiplo down` before you run `init`.

### Tenants as folders

This is where the drift from the opening goes away. A tenant becomes a folder of JSON files next to the deployment:

```bash
eudiplo config tenant create membership-files --instance northwind --name "Membership Files"
eudiplo config editor setup   # JSON schemas for VS Code, so it completes while you type
```

The first command creates `config/membership-files/` with `info.json` and one empty folder per resource type. You add files for what the tenant needs: a client, a key chain, the issuer settings, a credential type. Each file is a document with a `$schema`, a `metadata.generation` and a `spec`. The credential type from the docs' cookbook looks like this:

```json
{
  "$schema": "https://eudiplo.dev/schemas/v12/CredentialConfigFile.schema.json",
  "metadata": { "generation": 1 },
  "spec": {
    "id": "membership",
    "description": "Membership credential",
    "config": {
      "format": "dc+sd-jwt",
      "display": [{ "name": "Membership", "locale": "en" }]
    },
    "vct": "urn:example:membership:1",
    "keyBinding": true,
    "keyChainId": "membership-signing",
    "fields": [
      { "path": ["name"], "type": "string", "mandatory": true, "disclosable": true },
      { "path": ["member_id"], "type": "string", "mandatory": true, "disclosable": true }
    ]
  }
}
```

The `v12` in `$schema` is the format version, here the one EUDIPLO 11.3 writes. Credential files in an older version still import.

Two things keep secrets and keys out of Git:

- **Secret references.** A client's secret is written as `"${env:EUDIPLO_MEMBERSHIP_FILES__ADMIN_SECRET}"`. The backend reads the variable from its own environment when it applies the file and stores only its hash. A tenant may only name variables with its own prefix, so one tenant cannot read another's.
- **Generated keys.** A key chain with `"keySource": { "type": "regenerate", ... }` makes EUDIPLO create the key on the first import. The private key never appears in a file, and every instance gets its own key. Restarts keep it, but a later change to that file creates a new one.

Check the folder, and have the backend apply it on every start:

```bash
eudiplo config tenant validate membership-files --instance northwind
```

`eudiplo init` sets `CONFIG_IMPORT_MODE=create`, which only creates what is missing. Change it to `upsert` in `.eudiplo.env` and run `eudiplo up --instance northwind`. From then on, a changed file and `eudiplo restart --instance northwind --service eudiplo` update the tenant.

A resource that a file manages is locked. The Web Client shows **Managed by a configuration bundle** and disables editing, and the API refuses changes with `409 Conflict`. Monday's rename on staging can no longer happen behind the files' back.

### Moving a tenant between instances: export, plan, import

Not every tenant starts as a folder. Maybe Northwind built theirs in the Web Client first. The CLI exports it, either as a bundle file or as a folder you can commit:

```bash
eudiplo config export --instance production --output northwind.zip
eudiplo config export --instance production --output ./config/northwind/   # a trailing slash writes a folder
```

The export never contains secrets or private keys held in the database. It replaces secrets with secret references and private keys with `keySource: { "type": "required" }`, and lists both as requirements, so you supply them on the target instance or let the import generate them.

To bring the bundle to another instance, you never import blindly. You ask for a plan first, read it, and import exactly that plan:

```bash
eudiplo config plan northwind.zip --instance staging --mode upsert --diff --output plan.json
eudiplo config import northwind.zip --instance staging --mode upsert --plan plan.json
```

[![The configuration pipeline. A tenant folder in Git goes through config validate and config upgrade --check in CI, without secrets. config plan asks the instance what would change and lists each resource as create, update, unchanged, skip, delete or blocked. config import applies exactly that plan; if anything changed since the plan, it fails with CONFIG_PLAN_STALE before writing anything.](/blog/cli-and-sdk/3-pipeline.svg)](/blog/cli-and-sdk/3-pipeline.svg)

The plan lists every resource as `create`, `update`, `unchanged`, `skip`, `delete` or `blocked`, with its field changes and secrets redacted. A `blocked` item, for example a missing secret or a reference to something that doesn't exist, has to be fixed before anything can be applied. The import sends the plan's fingerprint: if the bundle, the mode or the instance changed since you planned, it fails with `CONFIG_PLAN_STALE` before it writes anything.

The `replace` mode also deletes what the same bundle created earlier and no longer contains. It needs its own plan and `--confirm-replace`.

### Gate every change in CI

The validator runs without an instance and without the real secrets, so it fits into any CI job. This is the GitHub Actions job from the docs:

```yaml
name: EUDIPLO configuration
on: [push, pull_request]
jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npx @eudiplo/cli@11 config validate tenants ./config
      - run: npx @eudiplo/cli@11 config upgrade ./config --check
```

Use the CLI major version that matches your backend. The second step fails when a file is in an older format version and needs `config upgrade`. `@11` always takes the newest 11.x CLI, which may know a newer format version than your instance. Upgrade the files only once the instance runs that release too, because an older backend refuses them.

Validation covers what a schema can express. The backend runs a few checks on top, such as whether a presentation's registration certificate covers the query (more on those certificates in [Trust, explained](/blog/trust-explained/)), so an import can still fail on a folder that passed. That is what the plan is for.

### Check the whole deployment

`doctor` is the one command to run after every change:

```bash
export EUDIPLO_CLIENT_ID=membership-files-admin EUDIPLO_CLIENT_SECRET='<secret>'
eudiplo doctor --instance production --strict
```

It checks the public URL for HTTPS, reachability, `/health`, the TLS certificate's expiry, authentication, whether the CLI and backend versions fit together, the KMS providers and the Web Client, plus the containers for Compose or the workloads and permissions for Kubernetes. Each check reports `PASS`, `WARN`, `FAIL` or `SKIP`. The exit code is 1 when a check failed, and `--strict` fails on warnings too, which makes it a good last step in a deployment pipeline. `--all` checks every registered instance.

Two more commands belong in an operator's toolbox: `eudiplo upgrade --image-tag <release>` moves a Compose instance to a new release (it shows old and new tags and links the upgrade guides first), and `eudiplo export --all` writes all of a tenant's data into one archive with a manifest of SHA-256 digests, for an exit or an audit.

## The TypeScript SDK

Now the app team. `@eudiplo/sdk-core` is the TypeScript client for the management API. It runs in Node.js 20+ and in browsers.

```bash
npm install @eudiplo/sdk-core
```

### Give the backend only what it needs

Before writing code, create an API client for the backend that can do nothing else. A backend that only creates offers and requests needs only `issuance:offer` and `presentation:request`, and can be limited to the configurations it uses:

```json
{
  "clientId": "membership-backend",
  "description": "Backend integration from the cookbook",
  "roles": ["issuance:offer", "presentation:request"],
  "allowedIssuanceConfigs": ["membership"],
  "allowedPresentationConfigs": ["membership-check"]
}
```

A request for any other configuration gets `403`. If the client's secret leaks, the damage stays small.

### Verify and issue in a few lines

`EudiploClient` covers the common flows. It fetches the token from `/api/oauth2/token` and renews it itself:

```js
import { EudiploClient } from '@eudiplo/sdk-core';

const client = new EudiploClient({
  baseUrl: process.env.EUDIPLO,
  clientId: 'membership-backend',
  clientSecret: process.env.BACKEND_SECRET,
});

const request = await client.createPresentationRequest({ configId: 'membership-check' });
console.log('Show as QR code:', request.crossDeviceUri);

try {
  const session = await client.waitForSession(request.sessionId);
  console.log(JSON.stringify(session.credentials));
} catch {
  const session = await client.getSession(request.sessionId);
  console.log('not verified:', session.status, session.failureCode ?? session.errorReason);
}

const offer = await client.createIssuanceOffer({
  credentialConfigurationIds: ['membership'],
  claims: { membership: { name: 'Max', member_id: 'M-001' } },
});
console.log('Offer:', offer.uri, offer.sessionId);
```

[![What the SDK does for a presentation. The backend creates an EudiploClient, which fetches and renews the token. createPresentationRequest returns crossDeviceUri and sessionId; the page shows the URI as a QR code. The wallet presents to EUDIPLO. waitForSession polls the session every second for up to five minutes: on completed it returns the session with the disclosed credentials, on failed, expired or cancelled it throws.](/blog/cli-and-sdk/4-sdk-flow.svg)](/blog/cli-and-sdk/4-sdk-flow.svg)

`waitForSession` polls the session every second for up to five minutes. It returns when the session is `completed` and throws on `failed`, `expired` or `cancelled`, so the "declined in the wallet" case lands in the `catch`. Failed sessions never carry credentials.

For issuance, `waitForSession` waits for `completed`, which needs the wallet to send a notification. Check for `fetched` with `getSession` instead: that is the status once the wallet has the credential.

### When polling is not enough

Polling is the simplest way to wait for one session. For a page next to a QR code, `subscribeToSession()` follows the session's Server-Sent Events stream with the client's token:

```javascript
const subscription = await client.subscribeToSession(sessionId, {
    onStatusChange: ({ status }) => {
        if (["completed", "failed", "expired", "cancelled"].includes(status)) {
            // Read the result with GET /api/session/{id} and tell your page.
        }
    },
});
```

The first event carries the current status, so a late subscriber does not miss a result, and the stream ends after a final status. When your backend should hear about every presentation, not just the one it waits for, attach a webhook endpoint to the presentation configuration; EUDIPLO retries it, for 72 hours by default, until your receiver answers with `2xx`.

### Everything else, still typed

`EudiploClient` covers the common flows only. For every other endpoint, `@eudiplo/sdk-core/api` exports functions generated from the management OpenAPI specification, named after the controller method:

```typescript
import { client, sessionControllerGetSession } from "@eudiplo/sdk-core/api";

client.setConfig({
  baseUrl: "https://eudiplo.example.com",
  headers: { Authorization: `Bearer ${accessToken}` },
});

const { data: session } = await sessionControllerGetSession({
  path: { id: sessionId },
});
```

Three limits to know:

- **Keep the secret on the server.** The SDK runs in browsers, but `clientId` and `clientSecret` belong in your backend. Browser code talks to your backend, which calls EUDIPLO.
- **Built-in OAuth only.** `EudiploClient` gets its token from EUDIPLO's built-in OAuth 2.0 server. With an external OIDC provider such as Keycloak, get the token yourself and use the generated functions.
- **Not every option.** `createIssuanceOffer` has no options for `webhookEndpointId` or `offerLifetimeSeconds`. Use the REST call, or the generated function, for those.

## Takeaways

- Clicking does not scale past one instance, and plain `curl` scripts cannot tell you what a change will do before it happens.
- The `eudiplo` CLI names your deployments as instances and runs, upgrades and checks them, on Compose and Kubernetes alike.
- Tenants can live as JSON files in Git. Secrets stay as references to environment variables, and keys are generated on the instance.
- `config validate` runs in CI without secrets; `config plan` shows what an import would change, and `config import --plan` applies exactly that.
- Resources managed by files are locked against edits in the Web Client and the API.
- `@eudiplo/sdk-core` gives your backend typed calls: create an offer or a request, then wait for the session, with token handling built in.
- Give the backend its own client with only the roles and configurations it needs.

## Try it yourself

- Guide: [The EUDIPLO CLI](https://docs.eudiplo.dev/operate/cli)
- Cookbook: [Manage an instance with the CLI](https://docs.eudiplo.dev/cookbooks/manage-with-cli)
- Guide: [Configuration as code](https://docs.eudiplo.dev/operate/configuration-as-code)
- Cookbook: [Integrate EUDIPLO into your backend](https://docs.eudiplo.dev/cookbooks/integrate-backend)
- Reference: [API and `@eudiplo/sdk-core`](https://docs.eudiplo.dev/reference/api)
- Reference: [Receive results](https://docs.eudiplo.dev/presentation/receive-results)
