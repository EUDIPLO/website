---
title: "One instance, many organisations: tenants in EUDIPLO"
description: How one EUDIPLO instance serves many issuers and verifiers, and what keeps each one's keys, data and configuration away from the others.
date: 2026-12-10
tags: [deep-dive, multi-tenancy, security]
image:
  src: multi-tenancy.webp
  alt: "Illustration: A single cabinet split into three separate drawers, each with its own colour, its own person and its own padlock, while Diplo looks on."
draft: true
---

The town of Lindenau wants to offer three credentials. The library wants a library card in the wallet. The swimming pools want a season pass. The citizen office wants to check a resident's identity before it hands out a parking permit.

Three departments, three use cases, one IT team. Does the IT team run three installations? And what about Kestrel IT, a company that runs credentials for forty towns and clubs? Forty installations?

This post is about how to share one installation without the departments, or the customers, getting in each other's way. In EUDIPLO the answer is called a **tenant**.

## The problem: sharing is cheap, but sharing is risky

Every issuer and every verifier needs the same machinery: a server with HTTPS, a database, signing keys, backups, monitoring and updates. For one use case that is fine. For three it is three times the work, and for forty it becomes a full-time job.

So you want to share. But the departments are not one organisation in the eyes of a wallet. The library card is signed by the library, and the season pass by the pools. A verifier who trusts the library must not, by accident, also accept a "library card" that the pool staff created. And the person who manages the pools' configuration should not be able to read who borrowed which book.

[![Three ways to run credentials for a library, the pools and the citizen office. Separate installations: three servers, three databases and three update cycles, so the cost grows with every use case. One shared setup without separation: one key and one database, so the pool staff can sign as the library and read the library's data. Tenants: one instance, but each department has its own keys, configuration, data and access.](/blog/multi-tenancy/1-three-options.svg)](/blog/multi-tenancy/1-three-options.svg)

There are two obvious approaches, and both fall short:

- **One installation per use case.** This keeps everyone apart, but every new use case means a new server, a new database, new monitoring and one more installation to update when a security fix comes out. The cost grows with every department or customer.
- **One shared installation, without separation.** All departments use the same configuration, the same keys and the same admin account. That is cheap, but now anyone with access can sign as anyone else, read everyone's sessions, and break the configuration of the others with one wrong change.

What we want is the cost of the second option with the separation of the first.

## The idea: one instance, separate tenants

A **tenant** is one issuer and/or verifier inside an installation. Think of an office building: the building has one entrance, one lift and one heating system, but every company has its own offices, its own keys and its own mailbox. The caretaker can hand out new offices, but has no key to the filing cabinets.

In EUDIPLO, each tenant has its own:

- **keys and certificates**, so the library signs as the library and nobody else does,
- **configuration**: what it issues, what it asks for, which trust lists it accepts,
- **sessions**: the offers it sent and the answers wallets gave it,
- **URLs** that wallets talk to,
- **API clients and roles**: who may do what for this tenant.

What the tenants share is the machinery: the server, the database, file storage, the login system and the operator who runs them.

[![One EUDIPLO instance. At the bottom, shared by everyone: the backend, the database, file storage, the login system and the encryption key for data at rest. On top, three tenants: the library, the pools and the citizen office. Each has its own key chains, configurations, trust lists, sessions, secrets, API clients and a URL such as /issuers/library.](/blog/multi-tenancy/2-what-a-tenant-owns.svg)](/blog/multi-tenancy/2-what-a-tenant-owns.svg)

For a wallet, the library is an issuer like any other, with its own address and its own certificate. The only hint that the pools run on the same server is the host name both addresses share. Who trusts the library's certificate, and why, is the same question as for any issuer: our post [Trust, explained](/blog/trust-explained/) covers that part.

## How it works in EUDIPLO

### Creating a tenant

Tenants are created by the **platform operator**: in Lindenau the IT team, at Kestrel IT the operations team. On the first start, EUDIPLO creates a root client from `AUTH_CLIENT_ID` and `AUTH_CLIENT_SECRET`. It has the role `tenants:manage` and belongs to no tenant.

```bash
curl -X POST https://eudiplo.example.com/api/tenant \
  -H "Authorization: Bearer $ROOT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "id": "library",
    "name": "Lindenau City Library",
    "roles": ["issuance:manage", "presentation:manage", "tenant:admin"]
  }'
```

Because the request passes `roles`, EUDIPLO also creates the client `library-admin` with these roles and `clients:manage`, and returns its secret once. The operator hands that secret to the library's team, and the library sets up everything else on its own.

The tenant ID is part of the tenant's public URLs. The library's issuer lives at `/issuers/library`, so its metadata is at `/.well-known/openid-credential-issuer/issuers/library`, and its credentials carry `iss` = `{PUBLIC_URL}/issuers/library`. The pools get `/issuers/pools`. One domain, but every tenant is a separate issuer.

The root client is powerful, but it is not a super-user for everyday work. It can create and delete tenants and rotate client secrets. It **cannot** call the endpoints that belong to a tenant, such as issuance, presentation or client configuration: those answer `403` "This endpoint requires a tenant context". The operator runs the building, but has no reason to sign library cards.

### Every request belongs to one tenant

Every management call needs an access token, and the token names exactly one tenant. EUDIPLO scopes the whole request to it. All stored records carry the tenant ID, so a token for the library simply does not reach the pools' data: there is no parameter to ask for another tenant.

[![Three callers send requests to the management API. The library's backend has a token for tenant library with role issuance:offer: its offer is created with the library's key. The same token cannot reach the pools' sessions, because every query is limited to the token's tenant. The root client has tenants:manage but no tenant: it can create tenants, but endpoints such as issuance or clients answer 403.](/blog/multi-tenancy/3-scoped-requests.svg)](/blog/multi-tenancy/3-scoped-requests.svg)

This holds for people too. With Keycloak or another OpenID Connect provider, a person's access token carries the tenant in a claim (by default `tenant_id`) and the roles in another. The web client shows only what that person may do in that tenant.

Client IDs are unique across all tenants. If the pools try to create a client called `library-admin`, the request answers `409`.

### Roles inside a tenant

A tenant is not one big admin account. The library's admin client creates a separate client for each application, with only the roles it needs:

```bash
curl -X POST https://eudiplo.example.com/api/client \
  -H "Authorization: Bearer $LIBRARY_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "clientId": "library-loan-desk",
    "description": "Issues library cards at the loan desk",
    "roles": ["issuance:offer"],
    "allowedIssuanceConfigs": ["library-card"]
  }'
```

The loan desk can now create offers and look after their sessions, but it can't change a configuration, a key or a client. `allowedIssuanceConfigs` narrows it further: it may offer only the `library-card` configuration, and it sees only the sessions of that configuration. Other roles cover other jobs: `sessions:read` for support staff, `issuance:approve` for someone who approves credentials before they are issued, `audit:read` for an auditor, `keys:manage` for whoever looks after the keys.

[![A ladder of access. At the top, the platform operator with tenants:manage and no tenant: creates tenants. Below, one admin client per tenant, such as library-admin with tenant:admin: sets up its own tenant and creates clients. At the bottom, narrow clients of the library: the loan desk with issuance:offer for library-card only, support with sessions:read, an auditor with audit:read. A caller can only hand out roles it has itself.](/blog/multi-tenancy/4-roles.svg)](/blog/multi-tenancy/4-roles.svg)

One rule keeps this from leaking upwards: **a caller can only hand out roles it has**, and those its roles include. A client with `tenant:admin` can hand out every role except `tenants:manage` and `tenant:admin`. Nobody inside a tenant can create a client that is more powerful than itself, or take over a client with more rights. So no tenant admin can turn into a platform operator.

With EUDIPLO's built-in login, a token is only accepted while its client still exists with the same secret, and with the roles the client has *now*. Deleting the loan desk's client ends its access at once.

### Keys stay with their tenant

Keys are the heart of it: whoever can sign with the library's key can issue library cards. Each tenant has its own key chains, and its configurations can only use key chains of that tenant.

Where the keys are kept is set by the operator in a global `kms.json`. A provider in that file can be **assigned to tenants**, for example a hardware security module (HSM) that only the citizen office may use:

```json
{
  "id": "hsm",
  "type": "pkcs11",
  "library": "/usr/lib/softhsm/libsofthsm2.so",
  "slot": "${PKCS11_SLOT}",
  "pin": "${PKCS11_PIN}",
  "tenants": ["citizen-office"]
}
```

A tenant that is not listed does not even see the provider. Creating a key on it fails with the same message as for a provider that doesn't exist, so a tenant doesn't learn which providers others have. Tenants that do share a provider share its key store, but through the API a tenant can only attach keys its own key chains already hold there, never another tenant's key. A remote signing service (`csc`) can't be shared at all: it holds a single key, so each tenant needs a CSC provider of its own.

A tenant can also add key providers of its own. Some things only the operator may configure, because they would act with the server's own powers: a `pkcs11` provider (the server loads its library as code), certificate files on the host, and AWS KMS without its own credentials, which would use the cloud identity of the server.

### Secrets and settings stay with their tenant

Configuration can refer to environment variables, for example for a webhook's API key (there through a secret of the tenant, which also says where the value may be sent). A shared server has variables that no tenant should read, like the database password. So apart from `PUBLIC_URL`, each tenant may only name variables with its own prefix: `EUDIPLO_`, the tenant ID in upper case, and two underscores. The citizen office (`citizen-office`) may use `EUDIPLO_CITIZEN_OFFICE__WEBHOOK_KEY`; the pools cannot name it, and nobody can name `MASTER_SECRET`. In Vault, a tenant's secrets sit below `<mount>/eudiplo/<tenant>/`.

### What one tenant can't do to the others

Separating data is half the job. The other half is making sure one tenant can't slow down, block or misuse the shared machinery. A few examples of what EUDIPLO does here:

[![Five protections around the shared instance. Outbound calls: only HTTPS to public addresses, so a tenant can't make the server call internal systems. Trust lists: at most 1,000 certificates per check, so one tenant's list can't slow everyone down. Webhooks: at most 8 deliveries at once per tenant per instance, and tenants take turns. Configuration files: a broken file stops only its own tenant's import. Configuration changes: the lock is per tenant, and issuance and presentations go on.](/blog/multi-tenancy/5-protections.svg)](/blog/multi-tenancy/5-protections.svg)

- **Outbound calls.** Tenants configure URLs: webhooks, attribute providers, trust lists. Without a check, a tenant could point one at an internal address and make the server call systems inside your network. By default, EUDIPLO allows only HTTPS targets that resolve to public addresses, checks again after DNS resolution and on every redirect, and sends a webhook's API key only to the origin it was configured for.
- **Trust lists.** Every check reads all certificates of the trust lists it uses. So that one tenant, through its own trust list, can't decide how long a check takes on a shared instance, the lists of one check may hold at most 1,000 certificates, and a certificate path at most 16. Larger lists are refused.
- **Webhooks.** Per tenant, an instance sends at most 8 webhooks at once, and tenants take turns. A tenant whose receiver is slow or down doesn't hold up the others' results.
- **Configuration as files.** With configuration as code, every tenant has its own folder. If one folder has an error, such as a missing variable, only that tenant's import fails; the other tenants are imported.
- **Changes.** Imports and configuration edits take a lock, and the lock is per tenant: one change per tenant runs at a time, across all server replicas. Issuance and presentations keep running while it does.

### Leaving

Shared hosting is only fair if a customer can leave. `DELETE /api/tenant/:id` removes a tenant with its data and files. Its event register, the tamper-evident record of each issuance step, stays. Before that, a tenant admin can export the tenant's data with `eudiplo export --all`: configuration, sessions, status lists, certificates, event register and audit log in one ZIP archive. A manifest with SHA-256 digests lets anyone check the archive without EUDIPLO, for example the next provider. Secrets and private keys are never in it, so plan for new signing keys or a separate key handover.

### What is shared, and what that means

Tenants share the backend, the database, file storage, the login system (built-in or Keycloak) and the key that encrypts sensitive data at rest. That is the point: one thing to run, update and back up.

It also means that the operator is trusted by every tenant. Whoever runs the server, holds the encryption key or has `tenants:manage` can reach every tenant. For the three Lindenau departments, that is the town's own IT team. For Kestrel IT's customers, it is part of the contract. Give `tenants:manage` only to platform operators, and keep it off any client that belongs to a tenant.

## Takeaways

- Running one installation per use case keeps things apart, but the cost grows with every use case. Sharing one without separation lets everyone sign as everyone else.
- A **tenant** in EUDIPLO is one issuer and/or verifier with its own keys, configurations, trust lists, sessions, secrets, URLs and API clients.
- Every access token names one tenant, and every stored record carries it. A token never reaches another tenant's data.
- The platform operator creates tenants but cannot work inside them. Inside a tenant, a caller can only hand out roles it has.
- Key providers can be assigned to tenants, and a tenant can only use its own keys and its own variables.
- Limits on outbound calls, trust list checks, webhook delivery and configuration imports keep one tenant from slowing down or breaking the others.

## Try it yourself

- Guide: [Tenants and Access](https://docs.eudiplo.dev/operate/tenants-and-access): creating tenants, clients with least privilege and people with single sign-on
- Reference: [Roles](https://docs.eudiplo.dev/reference/roles): every role, what it includes and which endpoints accept it
- Concept: [Security model](https://docs.eudiplo.dev/concepts/security-model): trust boundaries, the outbound URL policy and encryption at rest
- Guide: [Key management](https://docs.eudiplo.dev/operate/kms): assigning KMS providers to tenants and per-tenant providers
- Reference: [Tenant Export Format](https://docs.eudiplo.dev/reference/tenant-export): what a tenant takes with it when it leaves
