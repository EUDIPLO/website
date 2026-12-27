---
title: "Issue credentials behind the login you already have"
description: Your users already sign in at Keycloak or another OpenID provider. Here is how the wallet's issuance can use that same login, and how the signed-in user's data ends up in the credential.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, issuance]
image:
  src: issue-after-login.webp
  alt: "Illustration: A login window with a username, a hidden password and a confirm button is linked by a chain to a phone that receives a credential showing the same person. Diplo peeks in from the right."
draft: true
---

Alex is a member of the Lakeside Rowing Club. Every week Alex signs in to the club portal to book a boat. The club runs Keycloak for that login, and the member data (name, member number, membership type) sits in the club's own database.

Now the club wants to give its members a digital membership card in the EU Digital Identity Wallet. Alex opens the wallet, scans a QR code on the club's website, and the wallet asks: *who are you?*

The club already knows how to answer that question. It has a login page, passwords, maybe two-factor authentication, password reset and a help desk that deals with locked accounts. What it does not want is a **second** login just for the wallet. This post explains how the wallet's issuance can go through the login the club already has, and how Alex's data then ends up in the credential. At the end we show what you configure in EUDIPLO.

## The problem: the wallet needs to know who is asking

When a wallet requests a credential, it follows OpenID for Verifiable Credential Issuance (OID4VCI). The issuer only hands out a credential to a wallet that shows an **access token**. That token comes from an **authorization server**, and getting it is the moment where the issuer can check who is on the other end.

For a membership card that check matters. The card must contain Alex's data, and nobody else should be able to pick it up. So the issuer has to answer two questions before it signs anything:

1. Is this really Alex?
2. Which data belongs to Alex?

## Why the obvious approaches fall short

[![Three ways to answer "who is this?" for the wallet. A separate login for the wallet means a second password and a second user database. A QR code shown inside the portal works, but only if the user starts in the portal, and whoever holds the code can pick up the credential. Letting the identity provider issue the wallet's tokens directly needs changes to the identity provider. Logging in through the existing provider, brokered by the issuer, needs none of these.](/blog/issue-after-login/1-options.svg)](/blog/issue-after-login/1-options.svg)

**A separate login for the wallet.** The issuer could have its own user accounts. Then every member needs another password, and the club needs to keep two user databases in sync. When a member leaves, someone has to remember to disable both accounts. This is exactly what single sign-on was invented to avoid.

**A QR code inside the portal.** The club portal could create a credential offer for the signed-in member and show it as a QR code. In OID4VCI this is called a *pre-authorized* offer: the portal has already checked the user, so the wallet just redeems the code. That works well, and EUDIPLO supports it. But the user has to start in the portal. If the club wants to send the offer by email or print it on a letter, the code itself becomes the proof. Whoever gets hold of it first gets the credential.

**Let the identity provider talk to the wallet directly.** OAuth already has authorization servers, and Keycloak is one. Why not let the wallet get its access token from Keycloak? This is possible, but the identity provider then has to do things it was not built for: accept the wallet's pushed authorization requests, carry the issuer's session reference into its access tokens, and handle the wallet-specific checks. For many organisations, changing the central login system for one new use case is a hard sell.

What the club really wants: the wallet talks to the issuer, the issuer sends the user to the **existing** login page, and the identity provider doesn't need to know anything about wallets.

## The idea: a chained authorization server

The solution is to put a small authorization server **between** the wallet and the identity provider. Towards the wallet, it is a normal OID4VCI authorization server. Towards the identity provider, it is just another application that wants its users to sign in, like any web app with a "Log in with Keycloak" button.

This is called a **chained** authorization server, because two OAuth flows are chained together:

[![The wallet starts at EUDIPLO, which sends the browser to the club's Keycloak login. After the login, Keycloak sends a code back to EUDIPLO, EUDIPLO exchanges it for Keycloak's tokens, and then gives the wallet its own authorization code and access token. When the wallet requests the credential, EUDIPLO asks the club's attribute provider for the claims of the signed-in user and issues the credential.](/blog/issue-after-login/2-chained-flow.svg)](/blog/issue-after-login/2-chained-flow.svg)

1. The wallet sends its authorization request to the issuer's authorization server.
2. The issuer redirects the browser to the club's Keycloak. Alex sees the familiar login page, with the club's logo, password rules and two-factor authentication.
3. After the login, Keycloak sends Alex back to the issuer with a code. The issuer exchanges it for Keycloak's tokens. Now it knows who signed in.
4. The issuer gives the wallet its **own** authorization code and access token. The wallet never sees Keycloak's tokens.
5. The wallet requests the credential with that access token.

For Keycloak nothing is new. It sees an ordinary OpenID Connect client with a redirect URI, exactly like the club portal. For the wallet nothing is new either. It sees an ordinary OID4VCI authorization server.

## From login to claims

Knowing *who* signed in is half the job. The credential still needs Alex's name and member number, and those live in the club's database, not in the login.

So the issuer passes the signed-in identity to the club's backend and asks: *which claims belong to this person?* The backend looks the member up and returns the data. The issuer checks it against the credential's definition and signs it.

[![Keycloak's tokens for Alex carry the issuer URL, a subject ID and claims such as preferred_username. EUDIPLO passes them as identity to the club's attribute provider, together with the session and the credential configuration. The attribute provider looks up the member by username and returns name and member_id under the credential configuration ID. EUDIPLO validates the claims and signs the membership credential.](/blog/issue-after-login/3-identity-to-claims.svg)](/blog/issue-after-login/3-identity-to-claims.svg)

This split keeps each system doing what it is good at. Keycloak proves who the person is. The club database knows what is true about them. The issuer combines the two and signs, and none of them has to copy data from the others ahead of time.

## How it works in EUDIPLO

In EUDIPLO, the way a wallet gets its access token is configured as a list of **authorization servers** per tenant. An offer picks one of them. There are four types:

[![Four authorization server types compared. Built-in: no login, EUDIPLO issues the token, for pre-authorized offers from your own backend. External: your OAuth server logs the user in and issues the token, and has to copy the offer's issuer_state into it. Chained: the user logs in at your OpenID provider, EUDIPLO issues the token, and the provider needs no EUDIPLO-specific changes. OID4VP: the user presents a credential they already hold, such as a PID, and EUDIPLO issues the token.](/blog/issue-after-login/4-server-types.svg)](/blog/issue-after-login/4-server-types.svg)

- **`built-in`**: EUDIPLO's own authorization server, with no login step. Use it for pre-authorized offers created by a backend that already knows the user.
- **`external`**: your own OAuth server issues the wallet's access tokens. It must issue JWT access tokens and copy the offer's `issuer_state` into a claim, so EUDIPLO can match the token to the offer.
- **`chained`**: the subject of this post. EUDIPLO is the authorization server towards the wallet and delegates the login to an upstream OpenID provider.
- **`oid4vp`**: the user "logs in" by presenting a credential they already have, for example their PID.

### Add the chained authorization server

In the Web Client, open **Credential Issuance → Issuer Settings**, choose **Edit**, go to the **Wallet access** tab and add an authorization server of type **Chained**. Through the API, it is an entry in `authorizationServers` of the issuer configuration (`POST /api/issuer/config`). That call replaces the whole list, so keep the built-in server for your pre-authorized offers:

```json
{
    "authorizationServers": [
        { "type": "built-in", "id": "issuer-built-in" },
        {
            "type": "chained",
            "id": "keycloak",
            "upstream": {
                "issuer": "https://login.lakeside-rowing.example/realms/members",
                "clientId": "eudiplo-chained-as",
                "clientSecret": "<secret>",
                "scopes": ["openid", "profile", "email"]
            },
            "requireDPoP": true
        }
    ]
}
```

- `upstream.issuer` is the OpenID provider. EUDIPLO reads its discovery document and uses the authorization code flow with PKCE (`S256`). `scopes` defaults to `["openid"]`.
- `clientSecret` can be omitted for a public client. Instead of the literal value, it can also reference a secret stored for the tenant (`{ "secretRef": "<id>" }`). The API never returns a literal secret; it shows `<redacted>`.
- `requireDPoP: true` makes the wallet bind its tokens to a key. Set it while the issuance setting `dPopRequired` is `true` (the default), so EUDIPLO doesn't hand out tokens that its own credential endpoint would then reject.
- Access tokens of a chained server live for an hour by default, and refresh tokens for 30 days, both adjustable under `token`. By default, though, a refresh only works while EUDIPLO still holds the claims of the session, so for 24 hours. [Refresh tokens](https://docs.eudiplo.dev/issuance/authorization-servers#refresh-tokens) explains how to change that.
- Only the first enabled chained entry is used.

### Register EUDIPLO at your identity provider

On the provider's side, EUDIPLO is just one more client. In Keycloak, create an OpenID Connect client (here `eudiplo-chained-as`) with **Client authentication** and **Standard flow** on, and set its redirect URI to:

```text
https://<your EUDIPLO URL>/issuers/<tenant>/chained-as/callback
```

That is all the identity provider needs. Two practical details from the cookbook:

- The provider must be reachable under the **same HTTPS URL** from the user's phone and from the EUDIPLO backend, because both use the URLs in its discovery document. For Keycloak, set `--hostname` to the public URL.
- EUDIPLO's outbound URL policy only allows HTTPS on public addresses for the discovery document and the token endpoint. For a test setup on your own computer, `OUTBOUND_URL_ALLOW_HTTP` and `OUTBOUND_URL_ALLOW_PRIVATE_NETWORK` lift that. Never set them in production.

### Get the member's data from an attribute provider

An **attribute provider** is an HTTP endpoint in your own systems that EUDIPLO calls when the wallet requests a credential. With a chained server, it receives the logged-in user as `identity`:

```json
{
    "session": "a6318799-dff4-4b60-9d1d-58703611bd23",
    "credential_configuration_id": "membership",
    "identity": {
        "iss": "https://login.lakeside-rowing.example/realms/members",
        "sub": "f3b1c2d4-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
        "token_claims": { "preferred_username": "alex", "email": "alex@lakeside-rowing.example" }
    }
}
```

`iss` and `sub` come from the provider's ID token. `token_claims` are the ID token claims merged over the access token claims, so anything your provider puts into its tokens, such as a username, an email address or a customer number, reaches your backend. The provider answers with the claims under the credential configuration ID:

```json
{ "membership": { "name": "Alex", "member_id": "M-001" } }
```

EUDIPLO validates these claims against the credential configuration before it signs. If the member is unknown, the provider answers with an error status and the credential request fails. EUDIPLO calls the provider once per credential request and does not retry, and it waits at most 60 seconds. If looking up the data takes longer, the provider can answer `{ "deferred": true }` and finish the credential later.

### Send the offer

The chained flow starts from an **authorization code** offer that names the chained server and the attribute provider (`POST /api/issuer/offer`):

```json
{
    "response_type": "uri",
    "flow": "authorization_code",
    "credentialConfigurationIds": ["membership"],
    "authorization_server": "keycloak",
    "credentialClaims": {
        "membership": { "type": "attributeProvider", "attributeProviderId": "member-directory" }
    }
}
```

The wallet scans the offer, opens the club's Keycloak login, and after the login receives a membership card with Alex's data. The offer contains no personal data and only works together with a login, so it can travel by email or letter: whoever finds it still has to sign in, and the attribute provider returns the data of whoever signed in.

Two things to plan for. Create one offer per member, because an offer is meant for one issuance. And mind the clock: an offer disappears with its session, by default 24 hours after you created it, which is less than most letters need. Either raise the tenant's [session retention](https://docs.eudiplo.dev/operate/data-retention), or send a link to a page of your own that creates the offer when the member opens it.

### What EUDIPLO checks for you

- **Towards the wallet:** pushed authorization requests (PAR) and PKCE `S256` are required. With `requireDPoP`, the key bound at PAR must sign the token request as well. Authorization codes are single use and only work with the wallet's PKCE verifier.
- **Towards the provider:** PKCE `S256` on the upstream leg too, HTTPS on public addresses, no redirects from the token endpoint, and a 10-second limit per request.
- **In its own access token:** EUDIPLO records the upstream identity as `upstream_iss` and `upstream_sub`, so the token itself says who signed in.

What is left to you: the provider's login policy (passwords, two-factor authentication, who may sign in at all) and the lookup in your attribute provider. If the lookup returns the wrong member, EUDIPLO will sign the wrong data.

### Not to be confused with admin sign-in

EUDIPLO can also use Keycloak, or another OpenID Connect provider such as Authentik, Zitadel, Auth0 or Entra ID, as the login for its **own administrators**: the people and services that use the Web Client and the management API. That is a separate setup, configured once for the whole instance with `OIDC` environment variables. The chained authorization server is configured per tenant and is about the **wallet users** who receive credentials. You can use the same Keycloak for both, with different clients.

## Takeaways

- Before a wallet gets a credential, it needs an access token from an authorization server. That is where the issuer checks who the user is.
- A separate wallet login duplicates accounts. Pre-authorized offers work only when the offer reaches the right person. Letting your identity provider issue wallet tokens directly requires changes to it.
- A **chained** authorization server sits between wallet and identity provider: it speaks OID4VCI to the wallet and plain OpenID Connect to your provider, which needs no wallet-specific changes.
- The signed-in user reaches your **attribute provider** as `identity`, which then returns the claims for exactly that person.
- In EUDIPLO you add a `chained` entry to `authorizationServers`, register one redirect URI at your provider, and send authorization code offers that name the chained server and the attribute provider.

For the bigger picture of who trusts whom when a wallet and an issuer talk, see [Trust, explained](/blog/trust-explained/).

## Try it yourself

- Cookbook: [Issue a credential after login](https://docs.eudiplo.dev/cookbooks/issue-after-login), with Keycloak and a small attribute provider in Node.js
- Reference: [Authorization servers](https://docs.eudiplo.dev/issuance/authorization-servers), all four types and their token settings
- Reference: [Attribute providers](https://docs.eudiplo.dev/issuance/attribute-provider) and the [Attribute provider API](https://docs.eudiplo.dev/reference/attribute-provider-api)
- For EUDIPLO's own administrators: [Keycloak SSO](https://docs.eudiplo.dev/operate/keycloak) and [Other OIDC providers](https://docs.eudiplo.dev/operate/oidc-provider)
- Specification: [OpenID for Verifiable Credential Issuance 1.0](https://openid.net/specs/openid-4-verifiable-credential-issuance-1_0.html)
