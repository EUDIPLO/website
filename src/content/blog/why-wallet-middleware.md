---
title: "Why your backend shouldn't speak wallet protocols itself"
description: Your application wants to say "issue this" or "check that" and get JSON back. What sits between that wish and an EUDI Wallet, what EUDIPLO takes over, and why it runs on your own server.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, integration, self-hosting]
image:
  src: why-wallet-middleware.webp
  alt: "Illustration: A server exchanges one simple pair of arrows with a box full of gears, and the box handles many dashed connections to a phone with a credential. Diplo watches from the left."
draft: true
---

A coworking company, let's call it Deskhaven, wants two things. New members should get a membership card in their EUDI Wallet. And the door app at each location should check that card when someone walks in.

The backend team at Deskhaven knows REST, JSON and a database. Their wish list is short:

- "Issue a membership card to this person, with this name and this member number."
- "Check the card of whoever is at the door, and tell me the member number."

Both sound like one API call each. In this post we look at what actually sits behind those two sentences, why it is a bad idea to build that into every backend, and how EUDIPLO takes that layer over while the data stays on your own server.

## The problem: one sentence, a dozen protocol steps

The wallet doesn't understand "check the membership card". It understands **OpenID for Verifiable Presentations** (OID4VP). For issuing, it understands **OpenID for Verifiable Credential Issuance** (OID4VCI). The credential itself comes in one of two formats: **SD-JWT VC**, a JSON-based format, or **mdoc**, a binary CBOR format from the ISO standard for mobile driving licences.

Here is roughly what "check the membership card" means once you write it down:

[![At the top, the backend's wish: one call that asks for membership-check and gets back the name and member number. Below the surface, eleven steps. Before the wallet answers: sign a request object with the access certificate, attach the registration certificate, write a DCQL query that names the trusted issuers, create a fresh encryption key for the answer, serve the request and show a QR code or link. After the wallet answers: decrypt the answer and parse the SD-JWT VC or mdoc, verify the issuer's signature and certificate chain, check the issuer against current trust lists, check the holder binding, check the status list, compare the claims with the query and bind the session. Skip one, and a replayed, forged or revoked card gets through.](/blog/why-wallet-middleware/1-below-the-surface.svg)](/blog/why-wallet-middleware/1-below-the-surface.svg)

Each of these steps is security-relevant. Skip the nonce check and someone can replay an old presentation. Skip the trust list and a self-made "membership card" from a laptop passes. Skip the status list and a cancelled membership still opens the door. (If you want to know who has to trust whom and why, our post [Trust, explained](/blog/trust-explained/) walks through it.)

Issuing is no shorter. The wallet expects issuer metadata, a token endpoint with single-use codes, PKCE and often DPoP, proofs that it holds a key, perhaps a **wallet attestation** that shows the wallet app is genuine, a credential signed with the right certificate chain, and a **status list** entry so the card can be revoked later.

### And it keeps moving

These are young standards. OID4VCI and OID4VP are at version 1.0. SD-JWT VC and the Token Status List are only now turning from IETF drafts into RFCs. The **High Assurance Interoperability Profile** (HAIP) picks the options that wallets, issuers and verifiers must support, and ETSI writes the formats for trust lists and qualified attestations. Wallets follow each new version on their own schedule.

You can see the pace in EUDIPLO's own upgrade guides. The guide from 10.x to 11.0 lists dozens of changes. Several of them come straight from specifications, such as deferred credential responses that now follow OID4VCI 1.0, and managed trust lists that publish ETSI TS 119 602 scheme information. Every team that builds the protocols itself has to keep up with this, too.

## Two obvious answers, and why they fall short

[![Three options compared in three rows. Build it in your backend: your team speaks the protocols in every application, the wallet's answer is decrypted on your server, and your team follows every specification change. Hosted verification service: the provider speaks the protocols, the answer is decrypted on the provider's server, and the provider follows the changes. Self-hosted middleware like EUDIPLO: EUDIPLO speaks the protocols, the answer is decrypted on your server, and the project follows the changes while you install the upgrades.](/blog/why-wallet-middleware/2-three-options.svg)](/blog/why-wallet-middleware/2-three-options.svg)

**A. Build it into your backend.** Pick a few libraries and write the rest yourself. It works for a demo. But the protocol code ends up inside your product, next to the business logic. A second application, say the billing system that wants to check a company's credential, builds it again. Each copy has to stay current with every specification change and every wallet quirk. Most of that work has nothing to do with what Deskhaven sells.

**B. Use a hosted verification service.** Someone else runs the protocols and sends you the result. That is easy to start with. But the wallet encrypts its answer to the service, not to you. The service decrypts it, so names, birth dates and identity data pass through a third party's servers. You need a data processing agreement for that and you depend on their availability.

What we want is the convenience of B, with the data staying where it would be in A.

## The idea: a protocol layer you run yourself

Split the work along one line. Your application decides **what** and **why**. A separate service handles **how**.

[![Three lanes. Your application decides which credential and which claims, applies the business rules, shows the QR code or redirects, and stores what it needs. It talks to EUDIPLO over HTTP and JSON. EUDIPLO speaks OID4VCI and OID4VP, handles SD-JWT VC and mdoc, signs with keys and certificates, checks trust lists and status lists, checks wallet and key attestations, and manages sessions, encryption, PKCE and DPoP. It talks to the wallet over OID4VCI and OID4VP. The wallet holds credentials and asks the user for consent.](/blog/why-wallet-middleware/3-who-does-what.svg)](/blog/why-wallet-middleware/3-who-does-what.svg)

- **Your application** knows who its members are, what a valid membership means, and what happens next: open the door, book a desk, send an invoice. It sees JSON in and JSON out.
- **The middleware** knows every protocol detail, holds the signing keys, checks trust and revocation, and keeps track of each wallet session. It knows nothing about your business.
- **The wallet** holds the credentials and asks the user for consent. It doesn't care who is behind the middleware.

Because the middleware is a separate service, one instance can serve many applications. And because you run it yourself, the wallet's encrypted answer is opened on your own server.

## How it works in EUDIPLO

EUDIPLO is that layer. It is an open-source backend that you run as a container, with optional PostgreSQL, S3-compatible storage and an external key store. Your application calls its management API with JSON. EUDIPLO speaks OID4VCI and OID4VP with the wallet, issues and verifies SD-JWT VC and mdoc credentials, publishes and checks status lists, and checks issuers against trust lists. The result comes back by webhook, server-sent events or polling.

### Once: configuration

Some things you set up once, in the Web Client, with the CLI or through the API: the credential type (`membership`), the presentation request (`membership-check`) with the trust lists it accepts, and the keys and certificates EUDIPLO signs with. Then you give your backend its own API client, with only the roles it needs and only the configurations it may use:

```bash
curl -s -X POST "$EUDIPLO/api/client" \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{
    "clientId": "membership-backend",
    "roles": ["issuance:offer", "presentation:request"],
    "allowedIssuanceConfigs": ["membership"],
    "allowedPresentationConfigs": ["membership-check"]
  }'
```

The backend gets a token with its client ID and secret at `POST /api/oauth2/token`. A request for any other configuration is refused with `403`.

### Every day: two calls and a webhook

[![A sequence between your backend, EUDIPLO and the wallet. The backend sends POST /api/verifier/offer and gets back a uri, a crossDeviceUri and a session ID. The backend shows the QR code. The wallet fetches the signed request over OID4VP and sends its encrypted answer. EUDIPLO decrypts and verifies it and checks trust and status. Then it sends the backend a webhook with the status and the claims as JSON. Only the two middle steps use the wallet protocol; everything your backend sees is JSON.](/blog/why-wallet-middleware/4-two-calls.svg)](/blog/why-wallet-middleware/4-two-calls.svg)

To check a card at the door, the backend asks for a presentation request:

```bash
curl -s -X POST "$EUDIPLO/api/verifier/offer" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{ "response_type": "uri", "requestId": "membership-check" }'
```

The answer contains `uri` (for a wallet on the same device), `crossDeviceUri` (to show as a QR code) and `session`. The door app shows the QR code. When the member has approved in the wallet, EUDIPLO calls the backend's webhook. Shortened, the body looks like this (the full body also has an `event_id` to recognise repeats and an `outcome` with the result of each check):

```json
{
  "type": "presentation.result",
  "status": "completed",
  "credentials": [
    {
      "id": "membership",
      "values": [{ "vct": "urn:example:membership:1", "name": "Max", "member_id": "M-001" }]
    }
  ],
  "session": "0b6f3a8e-6d0c-4b8e-9a63-2f1c5d7e9a10"
}
```

By the time this arrives, EUDIPLO has decrypted the answer, checked the signature, the issuer against the trust lists, the holder binding and the status list, and compared the claims with the query. If any check fails, the webhook says `failed`, with a machine-readable code such as `trust_chain_not_trusted`, and contains no credentials at all.

Issuing a card is one call too:

```bash
curl -s -X POST "$EUDIPLO/api/issuer/offer" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "response_type": "uri",
    "flow": "pre_authorized_code",
    "credentialConfigurationIds": ["membership"],
    "credentialClaims": {
      "membership": { "type": "inline", "claims": { "name": "Max", "member_id": "M-001" } }
    }
  }'
```

EUDIPLO checks the claims against the credential configuration and returns a `uri` for the wallet. Instead of sending the claims in the offer, your backend can also run an **attribute provider**: an endpoint EUDIPLO calls at the moment the wallet asks for the credential.

If you prefer code to `curl`, `@eudiplo/sdk-core` wraps the same calls and fetches and renews the token for you.

### What EUDIPLO doesn't do

EUDIPLO implements the protocols of the EUDI Wallet ecosystem and nothing beyond them. W3C VCDM formats such as `jwt_vc_json` are not supported, and neither are offline presentations over Bluetooth or NFC. The [standards support matrix](https://docs.eudiplo.dev/reference/protocols) lists exactly what is in and what is out.

## Your server, your data

[![Two panels. On the left, a hosted service: the wallet's encrypted answer goes to the provider's servers and is decrypted there, so names and birth dates pass a third party before the claims reach your backend. On the right, self-hosted EUDIPLO: the wallet encrypts its answer to a key made for this session, and EUDIPLO decrypts and verifies it inside your own infrastructure, stores it encrypted with AES-256-GCM, and sends your backend the result by webhook. Claims are cleared after SESSION_TTL, 24 hours by default, and signing keys can stay in your own key store.](/blog/why-wallet-middleware/5-where-data-lives.svg)](/blog/why-wallet-middleware/5-where-data-lives.svg)

The wallet never sends a presentation in plain text to EUDIPLO. For every session, EUDIPLO creates a fresh key pair, and the wallet encrypts its answer to that key. EUDIPLO doesn't accept unencrypted answers. Since EUDIPLO runs on your infrastructure, the answer is opened there and nowhere else.

What happens to the data afterwards is up to you as well:

- **Encrypted at rest.** Session data, including presented credentials, and secrets in the configuration are stored encrypted with AES-256-GCM.
- **Deleted on schedule.** A cleanup job clears claims after `SESSION_TTL` (24 hours by default) and presented credentials after their own retention period. Each tenant can set its own periods for both. Webhook events contain the presented claims too, and EUDIPLO keeps them for 7 days by default (`WEBHOOK_EVENT_RETENTION`).
- **Keys in your key store.** Signing keys can live in Vault, AWS KMS, a PKCS#11 device or another external key store. Then EUDIPLO only sends data to be signed, and the private key never leaves the key store.
- **Separate tenants.** One instance can serve several applications or organisations. Each tenant has its own keys, configuration and sessions, and a token only reaches its own tenant.

## What stays with you

A middleware layer doesn't make every decision for you. Some things only your organisation can do:

- **Decide what to ask for.** Which claims do you really need at the door? A member number is enough; a birth date is not needed. Ask for less, and you have less to protect.
- **Get your certificates.** Wallets want to know who is asking. In production you need an access certificate, and usually a registration certificate, from the registrar or operator of your ecosystem. EUDIPLO uses them; it can't issue them to itself.
- **Choose whom you trust.** Which trust lists count for which credential is a business decision. EUDIPLO enforces it.
- **Act on the result.** Open the door, book the desk, store the member number, and for same-device flows, check the `response_code` before you trust the browser session.
- **Run it.** Upgrades, backups, monitoring and the key store are part of operating EUDIPLO, as with any service you host yourself.

## Takeaways

- "Issue this" and "check that" each hide a dozen protocol steps, and every one of them matters for security.
- The standards behind them are young and still change. Building them into every backend means following every change in every backend.
- A hosted service takes the work away, but then the wallet's answer is decrypted on someone else's server.
- EUDIPLO is the protocol layer you run yourself: your backend sends and receives JSON, and the wallet's answer is decrypted on your server.
- You still decide what to ask for, whom to trust and what happens with the result.

## Try it yourself

- Introduction: [What is EUDIPLO?](https://docs.eudiplo.dev/)
- Cookbook: [Integrate EUDIPLO into your backend](https://docs.eudiplo.dev/cookbooks/integrate-backend), the calls of this post step by step, with `curl` and the SDK
- Reference: [Supported protocols](https://docs.eudiplo.dev/reference/protocols) and [Webhooks](https://docs.eudiplo.dev/reference/webhooks)
- Concepts: [Security model](https://docs.eudiplo.dev/concepts/security-model) and [Data retention](https://docs.eudiplo.dev/operate/data-retention)
- Running it: [Production on one VM](https://docs.eudiplo.dev/cookbooks/production-vm)
