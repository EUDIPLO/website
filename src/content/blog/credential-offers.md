---
title: "How a wallet learns that a credential is waiting: credential offers"
description: There is no inbox on the phone. How an issuer invites a wallet to pick up a credential with a QR code or a link, what the offer holds, why it is short-lived, and how EUDIPLO creates it.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, issuance]
image:
  src: credential-offers.webp
  alt: "Illustration: A QR code on an easel, marked with a small hourglass, is scanned by a phone that receives a new credential. Diplo peeks in from the right."
draft: true
---

You join a climbing club. At the front desk, the staff enter your details, and you pay. "Your membership card goes to your wallet," they say. You open the wallet app on your phone. Nothing is there. There is no inbox, no "new credential" notification, nothing to refresh.

The club has a credential ready for you. Your wallet is ready to receive it. But the two have never talked to each other, and neither knows how to reach the other. In this post we look at how that first contact works in the EU Digital Identity (EUDI) Wallet ecosystem: the **credential offer**. At the end we show how a backend creates offers with EUDIPLO.

## The problem: a wallet has no address

To send a letter, you need an address. To send an email, you need an email address. A wallet has neither.

That is on purpose. A wallet is an app on someone's phone. It has no account at the club, no public identifier and no number that every issuer could look up. If it had one, every issuer and every verifier would know the same identifier, and they could link everything you do with your wallet.

[![The issuer has a membership credential ready but no address to send it to. The phone has a wallet app but no inbox. A question mark sits between them.](/blog/credential-offers/1-no-address.svg)](/blog/credential-offers/1-no-address.svg)

There is a second problem. A credential in the EUDI Wallet is usually **bound to a key** that only the wallet holds. The issuer signs the credential together with the wallet's public key, so only that wallet can present it later. The issuer can't create the finished credential before the wallet has shown up and proven that it holds the key.

So the issuer can't just "send" a credential. It needs the wallet to come and get it.

## Three obvious answers, and why they fall short

**A. Email the credential as a file.** Email needs an address, and the credential needs the wallet's key. A file created before the wallet showed up can't be bound to it. Anyone who intercepts the email has the credential too.

**B. Push it to the wallet.** That needs a directory of wallets, run by someone, that knows which phone belongs to which person. Such a directory is exactly the central tracking point the EUDI Wallet is meant to avoid. It would also tie issuers to one wallet vendor's push service.

**C. Let the user type in the issuer's address.** The wallet could then connect to the club. But which credential should it ask for? And how does the club know that the person typing is the one who paid at the front desk, and not someone else who typed the same address?

What we want is the opposite direction: the issuer gives the user a small, one-time **invitation**, and the user hands it to their wallet. The wallet then contacts the issuer by itself.

## The idea: an invitation, not a delivery

A **credential offer** is that invitation. It is defined in [OpenID for Verifiable Credential Issuance](https://openid.net/specs/openid-4-verifiable-credential-issuance-1_0.html) (OID4VCI), the protocol EUDI wallets use to receive credentials. It tells the wallet three things:

- **who** is offering: the issuer's URL (`credential_issuer`), from which the wallet loads the issuer's metadata,
- **what** is offered: one or more credential types (`credential_configuration_ids`),
- **how** to get it: a grant, which is either a code the wallet can redeem right away, or a reference to send along when the user logs in first.

The offer itself is not the credential. It contains no name and no membership number. It is a ticket that says "come to this counter and ask for this".

[![The offer link openid-credential-offer://?credential_offer_uri=… points to a URL at the issuer. The wallet fetches it once and gets a small JSON with credential_issuer, credential_configuration_ids and grants. Grants hold either a pre-authorized code, with an optional transaction code, or an issuer_state for the authorization code flow.](/blog/credential-offers/2-anatomy.svg)](/blog/credential-offers/2-anatomy.svg)

The offer usually travels **by reference**. The link the user sees only carries a URL, `credential_offer_uri`, and the wallet downloads the actual offer from there. That keeps the link short, so the QR code stays easy to scan, and the offer's content never sits in a screenshot or a browser history.

### Two kinds of grants

How the wallet proves that it may redeem the offer depends on what the issuer already knows about the user.

- **Pre-authorized code.** The issuer already knows the user, like the club after the front desk. The offer contains a code, and the wallet exchanges it for an access token without any login. This is the shortest path, but it has a catch: **anyone who has the offer can redeem it.**
- **Authorization code.** The user still has to log in, for example at the issuer's identity provider, or prove who they are by presenting another credential. The offer only carries an `issuer_state`, a random value that ties the login back to this offer.

For pre-authorized offers, the issuer can add a **transaction code**: a short PIN the user has to type into the wallet. The PIN travels on a second channel, for example in an email or on the receipt, so a photo of the QR code alone is not enough.

## QR code or link: cross-device and same-device

The offer is a link that starts with `openid-credential-offer://`. That link can reach the wallet in two ways.

[![Left, cross-device: a laptop shows the club's web page with a QR code, and the phone's wallet scans it. Right, same-device: on the phone, the user taps a "Add to wallet" link on the club's page, and the phone opens the wallet app with the offer.](/blog/credential-offers/3-cross-vs-same-device.svg)](/blog/credential-offers/3-cross-vs-same-device.svg)

- **Cross-device.** The user is on a laptop, or standing at a counter with a screen. The issuer shows the offer as a **QR code**, and the user scans it with the wallet on their phone.
- **Same-device.** The user is already on their phone, for example in the club's app or website. The issuer shows the offer as a **link** (a deep link). When the user taps it, the phone opens the wallet app, which receives the offer.

It is the same offer in both cases. Only the way it reaches the wallet differs, so the issuer decides how to show it based on where the user is.

## Why an offer must be short-lived

A QR code on a screen can be photographed. A link can be forwarded, end up in a chat or in a log file. And with a pre-authorized code, whoever redeems the offer first gets the credential. So the offer is treated like a one-time ticket that runs out:

[![Four safeguards around an offer: it expires after a set lifetime; it can be fetched and redeemed only once; a transaction code sent on a second channel can be required; and the issuer can cancel it before a wallet redeems it.](/blog/credential-offers/4-safeguards.svg)](/blog/credential-offers/4-safeguards.svg)

- **Expiry.** An offer that nobody redeemed for ten minutes probably never will be. Letting it expire shrinks the window for anyone who found it.
- **Single use.** Once a wallet has redeemed the offer, a second wallet gets nothing. If the user's own wallet then fails, that is a sign that someone else came first.
- **Transaction code.** A stolen QR code without the PIN is useless, and too many wrong guesses lock the code.
- **Cancellation.** If an offer went to the wrong person, the issuer withdraws it.

None of this limits how long the **credential** is valid. The offer is the invitation; once the wallet has picked up the credential, the offer has done its job.

## Credential offers in EUDIPLO

EUDIPLO is the issuer's side of this conversation. Your backend asks EUDIPLO for an offer, shows it to the user, and EUDIPLO handles everything the wallet does afterwards.

[![Sequence: your backend calls POST /api/issuer/offer on EUDIPLO and gets uri and session back. It shows the uri as QR code or link. The wallet fetches the offer once, redeems the code for an access token and requests the credential. EUDIPLO issues it and the wallet sends a notification. EUDIPLO informs your backend with a webhook that carries your reference.](/blog/credential-offers/5-flow.svg)](/blog/credential-offers/5-flow.svg)

### Create the offer

A client with the `issuance:offer` role calls `POST /api/issuer/offer`. Here the climbing club's backend offers a membership credential right after sign-up:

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
    "offerLifetimeSeconds": 600,
    "tx_code": "4711",
    "tx_code_description": "The PIN on your receipt",
    "reference": "signup-7f3a91"
  }'
```

- `flow` picks the grant: `pre_authorized_code` when your backend already knows the user, `authorization_code` when the user logs in or presents a credential first.
- `credentialClaims` carries the values for this one person. They are validated when the offer is created, and they stay in EUDIPLO: the offer the wallet sees doesn't contain them. Instead of inline values, an [attribute provider](https://docs.eudiplo.dev/issuance/attribute-provider) can answer when the wallet arrives.
- `offerLifetimeSeconds` sets how long the offer can be redeemed. You can also set a default in the issuance configuration.
- `tx_code` sets the transaction code. EUDIPLO tells the wallet its length, whether it is numeric, and shows `tx_code_description` as a hint.

EUDIPLO answers with two values:

```json
{
    "session": "a6318799-dff4-4b60-9d1d-58703611bd23",
    "uri": "openid-credential-offer://?credential_offer_uri=https%3A%2F%2Feudiplo.example.com%2Fissuers%2Fmembership-demo%2Fvci%2Fcredential-offers%2F9b1e04c2-…"
}
```

`uri` is for the user: render it as a QR code, or use it as the target of an "Add to wallet" link. `session` is for your backend only. The last part of `credential_offer_uri` is a separate random value, not the session ID, so seeing the QR code reveals nothing your backend uses.

### What EUDIPLO enforces

You don't have to build the safeguards from the previous section yourself:

- **Expiry.** After `offerLifetimeSeconds`, the offer URL answers `404`, and the token endpoint rejects the code with `invalid_grant`. Without a lifetime on the offer or in the issuance configuration, an offer doesn't expire on its own and stays redeemable until the session is cleaned up (24 hours by default). So set one. That cleanup is also the upper limit: a lifetime of several days needs a longer session retention too.
- **Single use.** The offer URL can be fetched once; later fetches answer `404`. The code in it is redeemed once at the token endpoint. Some wallets load the offer twice; for those, the `ISSUER_MULTI_CONSUMPTION` setting allows repeated fetches.
- **Transaction code.** A wrong code answers `invalid_grant`. After five failed attempts (`txCodeMaxAttempts` in the issuance configuration), the code is invalidated, and even the correct PIN is rejected.
- **Cancellation.** `POST /api/session/{id}/cancel`, with an optional `reason`, withdraws an offer as long as no wallet has redeemed it.

### Follow the session

The `session` ID lets your backend follow what happens next. `GET /api/session/{session}` shows the status: `active` after the offer was created, `fetched` once the wallet received its first credential, then `completed` or `failed` when the wallet reports back, `expired` if nobody redeemed the offer in time, or `cancelled` if you withdrew it. A QR code on the screen does not mean the wallet received anything; wait for the session. If you'd rather be told than ask, name a [webhook endpoint](https://docs.eudiplo.dev/reference/webhooks) in the offer's `webhookEndpointId`, and EUDIPLO calls it when the wallet reports back.

### Your own reference

The `reference` field (up to 255 characters) stores an identifier from your own system with the session, such as a sign-up, order or case ID. EUDIPLO returns it in the session list and detail and sends it in the session's webhooks, so your backend can match an event to its own record without keeping a table of session IDs. Later, `GET /api/session?q=signup-7f3a91` finds the session again. The reference is also stored with the status entry of every credential issued for it, so you can still [revoke by reference](https://docs.eudiplo.dev/issuance/revocation) after the session is deleted.

One rule: the reference is stored in plaintext, stays when sessions are anonymized and is kept in the event register. Use an opaque ID, never a name or an email address.

## Takeaways

- A wallet has no address and no inbox on purpose, and a key-bound credential can't be created before the wallet shows up.
- So the issuer doesn't send the credential. It hands the user a **credential offer**, and the wallet comes to pick it up.
- An offer names the issuer, the credential types and a grant. It contains no personal data, and it usually travels by reference to keep the QR code small.
- The same offer works as a QR code (cross-device) or as a tapped link (same-device).
- A pre-authorized offer can be redeemed by whoever has it, so offers expire, work once, can require a PIN and can be cancelled.
- In EUDIPLO, one API call creates the offer, returns the link and a session to follow, and stores your own `reference` with it.

## Try it yourself

- Cookbook: [Issue a membership credential](https://docs.eudiplo.dev/cookbooks/first-credential)
- Reference: [Create credential offers](https://docs.eudiplo.dev/issuance/credential-offers)
- Background: [Issuance under the hood](https://docs.eudiplo.dev/concepts/issuance) and [Sessions](https://docs.eudiplo.dev/concepts/sessions)
- Specification: [OpenID for Verifiable Credential Issuance 1.0](https://openid.net/specs/openid-4-verifiable-credential-issuance-1_0.html)

Who decides whether a wallet should trust the club in the first place is a different question; [Trust, explained](/blog/trust-explained/) covers it.
