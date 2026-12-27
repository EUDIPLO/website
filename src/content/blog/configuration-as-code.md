---
title: "Configuration as code: keep your wallet setup in Git"
description: Clicking a credential setup together works once. Then you need it on staging and production too. How EUDIPLO keeps a tenant in Git, with a reviewed plan before every change.
date: 2026-12-10
tags: [deep-dive, configuration-as-code, operations]
image:
  src: configuration-as-code.webp
  alt: "Illustration: A file marked with a version-control branch symbol, with arrows to three identical servers that each show a green check mark. Diplo watches from the left."
draft: true
---

Kestrel Insurance wants to put its insurance card into the EUDI Wallet. A small team sets it up on a test instance of EUDIPLO. In the Web Client they create a credential type for the card, a signing key, a trust list of the issuers they accept, a webhook to their CRM and an API client for the customer portal. After two weeks of trying, the card works on a test phone.

Now the same setup has to go to staging, and then to production. Someone opens the Web Client on staging and clicks it together again, with the test instance in the other browser tab. Production follows a week later. One claim name gets a typo. The webhook still points to the test CRM. On Friday a colleague "quickly" changes the card's display name in production. On Monday nobody knows what changed, who changed it, or what the setup looked like before.

This post is about that problem: a wallet setup that has to exist several times, stay the same, and change only in ways someone has looked at. At the end we show how EUDIPLO keeps a tenant's configuration in Git.

## The problem: a setup that only exists in a database

What you click together in a UI ends up in a database. The database knows the current state, but not:

- **why** a value is what it is, or who set it,
- **how** it differs from the same setup on another instance,
- **what** it looked like yesterday, before the mistake.

[![Three EUDIPLO instances, test, staging and production, each set up by hand. The display name, a claim name and the webhook URL differ between them, and nobody can say which one is right or what changed last.](/blog/configuration-as-code/1-drift.svg)](/blog/configuration-as-code/1-drift.svg)

The longer this runs, the further the instances drift apart. Each one is a little different, and nobody can say which differences are wanted. A test on staging then tells you less and less about production.

## Three obvious answers, and why they fall short

**A. Write it down and click carefully.** A checklist in the wiki helps, but people still type. The checklist also goes out of date the first time someone changes production and forgets the wiki. And it can't tell you what *is* configured, only what *should* be.

**B. Copy the database.** Dump production, load it into staging. Now staging has production's client secrets and signing keys, so a leak on the weaker instance is a leak of production. It also gets the sessions and personal data of real customers. And it only works in one direction: you can't review a database dump in a pull request.

**C. Script the API calls.** A script that creates the credential type, the key, the trust list and so on can be kept in Git. But a script describes *steps*, not the *result*. Run it twice and the second run fails or creates duplicates. Run it against an instance someone changed by hand and you don't know what it will do until it is done.

What we want is a description of the **result** that lives in Git, can be compared with what an instance has right now, and is applied only after someone has seen the difference.

## The idea: describe the result, preview the change, then apply

Configuration as code turns the setup into files:

1. **Files describe the desired state.** One file per credential type, key chain, trust list, client and so on. Not "create X", but "X looks like this".
2. **Git keeps the history.** Every change is a commit with an author and a reason. A pull request is where a colleague reviews it.
3. **A plan shows the difference.** Before anything is written, the tool compares the files with the instance and lists what it would create, change or delete.
4. **Apply exactly what was reviewed.** If the instance changed between plan and apply, the apply stops.
5. **Going back is a change like any other.** Revert the commit, plan, review, apply.

One question needs a clear answer before this works: what belongs in the files at all? A setup has values that are the same everywhere (claim names, display names, which issuers you trust) and values that must differ, or must never be in Git (client secrets, private keys, API keys of your CRM).

## Portable and not portable

[![What travels in the files and what stays on each instance. Credential types, issuance and presentation configurations, trust lists, clients and webhooks travel as documents. Secrets travel only as references, and each instance supplies the value from its environment or Vault. Private keys don't travel: each instance supplies, regenerates or references its own. Sessions and status values are never exported.](/blog/configuration-as-code/2-portable.svg)](/blog/configuration-as-code/2-portable.svg)

- **Configuration** travels: credential, issuance and presentation configurations, trust lists, key chain settings, clients, webhook endpoints and the tenant settings.
- **Secrets** travel only as a **reference**, a name such as `${env:EUDIPLO_KESTREL__CLIENT_PORTAL_SECRET}`. Each instance has its own value in its environment or in Vault. The file in Git says *which* secret is meant, never *what* it is.
- **Private keys** don't travel. The file keeps the public key and says that a private key is required. Each instance supplies its own, generates a new one, or points to a key in a KMS.
- **Runtime data** stays where it is: sessions, status values of issued credentials and caches are not configuration.

That split is what makes it safe to keep the files in Git, and to let a colleague review them.

## Configuration as code in EUDIPLO

EUDIPLO keeps the configuration of each [tenant](https://docs.eudiplo.dev/operate/tenants-and-access) as JSON documents. The same documents are read by the startup import, the bundle API, the CLI and the Web Client, so you can start in the Web Client and move to files later.

### A tenant folder

A tenant's configuration in Git is a **tenant folder**: one folder named after the tenant, with one file per resource.

```text
kestrel/
├── info.json                  tenant settings
├── key-chain-defaults.json
├── clients/portal.json
├── key-chains/signing.json
├── webhook-endpoints/crm.json
├── trust-lists/pid-issuers.json
├── issuance/
│   ├── issuance.json
│   └── credentials/insurance-card.json
├── presentation/proof-of-insurance.json
└── images/logo.png
```

Every file is a document with the same three parts:

```json
{
  "$schema": "https://eudiplo.dev/schemas/v6/PresentationConfigFile.schema.json",
  "metadata": { "generation": 3 },
  "spec": { "id": "proof-of-insurance", "…": "…" }
}
```

`$schema` names the resource type and its format version, `spec` holds the configuration, and `metadata.generation` counts versions (more on that below). File names don't matter; the ID comes from `spec`.

You don't have to write the folder by hand. Export a tenant that you already set up in the Web Client:

```bash
eudiplo config export --instance test --output ./config/kestrel/
```

The trailing slash makes it a folder; without it you get a bundle file, a ZIP with the same documents and a `manifest.json` of SHA-256 checksums. Keys are sorted and indented the same way each time, so exporting again shows only real changes in `git diff`. Exporting, planning and importing need an access token of the tenant with the role `tenant:admin`, which the CLI reads from `EUDIPLO_TOKEN`.

### Secrets become references

The export never contains a secret or a database-held private key. It replaces each one and tells you what to supply:

```text
2 value(s) to supply before this folder can be imported:
  clients/portal.json /spec/secret: ${env:EUDIPLO_KESTREL__CLIENT_PORTAL_SECRET} (CLIENT_SECRET_REQUIRED)
  key-chains/signing.json /spec/keySource: private key (PRIVATE_KEY_REQUIRED)
```

A **secret reference** like `${env:EUDIPLO_KESTREL__CLIENT_PORTAL_SECRET}` is read on the instance, from its environment or, as `${vault:…}`, from Vault. Variables that start with `EUDIPLO_KESTREL__` belong to the tenant `kestrel` and need no further setup; one tenant can never name another tenant's variables. A client stores only the hash of its secret. Fields whose value EUDIPLO sends to another server, such as the API key of a webhook, go through a [secret of the tenant](https://docs.eudiplo.dev/operate/secrets), which also limits the addresses the value may be sent to.

A key chain keeps its public key and marks the private key as required:

```json
"keySource": { "type": "required", "publicJwk": { "…": "…" } }
```

On each target you choose: give the key as `private-jwk` (its `d` can itself be a reference to one of the tenant's keys), use `{ "type": "regenerate" }` for new key material, or point to a key in an external KMS with `external-reference`. A test instance can simply regenerate; production keeps its own keys and never sees the others'.

Values that are not secret but differ per instance, such as the CRM's address, can be placeholders, for example `"url": "${EUDIPLO_KESTREL__CRM_URL}/hooks"`. The startup import fills them in from the backend's environment. The CLI fills in only the variables you name with `--allow-env`, so a change to the folder can't copy an unrelated variable out of your CI runner.

### Plan, then import

Two commands apply a folder (or a bundle) to an instance:

```bash
eudiplo config plan ./config/kestrel --instance staging --mode upsert \
  --allow-env EUDIPLO_KESTREL__CRM_URL --diff --output plan.json
eudiplo config import ./config/kestrel --instance staging --mode upsert \
  --allow-env EUDIPLO_KESTREL__CRM_URL --plan plan.json
```

[![The plan compares the folder with the instance and lists each resource as create, update with its field changes, unchanged, delete or blocked. A blocked item blocks the whole plan. The import sends the plan's fingerprint; if the folder, the mode or the instance changed in between, it stops with CONFIG_PLAN_STALE before writing anything.](/blog/configuration-as-code/3-plan.svg)](/blog/configuration-as-code/3-plan.svg)

The **plan** is computed by the instance itself. It lists every resource as `create`, `update`, `unchanged`, `skip`, `delete` or `blocked`, and for an update each changed field with its old and new value. Secrets are redacted.

A **blocked** item stops the whole plan. That is where EUDIPLO catches mistakes before a wallet does: a missing secret or key, a reference to a resource that doesn't exist, a client ID another tenant already uses, a trust list that a configuration still needs, or a registration certificate that doesn't cover the presentation's query. (The [trust overview](/blog/trust-explained/) explains the checks on registration certificates.)

The **import** applies exactly the plan you reviewed. It sends the plan's fingerprint, and if the folder, the mode or the instance changed since the plan, it fails with `CONFIG_PLAN_STALE` before it writes anything.

The mode decides what happens to resources the folder doesn't mention:

| Mode | Existing resource | Resource not in the folder |
| --- | --- | --- |
| `create` | left alone | kept |
| `upsert` | updated | kept |
| `replace` | updated | deleted, if this folder created it |

`replace` needs its own plan and `--confirm-replace` on import. It never deletes what another source created, so a setup made in the Web Client survives a `replace` from Git.

The Web Client offers the same under **Settings > Config Portability**: **Plan and validate** shows each changed field before and after, and **Apply bundle** applies that plan.

### Nobody edits behind Git's back

A resource written by an import becomes **file-managed**. The API and the Web Client then refuse to change it with `409 Conflict`, and the Web Client shows a lock on its pages. So the Friday change in production can't happen by accident: the files stay the truth.

[![A file-managed resource: an edit in the Web Client is refused with 409. To edit it by hand, detach it; it becomes detached and the import skips it. Reattach to return to the version in the folder.](/blog/configuration-as-code/4-ownership.svg)](/blog/configuration-as-code/4-ownership.svg)

When you really need a hand edit, for example during an incident, **detach** the resource first:

```bash
curl -X POST "$EUDIPLO_URL/api/config-bundles/resources/CredentialConfig/insurance-card/detach" \
  -H "Authorization: Bearer $EUDIPLO_TOKEN"
```

A detached resource can be edited, and imports from the same folder skip it with a warning instead of overwriting it. It stays detached until you **reattach** it, which applies the version in the folder and locks the resource again. So if the hand edit should stay, copy it into Git first, then reattach. Reattaching reads the folder that the backend itself mounts (`CONFIG_FOLDER`, see below), so it doesn't work for a tenant you import only with the CLI. Detach and reattach are recorded in the tenant's audit log.

Resources that were never imported have a safety net too. Every change through the API or the Web Client raises the stored `generation`, and a file with a lower one is skipped or blocked as `STALE_GENERATION` instead of silently undoing the hand edit.

### Two ways to apply: CLI or startup import

The CLI applies a folder to a running instance, as above. Alternatively, the backend reads tenant folders itself when it starts:

```env
CONFIG_FOLDER=/app/config
CONFIG_IMPORT_MODE=upsert
```

`create` only adds what is missing, `upsert` also updates, and `replace` also deletes what the folder created earlier and no longer contains. A restart applies changed files. This suits a deployment where the Git checkout *is* the mounted config folder. Pick one of the two ways per tenant; mixing them makes each take over the resources the other wrote.

### Check every change in CI

The CLI validates tenant folders against the same schemas as the backend, without a running instance. That is enough for a gate on every pull request:

```yaml
jobs:
  validate:
    runs-on: ubuntu-latest
    env:
      EUDIPLO_KESTREL__CRM_URL: https://crm.example   # a dummy value per ${VAR} placeholder
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npx @eudiplo/cli@11 config validate tenants ./config
      - run: npx @eudiplo/cli@11 config upgrade ./config --check
```

The first step fails on an invalid document and names the file and the JSON path of the value. The second fails when a file is in an older format and should be upgraded with `eudiplo config upgrade`. `@11` takes the newest 11.x CLI, so upgrade the files only once your instances run that release too: an older backend refuses newer formats. The real secrets stay on the instances; CI only needs dummy values for placeholders. A few checks need the instance, such as the check of a registration certificate, so the plan can still block a folder that passed validation.

### The whole workflow

[![A Git workflow for a tenant folder: a change in a pull request, validated in CI, planned against staging, reviewed, imported to staging, then planned and imported to production. A mistake is reverted with a new commit that goes the same way.](/blog/configuration-as-code/5-workflow.svg)](/blog/configuration-as-code/5-workflow.svg)

Put together, a change to Kestrel's insurance card goes like this:

1. Edit `issuance/credentials/insurance-card.json` on a branch and open a pull request.
2. CI validates the folder.
3. Run `eudiplo config plan` against staging and attach the plan to the pull request. The reviewer sees the field changes, not just the file diff.
4. Merge, import the reviewed plan to staging, test.
5. Plan against production, review, import.

And after a mistake: `git revert` the commit, and the revert goes the same way. The plan shows exactly what going back will change.

One honest limit: an import is not a single transaction. If a step fails, the import stops with `CONFIG_APPLY_FAILED` and a report of which resources were applied, which one failed and which didn't start. Completed steps stay applied. Fix the cause and plan again; `eudiplo config operations` shows the report later.

### Not to be confused with a tenant export

`eudiplo export --all` writes something else: an archive of a tenant's *data*, with sessions, evidence, status lists and the audit log, for an exit, a hand-over or an audit. Its `configuration.json` is the same bundle as above, but the archive as a whole is not meant for Git. For moving a setup between instances, use `eudiplo config export`.

## Takeaways

- A setup that lives only in a database drifts between instances and has no history, no review and no way back.
- Copying databases copies secrets, keys and personal data; scripts describe steps, not the result.
- Configuration as code describes the result in files, shows a plan of the difference and applies only what was reviewed.
- In EUDIPLO a tenant is a folder of JSON documents. Secrets travel as references and private keys stay on each instance, so the folder is safe to keep in Git.
- `eudiplo config plan` lists every change and blocks broken setups; `eudiplo config import` applies exactly that plan, and stops before writing if anything changed since.
- File-managed resources can't be changed behind Git's back; detach them for a deliberate hand edit.

## Try it yourself

- Cookbook: [Manage an instance with the CLI](https://docs.eudiplo.dev/cookbooks/manage-with-cli) takes a tenant folder from creation to CI
- Guide: [Configuration as code](https://docs.eudiplo.dev/operate/configuration-as-code) and [Keep a tenant in Git](https://docs.eudiplo.dev/operate/tenant-folders-in-git)
- Reference: [Config bundle format](https://docs.eudiplo.dev/reference/config-bundle-format) and [Secret references](https://docs.eudiplo.dev/operate/secret-references)
