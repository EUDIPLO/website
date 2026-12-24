---
title: "Who may issue, revoke or change trust? Roles in EUDIPLO"
description: One all-powerful API key turns every leak into a disaster. How EUDIPLO's roles, per-client limits and your identity provider give each caller only what it needs.
date: 2026-12-10
tags: [deep-dive, access-control, trust]
image:
  src: roles-and-access-control.webp
  alt: "Illustration: A key ring with three differently coloured keys beside three doors, each with a lock in the matching colour, so each key opens only its own door. Diplo watches from the left."
draft: true
---

Think of the keys to an office building. The cleaner has a key to the corridors, the accountant one to the finance room, and only the facility manager carries the master key. If the cleaner loses their key, you change one lock. If the master key goes missing, you change every lock in the building.

A service that issues and checks credentials has the same question to answer: **who may do what?** This post explains why "one API key for everything" is the master key left under the doormat, what least privilege means, and how EUDIPLO puts it into practice with roles, per-client limits and your own identity provider.

## The problem: everybody talks to the same API

Take Fernhill Sports, a fictional fitness chain that runs EUDIPLO. Several parties call its management API:

- the **shop backend** creates presentation requests ("show me you are over 18") and membership card offers, thousands of times a day,
- the **support desk** revokes a membership card when a customer reports a stolen phone,
- an **auditor** checks once a quarter what happened and who changed what,
- an **administrator** sets up credential types, keys and the trust lists that decide which issuers Fernhill believes.

The easiest setup is one API key with full rights, pasted into every one of these places. It works on day one. Then the shop backend's key ends up in a log file, a CI variable or a leaked container image.

[![One API key with full rights is shared by the shop backend, the support desk, the auditor and the administrator. When the shop backend's copy leaks, the attacker can do everything: change trust lists, issue credentials, revoke every member's card, read every session and create new API clients for itself.](/blog/roles-and-access-control/1-one-key.svg)](/blog/roles-and-access-control/1-one-key.svg)

With that one key an attacker can do far more than create a few presentation requests:

- **change the trust lists**, so that Fernhill accepts credentials from an issuer the attacker controls,
- **issue credentials** in Fernhill's name,
- **revoke every member's card** in one bulk job,
- **read every session**, including the personal data that wallets presented.

The shop backend never needed any of that. The damage of a leak is decided by what the key *can* do, not by what its owner usually does with it.

## Why the obvious fixes fall short

**"We'll keep the key secret."** You should, but secrets leak: through logs, backups, screenshots, a developer's laptop, a dependency with a bug. Planning for a leak is cheaper than hoping there won't be one.

**"Each team gets its own key."** Better: you can see who did what, and you can revoke one team's key without stopping the others. But if every key still has full rights, each extra key is one more master key to lose.

**"We'll check permissions in our own backend."** Then the access control lives in your application, while the key it holds can still do everything at EUDIPLO. Anyone who gets the key skips your checks.

What you want is that the key itself says what it may do, and that the server refuses everything else.

## The idea: least privilege

**Least privilege** means every caller gets exactly the rights its job needs, and nothing more. You describe those rights as **roles**: named permissions such as "may create presentation requests" or "may revoke credentials". A caller holds one or more roles, and the server checks them on every request.

For Fernhill, the jobs above turn into very different sets of rights:

[![A table of who may do what. Shop backend: create presentation requests and credential offers and read its own sessions, nothing else. Support desk: look up sessions and revoke credentials, nothing else. Auditor: read the audit log and sessions, change nothing. Administrator: everything, including changing trust lists and keys.](/blog/roles-and-access-control/2-who-needs-what.svg)](/blog/roles-and-access-control/2-who-needs-what.svg)

Two details matter as much as the roles themselves:

- **Separation of duties.** The person who asks for something should not always be the one who approves it. The support desk revokes, but cannot issue; the shop backend issues, but cannot revoke.
- **Narrow scope.** Even within one right, a caller may only need part of it. The shop backend creates presentation requests, but only for the age check, not for the national ID.

## Roles in EUDIPLO

Every management endpoint of EUDIPLO (`/api/...`) needs an OAuth 2.0 bearer token. The token belongs to a **tenant**, one issuer and/or verifier with its own configurations, keys, trust lists and sessions, and it carries **roles**. A request passes if the caller has one of the roles the endpoint accepts. Most endpoints also need the tenant in the token, so a client of one tenant never sees another tenant's data.

The roles are named after the area and the action, for example:

| Role | What it allows |
| --- | --- |
| `presentation:request` | create presentation requests and follow their sessions |
| `issuance:offer` | create credential offers and follow their sessions |
| `credentials:status` | revoke, suspend or reinstate issued credentials |
| `sessions:read` | read issuance and presentation sessions, without creating, cancelling or deleting any |
| `audit:read` | read the tenant's audit log and its event register of issuance steps |
| `issuance:manage`, `presentation:manage` | change configurations, including the trust lists |
| `keys:manage` | create, import, rotate and delete key chains |
| `clients:manage`, `users:manage` | manage the tenant's API clients and people |
| `tenant:admin` | every role of the tenant |
| `tenants:manage` | platform operator: create and delete tenants, needs no tenant |

The [roles reference](https://docs.eudiplo.dev/reference/roles) lists them all, with every endpoint each one opens.

### Roles include narrower roles

Roles are not a flat list. A broad role includes the narrower ones below it, so you don't have to hand out five roles to describe one job:

[![A tree of roles. tenants:manage includes tenant:admin, which includes every role of the tenant. issuance:manage includes issuance:offer and credentials:status; issuance:offer includes issuance:read. presentation:manage includes presentation:request, which includes presentation:read. keys:export includes keys:manage. issuance:approve, sessions:read, audit:read and secrets:manage stand on their own.](/blog/roles-and-access-control/3-roles-include.svg)](/blog/roles-and-access-control/3-roles-include.svg)

Some roles are kept apart on purpose:

- `issuance:approve` approves deferred credentials, and neither `issuance:offer` nor `issuance:manage` includes it. The person who creates an offer need not be the one who approves it.
- `keys:manage` is needed to create, rotate or delete keys. `issuance:manage` and `presentation:manage` only read and select them.
- `secrets:manage` includes no other role, and only `tenant:admin` and `tenants:manage` include it.

So for Fernhill, the docs' typical role sets fit almost one to one:

| Caller | Roles |
| --- | --- |
| Shop backend | `issuance:offer`, `presentation:request` |
| Support desk | `sessions:read`, `credentials:status` |
| Auditor | `audit:read`, `sessions:read`, and `issuance:read` or `presentation:read` to see the configurations |
| Person who configures the tenant | `issuance:manage`, `presentation:manage`, `keys:manage`, …, or `tenant:admin` |

The shop backend can create requests, but `presentation:request` includes only `presentation:read`: it may read the trust lists, not change them. The support desk holds `credentials:status`, but no `issuance:offer`, so it can revoke a card but not issue one. The auditor reads, and changes nothing.

### API clients: one per application

Applications sign in as **API clients** with the OAuth 2.0 client credentials grant. With EUDIPLO's built-in authorization server, the tenant's `<tenant>-admin` client (or any client with `clients:manage`) creates a client per application:

```bash
curl -X POST https://eudiplo.example.com/api/client \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "clientId": "shop-backend",
    "description": "Issues membership cards and checks age",
    "roles": ["issuance:offer", "presentation:request"],
    "allowedIssuanceConfigs": ["membership"],
    "allowedPresentationConfigs": ["age-check"]
  }'
```

The response contains the client's secret once. The shop backend then gets a token with it:

```bash
curl -X POST https://eudiplo.example.com/api/oauth2/token \
  -d grant_type=client_credentials \
  -d client_id=shop-backend \
  -d client_secret="$CLIENT_SECRET"
```

The token expires after 24 hours. With the built-in server, EUDIPLO reads the client on every request: deleting the client ends its access at once, and a changed role or limit applies to the tokens it already has. To change a secret without downtime, create a second client, switch the application over, then delete the first.

### Limit a client to certain configurations

Roles say *what kind* of thing a client may do. The two lists in the example above say *for which configurations*:

- `allowedIssuanceConfigs`: the credential configurations the client may put into offers,
- `allowedPresentationConfigs`: the presentation configurations it may request.

[![The shop-backend client may offer the membership credential and request the age-check presentation. A request for the membership card offer and the age check pass. A request for the pid presentation configuration is refused with 403, and the client does not see the sessions of the pid configuration either: they answer 404.](/blog/roles-and-access-control/4-allowed-configs.svg)](/blog/roles-and-access-control/4-allowed-configs.svg)

Anything else answers `403`. The lists also limit which sessions the client sees: a client limited to the `age-check` configuration does not see what wallets presented for another configuration of the same tenant. Those sessions are left out of the list and answer `404`. Revoking follows the same lists: a revocation that covers a credential outside `allowedIssuanceConfigs` answers `409` and changes nothing.

A missing or `null` list allows all configurations, including those created later. An empty list (`[]`) allows none (before 11.0 it allowed all).

One caveat from the docs: the lists limit what a client does with its own token, not what it can hand out. A client that also holds `clients:manage` can create a client without lists, or remove its own. Keep `clients:manage` off the clients you limit.

### Who may hand out which role

A role is only as safe as the rule for handing it out. EUDIPLO's rule: a caller grants only the roles it has, and the roles those include. Only `tenants:manage` can grant `tenant:admin`, and nobody but `tenants:manage` grants `tenants:manage`. A caller can also change, delete or rotate the secret of a client or person only if it has or can grant each of their roles, so nobody takes over an account with more rights than their own.

That is why the roles you pass when you create a tenant matter: they decide what its `<tenant>-admin` client can give out later.

## People in the web client: roles from your identity provider

API clients are for machines. People, such as the support desk and the auditor, sign in to the EUDIPLO web client with their own accounts from an OpenID Connect provider. Their roles come from that provider's access token.

[![Three ways a token reaches EUDIPLO. The built-in server issues tokens for API clients itself. With Keycloak, people sign in to the web client and EUDIPLO creates clients and people in Keycloak. With another OIDC provider such as Authentik, Zitadel, Auth0 or Entra ID, the provider manages people and clients. In every case the access token carries the tenant in tenant_id and the roles in roles or realm_access.roles, and EUDIPLO checks the roles on every request.](/blog/roles-and-access-control/5-where-roles-come-from.svg)](/blog/roles-and-access-control/5-where-roles-come-from.svg)

EUDIPLO reads two things from the access token:

- the **tenant**, from the claim named by `OIDC_SUB` (default `tenant_id`),
- the **roles**, from `roles` or `realm_access.roles`, or from the claim named by `OIDC_ROLES_CLAIM`.

### With Keycloak

Set `OIDC` to a Keycloak realm:

```env
OIDC=https://keycloak.example.com/realms/eudiplo
OIDC_CLIENT_ID=eudiplo-admin
OIDC_CLIENT_SECRET=<secret of eudiplo-admin>
OIDC_UI_URL=https://console.example.com
```

On every start, EUDIPLO creates its roles as realm roles in Keycloak. You then manage access in one place:

- **Platform administrators** get the realm role `tenants:manage`.
- **People of a tenant** are created in the web client or with `POST /api/user` (role `users:manage`). EUDIPLO stores them in Keycloak with the tenant's `tenant_id` and the requested roles.
- **Applications** are created with `POST /api/client` as before; EUDIPLO creates them as Keycloak clients that get tokens from Keycloak.

Roles you assign in Keycloak, also through groups and composite roles, count too. So "everyone in the Support group gets `sessions:read` and `credentials:status`" is a group in Keycloak, not a list you maintain in EUDIPLO.

### With another provider

Authentik, Zitadel, Auth0, Entra ID and other providers work with `OIDC_PROVIDER=generic`, for signing in only. The provider manages people and clients; EUDIPLO checks its access tokens: the issuer, the signature, the audience `OIDC_AUDIENCE`, the expiry, and the tenant and roles claims. You map the roles into the token at the provider, for example with `OIDC_ROLES_CLAIM=resource_access.eudiplo.roles` for a nested claim. With Entra ID this works for machine clients only, because the web client does not request the scope Entra ID needs.

In this mode `/api/client` and `/api/user` answer `501`, and tokens get no `allowedIssuanceConfigs` or `allowedPresentationConfigs` limits, unless a client record is left from an earlier mode. If you rely on those limits, Keycloak or the built-in server is the better fit.

The web client does not read the roles from the token itself. It asks the backend (`GET /api/auth/me`), so a support agent sees the menus their roles allow, and nothing else.

## When something is refused, you can see it

Least privilege also helps you notice a leak. A management request with a valid token of the tenant that is answered `401` or `403`, because a role is missing or a configuration is outside the client's lists, is recorded as `access_denied` in the tenant's audit log, with the actor and the route. Changes to trust lists, clients and users are recorded too, with the actor, the time and the changed fields.

So if the shop backend's leaked token is used to try changing a trust list, the attempt fails, and the auditor finds it in the log.

## Takeaways

- One key with every right turns any leak into a full takeover. The damage is decided by what a key *can* do.
- Least privilege: each caller gets only the roles its job needs, and the server refuses everything else.
- EUDIPLO's roles are split by area and action. Broad roles include narrower ones, and sensitive ones such as `issuance:approve`, `keys:manage` and `secrets:manage` are kept apart.
- Create one API client per application. `allowedIssuanceConfigs` and `allowedPresentationConfigs` narrow it to the configurations it needs, and to their sessions.
- A caller can only grant roles it has, and cannot take over an account with more rights.
- People sign in through Keycloak or another OIDC provider; their roles come from the access token.

## Try it yourself

- Guide: [Tenants and access](https://docs.eudiplo.dev/operate/tenants-and-access)
- Reference: [Roles and the endpoints they open](https://docs.eudiplo.dev/reference/roles)
- Guide: [Keycloak SSO](https://docs.eudiplo.dev/operate/keycloak)
- Guide: [Other OIDC providers](https://docs.eudiplo.dev/operate/oidc-provider)
- Reference: [Audit log](https://docs.eudiplo.dev/operate/logging#audit-log)
- Background: [Trust, explained: who trusts whom in the EUDI Wallet ecosystem](/blog/trust-explained/)
