---
title: "Sign in with your wallet: no new login code for existing apps"
description: Many apps already offer "log in with OpenID Connect". EUDIPLO turns a wallet presentation into that login, so the app gets an ID token with verified claims and needs no changes.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, openid-connect]
image:
  src: sign-in-with-wallet.webp
  alt: "Illustration: A phone with a membership card sends it to a browser window, where the user appears signed in with a green check and the password field is crossed out in red. Diplo watches from the left."
draft: false
---

The Riverside Rowing Club runs a small member area: a wiki with training plans, a boat booking tool and a shared calendar. All of them sit behind one login, and the login is a username and a password. Members forget the password, share it with friends, and the club secretary resets accounts every week.

The club already gives every member a digital membership card in their EUDI Wallet. So the obvious wish is: **let members sign in by showing that card.** The card proves who they are, it was issued by the club, and it can't be shared like a password.

The catch is that none of the club's apps know anything about wallets. They know one thing about logins: "log in with OpenID Connect". This post explains why that is enough, and how EUDIPLO turns a wallet presentation into an ordinary OpenID Connect login.

## The problem: two languages

Logins on the web have been standardised for years. An app that supports **OpenID Connect** (OIDC) doesn't check passwords itself. It sends the user's browser to an **OpenID Provider**, the provider checks who the user is, and the browser comes back with a code. The app swaps the code for an **ID token**: a signed statement that says "this is the user, and here are some facts about them". Identity brokers such as Keycloak, many self-hosted tools and nearly every web framework speak this protocol out of the box.

A wallet speaks a different language. A service that wants data from a wallet sends a **presentation request** (OpenID for Verifiable Presentations, OpenID4VP) that lists the credentials and claims it needs. The wallet asks the user, then sends back the credential. The service has to check the issuer's signature, check that it trusts the issuer, check that the credential is not revoked, and check that the wallet holds the key the credential is bound to.

[![On the left, the club's apps speak OpenID Connect: they redirect to a login provider and expect an ID token back. On the right, the wallet speaks OpenID4VP: it answers a presentation request with a signed credential. In between, EUDIPLO acts as the OpenID Provider towards the apps and as the verifier towards the wallet.](/blog/sign-in-with-wallet/1-two-languages.svg)](/blog/sign-in-with-wallet/1-two-languages.svg)

Both protocols come from the same family, but an app that speaks one can't simply talk to the other.

## Three obvious answers, and why they fall short

**A. Teach every app to talk to wallets.** Each app builds presentation requests, verifies credentials, keeps trust lists and status lists up to date. That is a lot of security-critical code, written again for the wiki, again for the booking tool and again for the calendar. For apps you didn't write yourself, it isn't possible at all.

**B. Write a small bridge per app.** A verifier service such as EUDIPLO can already do the wallet part and send the result to your backend by webhook. That works well for your own application, and it is the right choice when you control the code. But every app still needs custom code to start the presentation, wait for the result and create a session. Off-the-shelf tools still can't use it.

**C. Check the wallet once, then hand out a password.** The member shows the card at registration and gets a normal account. Now you are back to passwords, and the card is never checked again: a membership that ended last month still has a working login.

What we want is the security of a wallet check on every login, with **no new code** in the apps.

## The idea: a wallet behind a normal login

The apps already know how to trust an OpenID Provider. So put the wallet check **inside** an OpenID Provider:

1. The app sends the browser to the provider, exactly as it would for any OIDC login.
2. Instead of a password form, the provider shows a page with a QR code: "sign in with your wallet".
3. The user presents a credential from the wallet. The provider verifies it like any verifier would.
4. The browser returns to the app with a code, and the app gets an ID token. The verified claims from the credential are in that token.

From the app's point of view, nothing is new. It talks to a provider, it receives an ID token, it reads claims. It doesn't know a wallet was involved.

[![Sequence between browser and app, EUDIPLO and the wallet. 1: the app redirects the browser to EUDIPLO with an authorization request and PKCE. 2: EUDIPLO shows a sign-in page with a QR code and a button for a wallet on the same device. 3: the wallet presents the credential. 4: EUDIPLO checks signature, issuer trust, status and holder binding. 5: the browser returns to the app with an authorization code. 6: the app exchanges the code with its client secret. 7: EUDIPLO answers with an ID token that holds the verified claims.](/blog/sign-in-with-wallet/2-flow.svg)](/blog/sign-in-with-wallet/2-flow.svg)

All the hard parts stay in one place: the provider decides which issuers it trusts (see [Trust, explained](/blog/trust-explained/) for who trusts whom), checks revocation and holder binding, and only then signs an ID token.

## Sign-in with OpenID Connect in EUDIPLO

EUDIPLO can act as this OpenID Provider. Every tenant gets its own issuer URL, and every app that should accept wallet logins is registered as an **OIDC client** of that tenant.

### Choose what the user presents

The wallet part is an ordinary [presentation configuration](https://docs.eudiplo.dev/presentation/configure-verification). Its DCQL query lists the credential and claims, and `trusted_authorities` names the issuers you accept. For the rowing club that is the membership credential with `name` and `member_id`, from issuers on the club's trust list:

```json
{
  "credentials": [
    {
      "id": "membership",
      "format": "dc+sd-jwt",
      "meta": { "vct_values": ["urn:example:membership:1"] },
      "claims": [{ "path": ["name"] }, { "path": ["member_id"] }],
      "trusted_authorities": [{ "type": "etsi_tl", "values": [{ "trustListId": "membership-issuers" }] }]
    }
  ]
}
```

One limit: a configuration used for sign-in must not define transaction data, because an OIDC authorization request has no way to supply it.

### Register the app as a client

In the Web Client, an admin opens **Credential Verification → OIDC Clients** and chooses **Create OIDC client**. The same works with the API:

```bash
curl -X POST "$EUDIPLO/api/verifier/oidc-clients" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "name": "Keycloak",
    "redirectUris": ["https://sso.riverside-rowing.example/realms/members/broker/membership-wallet/endpoint"],
    "profile": "basic",
    "scopes": [{ "scope": "membership", "presentationConfigId": "membership-check" }],
    "subject": { "credentialId": "membership", "claim": "member_id" },
    "claimsFrom": "membership"
  }'
```

The answer contains the client ID (`id`), the `clientSecret` and the `issuer`. The secret is shown only this once and stored as a hash, so copy it now.

- **Scopes** connect the OIDC world to the wallet world: each scope selects one presentation configuration. The app asks for `openid membership`, and EUDIPLO knows to request the membership credential.
- **Profile**: `secure` is the default and requires a pushed authorization request ([RFC 9126](https://www.rfc-editor.org/rfc/rfc9126)). `basic` also accepts the parameters directly in the browser redirect, for libraries that can't push a request first. Keycloak's identity provider is one of them, so the example uses `basic`. Use `secure` wherever your library allows it.
- **Redirect URIs** must use HTTPS, except for `localhost`.

### Point the app at EUDIPLO

The app's OIDC library only needs the issuer URL. It reads everything else from the discovery document:

```text
https://eudiplo.riverside-rowing.example/verifiers/<tenantId>/oidc/.well-known/openid-configuration
```

A few settings differ from what libraries assume by default:

| Setting | Value |
| --- | --- |
| Scope | `openid` and exactly one scope of the client, for example `openid membership` |
| PKCE | `S256`, always required |
| Response type | `code` |
| Client authentication | `client_secret_basic` or `client_secret_post` |
| ID token algorithm | ES256 (or ES384/ES512, depending on the key chain); RS256 is not offered |

Many libraries ask for `openid profile email` by default. EUDIPLO refuses that with `invalid_scope`, so set the scope explicitly.

### Read the ID token

The ID token is signed with the tenant's authorization server key, and the app checks it with the keys from `jwks_uri`, as with any provider. The verified claims arrive under `credentials`:

```json
{
  "iss": "https://eudiplo.riverside-rowing.example/verifiers/riverside/oidc",
  "sub": "Xq3m…pairwise hash…",
  "aud": "<client_id>",
  "acr": "urn:eudiplo:acr:oidc:same-device",
  "name": "Ada",
  "member_id": "M-001",
  "credentials": [{ "id": "membership", "values": [{ "name": "Ada", "member_id": "M-001" }] }]
}
```

[![The ID token opened up. Without subject, sub is the ID of the presentation session and new at every sign-in, so an app would create a new user each time. With subject set to member_id, sub is a pairwise hash: the same for this member at this client, different at every other client. claimsFrom copies name and member_id to the top level, next to iss and aud, where identity brokers read them. acr tells whether the wallet was on the same device or another one.](/blog/sign-in-with-wallet/3-id-token.svg)](/blog/sign-in-with-wallet/3-id-token.svg)

Two client fields make the token fit what apps expect:

**`subject`: recognising a returning user.** An app identifies a user by `sub`. By default, EUDIPLO puts the ID of the presentation session there, which is new for every sign-in, because EUDIPLO keeps no user accounts. With `subject`, `sub` becomes a hash of a claim that doesn't change for the person, here `member_id`. The hash is the same every time Ada signs in to this client, and different for every other client, so two apps can't match their users through `sub`. It also covers the issuer, so two issuers that hand out the same member number never share a `sub`. That is why `subject` needs a `trusted_authorities` entry: otherwise anyone could issue themselves a credential with someone else's member number.

**`claimsFrom`: claims where brokers look.** Identity brokers such as Keycloak map claims from the top level of the token. `claimsFrom` copies the claims of the named credential up there, next to `iss` and `aud`. The token's own claims are never replaced.

What the token doesn't have is just as important: there is no userinfo endpoint, no refresh token and no logout. Every sign-in is a fresh presentation. The access token is opaque and accepted nowhere; the ID token is the result.

### Same device or another device

The sign-in page offers both: a QR code for a wallet on another phone, and a button for a wallet on the same device. Only the browser that started the sign-in can finish it, and `acr` in the token says which way it went:

[![Two cases. Same device: the browser and the wallet are on one phone; the wallet returns the user to the same browser; acr is urn:eudiplo:acr:oidc:same-device. Cross device: the browser is on a laptop, the wallet on a phone that scans the QR code; acr is urn:eudiplo:acr:oidc:cross-device. A warning: an attacker can start a sign-in, show the QR code to someone else and receive their credential. Where a login grants something that matters, require same-device with acr_values, or check acr.](/blog/sign-in-with-wallet/4-same-and-cross-device.svg)](/blog/sign-in-with-wallet/4-same-and-cross-device.svg)

The cross-device case is convenient, but it can be phished: an attacker starts a sign-in, shows the QR code to a victim, and the victim's credential lands in the attacker's session. Where a login grants anything that matters, check `acr` in the ID token, or send `acr_values=urn:eudiplo:acr:oidc:same-device` in the pushed request so EUDIPLO refuses a cross-device presentation. With the `basic` profile the browser carries the parameters and could drop `acr_values`, so check `acr` there.

## One broker, many apps

The rowing club doesn't register the wiki, the booking tool and the calendar one by one. They all log in through Keycloak already. So the club registers **Keycloak** as the only OIDC client, and adds EUDIPLO to Keycloak as an external identity provider called "Membership wallet". Every app behind Keycloak gets wallet sign-in at once.

[![The wiki, the booking tool and the calendar all log in through Keycloak. Keycloak has EUDIPLO as an identity provider named Membership wallet. EUDIPLO requests the membership credential from the wallet. Only Keycloak is a client of EUDIPLO; the apps don't change.](/blog/sign-in-with-wallet/5-broker.svg)](/blog/sign-in-with-wallet/5-broker.svg)

In Keycloak, the admin adds an **OpenID Connect v1.0** identity provider, enters the discovery URL, client ID and secret, and on its settings turns on PKCE with `S256`, uses the JWKS URL to validate signatures, disables user info (everything is in the ID token) and sets the scopes to `openid membership`. Mappers then take `name` and `member_id` from the token into the Keycloak account, and a username template such as `${ALIAS}.${CLAIM.member_id}` gives every member a stable username.

### What members see

1. On the usual login page, there is a new button: **Membership wallet**.
2. EUDIPLO's sign-in page shows a QR code, and a button for a wallet on the same phone.
3. The wallet asks the member to share their name and member number. The member agrees.
4. The browser lands back in the app, signed in.

On the first login, Keycloak may ask once for fields the credential doesn't carry, such as an email address, unless the admin makes them optional. After that, the same member lands in the same account every time. To skip the Keycloak login page entirely, an app can send `kc_idp_hint=membership-wallet`.

### What admins see

- In EUDIPLO's Web Client, the OIDC client with its scopes and secrets. A client holds up to two secrets, so a secret can be rotated without downtime: add the new one, switch the app, delete the old one. `lastUsedAt` shows whether the old one is still in use.
- Every sign-in is an ordinary presentation session of the tenant: it appears in the session list, triggers the configuration's webhook and follows the tenant's retention rules.
- In Keycloak, users such as `membership-wallet.m-001`, linked to the provider with a `sub` that is a hash, not the member number.

When something goes wrong (the presentation fails, the sign-in expires after 15 minutes, the subject claim is missing), the browser returns to the app with `error=access_denied` and a short description for the logs, so the app can show its own message. Only when a safe return is impossible, such as for an unknown client or an unregistered redirect URI, does the user see an error page at EUDIPLO instead.

## Sign-in versus issue-after-login

EUDIPLO can also run the opposite direction, and the two are easy to mix up:

[![Two directions. Sign in with wallet: the wallet already holds a credential, EUDIPLO verifies it and gives the app an ID token; the result is a login. Issue after login: the user signs in to an existing login such as Keycloak, EUDIPLO asks an attribute provider for that person's claims and issues a new credential into the wallet; the result is a credential.](/blog/sign-in-with-wallet/6-two-directions.svg)](/blog/sign-in-with-wallet/6-two-directions.svg)

- **Sign in with your wallet** (this post): the credential already exists. EUDIPLO acts as an OpenID Provider and verifier. The result is a login to an app.
- **Issue after login**: the user doesn't have the credential yet. They sign in to an existing login, such as Keycloak, and EUDIPLO acts as a chained authorization server for the wallet: it uses that identity to ask your attribute provider for the claims and issues a credential into the wallet. The result is a credential.

The two fit together. The club can issue the membership card after a member signs in once with their old password, and from then on, members sign in with the card. And neither is the same as configuring an [external OIDC provider for EUDIPLO's own management API](https://docs.eudiplo.dev/operate/oidc-provider), which is about who may administer EUDIPLO.

## Takeaways

- Apps that support "log in with OpenID Connect" can accept wallet logins without new code, if the wallet check happens inside an OpenID Provider.
- EUDIPLO is that provider: the app redirects to it, the user presents a credential, and the app receives an ID token with the verified claims under `credentials`.
- Each client scope selects one presentation configuration; the app asks for `openid` plus exactly one scope, with PKCE `S256`.
- `subject` gives a stable, pairwise `sub` from a claim that doesn't change, such as a member number; `claimsFrom` puts the claims where brokers read them.
- There is no userinfo, refresh token or logout: every sign-in is a fresh presentation.
- Check `acr` or require same-device where a login matters, because cross-device sign-ins can be phished.
- Registering one broker such as Keycloak gives every app behind it wallet sign-in.

## Try it yourself

- Cookbook: [Sign in to Keycloak with a wallet](https://docs.eudiplo.dev/cookbooks/sign-in-with-wallet)
- Reference: [Sign-in with OpenID Connect](https://docs.eudiplo.dev/presentation/openid-connect)
- Reference: [DCQL](https://docs.eudiplo.dev/presentation/dcql)
- The opposite direction: [Issue a credential after login](https://docs.eudiplo.dev/cookbooks/issue-after-login)
- Specification: [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html)
