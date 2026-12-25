---
title: "Pre-authorized or authorization code: two ways to issue a credential"
description: Sometimes you already know who the user is, sometimes they have to prove it first. The two OID4VCI issuance flows, the transaction code, and how to set both up in EUDIPLO.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, issuance, oid4vci]
image:
  src: pre-authorized-vs-authorization-code.webp
  alt: "Illustration: A phone with a QR code has two paths to the same credential: one through a ticket marked with four PIN dots, the other through a door with a person badge for signing in. Diplo watches from the left."
draft: true
---

Two people want the same membership card from Brightwater Sports Club in their wallet.

The first one is logged in to the club's member portal. They see a button, "Add your membership card to your wallet", click it, and scan a QR code with their phone. The club knows exactly who they are: they logged in a minute ago.

The second one stands in front of a poster in the club's entrance hall. The poster says "Get your digital membership card" and shows a QR code. Everybody walking past can scan it. The club has no idea who is holding the phone.

Both end up with the same credential. But the club has to answer a different question in each case. For the first person: **"how do I hand over something I have already prepared for you?"** For the second: **"who are you?"**

The OpenID for Verifiable Credential Issuance protocol ([OID4VCI](https://openid.net/specs/openid-4-verifiable-credential-issuance-1_0.html)) has a flow for each of these situations: the **pre-authorized code flow** and the **authorization code flow**. In this post we look at both, at the small PIN called the **transaction code**, and at how you choose and configure each flow in EUDIPLO.

## The problem: one QR code, two very different situations

[![Two situations side by side. Left: a member logged in to the club portal; the club already knows them and has the data ready. Right: someone scans a QR code on a poster; the club does not know who they are and has to find out first.](/blog/pre-authorized-vs-authorization-code/1-two-situations.svg)](/blog/pre-authorized-vs-authorization-code/1-two-situations.svg)

Every OID4VCI issuance starts the same way. The issuer creates a **credential offer** and shows it to the user as a QR code or a link. The wallet reads the offer, gets an **access token**, and uses it to request the credential.

The interesting part is the step in the middle. What does the wallet have to show to get that access token? That depends on what the issuer already knows.

## Two obvious answers, and why they fall short

**A. Always ask the user to log in.** It is safe: whoever logs in gets *their* credential. But the member in the portal has just logged in. Making them log in again, this time from the wallet on their phone, is annoying, and some issuers have no login page the wallet could use at all. A university office that has just checked someone's passport at the counter does not want to send them to a login form.

**B. Always put a ready-made ticket in the QR code.** That is perfect for the portal: the club prepares the credential, puts a one-time ticket in the offer, and the wallet redeems it. But for the poster it is a disaster. A ticket in a public QR code means the first person to scan it gets the credential, with no idea whose data is inside.

Neither answer fits both situations. So OID4VCI has two flows, and the issuer picks one per offer.

## Flow 1: pre-authorized code, "we already know you"

In the **pre-authorized code flow**, the issuer has already done the authorization before the wallet shows up. The user is logged in to the portal, or they stood at a counter with their ID card, or they are a known customer in your CRM. Your backend knows who they are and which data goes into the credential.

So the offer carries a **pre-authorized code**: a one-time ticket. The wallet sends it straight to the token endpoint, gets an access token, and requests the credential. There is no login, no redirect, no browser.

[![Sequence diagram of the pre-authorized code flow. The member logs in to the portal. The portal's backend asks EUDIPLO for an offer with a pre-authorized code and shows it as a QR code. The wallet reads the offer, sends the pre-authorized code (and the PIN, if one is set) to the token endpoint, gets an access token and requests the credential.](/blog/pre-authorized-vs-authorization-code/2-pre-authorized-flow.svg)](/blog/pre-authorized-vs-authorization-code/2-pre-authorized-flow.svg)

This is the simplest flow there is, and it is the right one whenever your backend can say "this offer is for this person" when it creates the offer.

### The weak spot: whoever holds the offer gets the credential

The pre-authorized code is a *bearer* ticket. It does not know whose phone it ends up on. Anyone who has the offer can redeem it.

Usually that is fine: the QR code is on the screen of someone who is logged in. But offers travel. They get sent by email, shown on a shared screen in an office, photographed over someone's shoulder, or forwarded by mistake. If the credential is valuable, "whoever scans first" is not good enough.

### The transaction code: a second key on a second channel

That is what the **transaction code** (`tx_code`) is for. It is a short code, typically a PIN, that the user must type into the wallet before the pre-authorized code is accepted. The important part is *how it travels*: on a **different channel** than the offer. The offer is on the screen or in an email; the PIN goes by SMS, is printed on a letter, or is read out at the counter.

[![Three cases. Without a PIN, someone who photographs the QR code redeems it and gets the credential. With a PIN sent by SMS, the attacker has the QR code but not the PIN, so the token endpoint refuses. After too many wrong attempts the pre-authorized code is invalidated, so even the right PIN no longer works.](/blog/pre-authorized-vs-authorization-code/3-transaction-code.svg)](/blog/pre-authorized-vs-authorization-code/3-transaction-code.svg)

Now an attacker needs two things that travel apart: the offer *and* the code. The offer tells the wallet that a code is needed, how long it is, and whether it is digits only, so the wallet can show the right input field and a hint such as "Enter the PIN we sent you by SMS".

A short PIN can be guessed if you can try often enough. So the issuer counts wrong attempts and, after a few, throws the pre-authorized code away. Then even the right PIN no longer works, and the user needs a new offer.

The transaction code makes a stolen offer useless. It does *not* tell the issuer who the user is. If you don't know that yet, you need the other flow.

## Flow 2: authorization code, "prove who you are first"

In the **authorization code flow**, the wallet first sends the user to an **authorization server**, where they prove who they are. Only after that does the wallet get an access token. This is the same OAuth 2.0 flow you use whenever an app says "Sign in with …", with a few extra protections that OID4VCI wallets use: the request is pushed to the server first (PAR), bound to the wallet with PKCE and, usually, DPoP.

[![Sequence diagram of the authorization code flow. The wallet reads the offer, which carries an issuer_state instead of a code. It sends a pushed authorization request to the authorization server. The user proves who they are, by logging in at the club's identity provider or by presenting their PID. The authorization server returns an authorization code, the wallet exchanges it for an access token and requests the credential. Only then does the issuer look up the claims for the person who logged in.](/blog/pre-authorized-vs-authorization-code/4-authorization-code-flow.svg)](/blog/pre-authorized-vs-authorization-code/4-authorization-code-flow.svg)

How the user proves who they are is up to the issuer. Common choices:

- **A login** at the issuer's identity provider, such as Keycloak or Entra ID. The club member types their portal username and password.
- **A presentation** of a credential the wallet already holds, for example the PID (the national identity credential in the EUDI Wallet). The user doesn't need any account with the issuer.

Two more differences matter:

- **The offer carries no ticket.** Instead of a code, it carries an `issuer_state`, a random value that connects the authorization request back to the offer. A photo of the QR code is worthless on its own: the attacker would still have to log in as the user.
- **The claims are looked up afterwards.** In the pre-authorized flow the issuer can have the data ready when it creates the offer, because it knows the user. In the authorization code flow it only learns who the user is during authorization, so it fetches the claims for that person when the wallet requests the credential.

The cost is a longer flow: the wallet opens a browser or a presentation request, and the user has to do something. For the poster in the entrance hall, that is exactly what you want.

## Which one should I pick?

[![A decision tree. Does your backend already know who the user is when it creates the offer? Yes: pre-authorized code with the built-in server; and could the offer reach someone else? Then add a transaction code. No: authorization code; with a login at your identity provider use the chained server, with your own OAuth server the external server, with a PID presentation the oid4vp server.](/blog/pre-authorized-vs-authorization-code/5-which-flow.svg)](/blog/pre-authorized-vs-authorization-code/5-which-flow.svg)

Ask one question: **when your backend creates the offer, does it already know who the user is?**

- **Yes**, because they are logged in to your portal, stood at your counter, or are already in your system: use the **pre-authorized code**. Add a **transaction code** if the offer could reach someone else, for example because you send it by email or the credential is valuable.
- **No**, because the offer is public, printed or sent to someone you haven't identified: use the **authorization code**, with whatever proof of identity fits: a login you already run, or a PID presentation.

## How it works in EUDIPLO

In EUDIPLO you configure the possible authorization servers once, per tenant, and pick the flow per offer.

### 1. Configure the authorization servers

Authorization servers are the `authorizationServers` entries of the [issuance configuration](https://docs.eudiplo.dev/issuance/issuance-configuration). There are four types:

| Type | How the user proves who they are | Flows |
| --- | --- | --- |
| `built-in` | Not at all (optionally an experimental interactive authorization in the wallet) | Pre-authorized code; authorization code, also started by the wallet without an offer |
| `chained` | Login at an upstream OpenID provider such as Keycloak, brokered by EUDIPLO | Authorization code offer |
| `external` | Your own OAuth 2.0 server issues the tokens | Authorization code offer |
| `oid4vp` | Presentation of a credential the wallet already holds, such as a PID | Authorization code offer |

A new tenant starts with one built-in server. For the poster, the club adds a server that logs users in at its Keycloak:

```json
{
    "authorizationServers": [
        { "type": "built-in", "id": "issuer-built-in" },
        {
            "type": "chained",
            "id": "member-login",
            "upstream": {
                "issuer": "https://login.brightwater.example/realms/members",
                "clientId": "eudiplo-chained-as",
                "clientSecret": "change-me",
                "scopes": ["openid", "profile"]
            },
            "requireDPoP": true
        }
    ]
}
```

Store it with `POST /api/issuer/config`. EUDIPLO publishes every enabled entry in the credential issuer metadata, so wallets know which servers exist. A PID-based login instead would be `{ "type": "oid4vp", "id": "pid-login", "presentationConfigId": "pid", "requireDPoP": true }`.

### 2. Pre-authorized: create the offer with the data and a PIN

From the portal's backend, the member is known, so the request carries the claims directly and a transaction code. Both stay in EUDIPLO; the offer the wallet sees contains neither:

```bash
curl -X POST "$EUDIPLO_URL/api/issuer/offer" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "response_type": "uri",
    "flow": "pre_authorized_code",
    "credentialConfigurationIds": ["membership"],
    "credentialClaims": {
      "membership": { "type": "inline", "claims": { "name": "Max", "member_id": "M-001" } }
    },
    "tx_code": "4711",
    "tx_code_description": "Enter the PIN we sent you by SMS",
    "offerLifetimeSeconds": 600
  }'
```

EUDIPLO answers with the offer `uri` to show as a QR code, and a `session` ID to follow the issuance. A few things it does for you:

- **Only the built-in server redeems pre-authorized codes.** So keep it as the first enabled entry, as above, or name it in the offer's `authorization_server`.
- **The transaction code is your choice, the delivery is your job.** EUDIPLO advertises the code's length and its `input_mode` (`numeric` for digits only, otherwise `text`), and shows `tx_code_description` as the hint. Sending the code by SMS, letter or at the counter is up to you.
- **Wrong codes are counted.** A wrong code answers `invalid_grant`. After `txCodeMaxAttempts` failed attempts (in the issuance configuration, 5 by default), the pre-authorized code is invalidated and even the correct code is rejected.
- **Offers are single use and can expire.** The offer URI can be resolved once, and the code can be redeemed once. `offerLifetimeSeconds` limits how long the offer can be redeemed at all.

### 3. Authorization code: create the offer, let the server find out who it is

For the poster, the backend doesn't know the user, so the offer only names the credential and the authorization server:

```bash
curl -X POST "$EUDIPLO_URL/api/issuer/offer" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "response_type": "uri",
    "flow": "authorization_code",
    "credentialConfigurationIds": ["membership"],
    "authorization_server": "member-login"
  }'
```

The offer now carries an `issuer_state`, a random value of the offer (not the session ID). The wallet sends it along in its pushed authorization request, so EUDIPLO can tie the login back to this offer. EUDIPLO requires PKCE with `S256` for every authorization code, and with `dPopRequired` (on by default) the credential endpoint accepts only DPoP-bound tokens.

One practical point for the poster: an offer is meant for one issuance, and its URI can be resolved only once. So don't print the offer itself, or only the first visitor gets a card. Print a link to a page on the club's website that creates a fresh offer for everyone who opens it.

The claims come in when the wallet requests the credential. EUDIPLO calls your [attribute provider](https://docs.eudiplo.dev/issuance/attribute-provider) with the identity from the login: for a chained server, the `iss` and `sub` of the upstream user and the claims of their tokens; for an `oid4vp` server, the claims the user presented. Your attribute provider looks up the member and returns the membership data.

If your own OAuth server should issue the tokens instead, use an `external` entry. EUDIPLO then validates its JWT access tokens and expects it to copy the offer's `issuer_state` into a claim of the token, so the token can be matched to the offer. List this server as the first enabled entry and leave `authorization_server` out of its offers: EUDIPLO 11.3.0 refuses the server's tokens for an offer that names it. Pre-authorized offers should then name the built-in server.

## Takeaways

- OID4VCI has two issuance flows, and the difference is whether the issuer knows the user *before* the wallet shows up.
- **Pre-authorized code:** your backend already knows the user. The offer carries a one-time ticket; the wallet redeems it without a login.
- That ticket works for whoever has the offer. A **transaction code**, sent on a second channel, makes a stolen offer useless, and EUDIPLO invalidates the code after too many wrong attempts.
- **Authorization code:** the user proves who they are first, by logging in or by presenting a credential such as the PID. The offer carries only an `issuer_state`, and the claims are fetched for the person who authenticated.
- In EUDIPLO you configure authorization servers once (`built-in`, `chained`, `external`, `oid4vp`) and choose with `flow` and `authorization_server` on each offer.

## Try it yourself

- [Issuance overview](https://docs.eudiplo.dev/issuance/) has a table of which flow and authorization server fits which situation
- [Your first credential](https://docs.eudiplo.dev/cookbooks/first-credential) issues a credential with a pre-authorized offer
- [Issue a credential after login](https://docs.eudiplo.dev/cookbooks/issue-after-login) sets up the authorization code flow with Keycloak and an attribute provider
- [Credential offers](https://docs.eudiplo.dev/issuance/credential-offers) and [Authorization servers](https://docs.eudiplo.dev/issuance/authorization-servers) are the reference for every field used above
- Specification: [OpenID for Verifiable Credential Issuance 1.0](https://openid.net/specs/openid-4-verifiable-credential-issuance-1_0.html)

If you want to know who trusts whom once the credential is in the wallet, read [Trust, explained](/blog/trust-explained/).
