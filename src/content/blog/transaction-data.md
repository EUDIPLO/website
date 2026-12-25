---
title: "Not just who you are, but what you agree to: transaction data"
description: A login proves who you are. A payment needs proof that you approved this amount for this payee. How OpenID4VP transaction data binds a presentation to a transaction, and how EUDIPLO checks it.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, payments]
image:
  src: transaction-data.webp
  alt: "Illustration: A phone shows a purchase, a tent and a coin, with a green approve button. A gold chain ties the phone to a paper receipt for the same purchase, stamped with a seal, while Diplo watches."
draft: true
---

Alice buys a tent from Example Shop for €49.99. At checkout, her bank wants her to confirm the payment with her wallet. She opens the wallet, sees a request from her bank, taps "Share" and confirms with her fingerprint. Done.

But what exactly did she confirm? If the wallet only proved "this is Alice, and she holds a card from Northwind Bank", the bank knows *who* was there. It doesn't know *what* she agreed to. The same proof fits €49.99 to Example Shop just as well as €4,999 to someone else.

This post explains why a login is not enough for a payment or a contract, why the obvious fixes fall short, and how **transaction data** in OpenID4VP closes the gap. At the end we show how EUDIPLO sends it and checks it for you.

## The problem: a presentation proves who, not what

When a wallet presents a credential, it sends two things. The credential itself, signed by its issuer, says "this card belongs to Alice". A second, small signature from a key that only Alice's wallet holds says "and it's really Alice's wallet presenting it, right now, to you". For SD-JWT VC credentials, that second signature is the **key binding JWT**. It covers the verifier's identifier (the audience) and a random `nonce` from the request, so the presentation can't be replayed to another verifier or reused later.

That's everything you need for a login. It's not enough for a payment. Nothing in the presentation says which amount, which payee or which order Alice saw.

[![Alice's wallet presents her payment credential with a valid key binding signature. Between the shop page and the bank, the amount changes from €49.99 to Example Shop into €4,999 to an unknown account. The bank sees a valid presentation either way and can't tell which transaction Alice approved.](/blog/transaction-data/1-the-problem.svg)](/blog/transaction-data/1-the-problem.svg)

So if anything between the checkout and the bank changes the amount (a manipulated web page, malware in the browser, a bug in an integration), the bank has a perfectly valid proof of identity and no proof of consent. Payment rules ask for exactly that missing piece: strong customer authentication for a payment has to be linked to the amount and the payee. Contracts, mandates and other "I agree to this" moments have the same need.

## Three obvious answers, and why they fall short

[![Three naive approaches: log in first and pay afterwards, which proves nothing about the payment; put a hash of the amount into the nonce, which the user never sees; or show a confirmation page on the shop's website, which the attacker controls as well.](/blog/transaction-data/2-naive-approaches.svg)](/blog/transaction-data/2-naive-approaches.svg)

**A. Log in with the wallet, then pay in the session.** This is how most websites work today. The wallet proves who Alice is, and the payment happens later in a browser session. But the proof was made *before* the amount was even known. Whoever controls the session afterwards can pay whatever they like.

**B. Hide the amount in the nonce.** The verifier could derive the `nonce` from the transaction, for example as a hash of amount and payee. Then the signature covers the transaction, technically. But the wallet shows nothing of it: a nonce is an opaque random string to the wallet and to Alice. The proof says "the wallet signed this value", not "Alice saw €49.99 and agreed". The person approving never sees what they approve.

**C. Show a confirmation page first.** "Pay €49.99 to Example Shop? [Confirm]". It's useful, but it runs in the same browser or app that we can't fully trust. If an attacker can change the request, they can change the page too. And the click produces nothing a bank could check later.

What we want: the details shown on a screen the user trusts (their own wallet), and a signature from the user's key over exactly those details.

## The idea: show it in the wallet, sign its hash

OpenID4VP, the protocol a verifier uses to request credentials from a wallet, has a parameter for this: [`transaction_data`](https://openid.net/specs/openid-4-verifiable-presentations-1_0.html#name-transaction-data). It works in three steps.

1. **The verifier puts the transaction into the signed request.** Each entry is a small JSON object with a `type`, the credentials that may authorize it (`credential_ids`) and the details, such as amount, currency and payee. It's sent base64url-encoded.
2. **The wallet shows the details to the user.** Not the shop, not the browser, but the wallet app on Alice's phone displays "Pay €49.99 to Example Shop". A wallet must reject a request with a transaction data type it doesn't understand, so it can't silently skip what it can't display.
3. **The wallet signs a hash of exactly that entry.** When Alice confirms, the wallet computes a hash (by default SHA-256) of the encoded entry and puts it into `transaction_data_hashes` in the key binding JWT, next to the `nonce` and the audience. Alice's key signs all of it together.

[![The request carries a transaction data entry for €49.99 to Example Shop. The wallet decodes it and shows it to Alice. After she confirms, the wallet puts the SHA-256 hash of the encoded entry into the key binding JWT, together with the nonce and audience, and signs it with the holder key. The verifier computes the hash of the entry it sent and compares.](/blog/transaction-data/3-binding.svg)](/blog/transaction-data/3-binding.svg)

The verifier knows what it sent. It computes the same hash and compares it with the one in the signed key binding JWT. If someone changed even one digit of the amount on the way, the hashes don't match.

Now the proof says something much stronger: **the holder of this credential saw these exact details in their wallet and approved them**, for this verifier, this one time.

### Who is trusted for what

Transaction data doesn't make the verifier trustworthy. A dishonest verifier can still *ask* for a payment Alice doesn't want; the protection is that Alice sees it in her wallet before she signs. The wallet's job is to show what's really in the request, and it knows whom it's talking to from the verifier's access certificate (see [Trust, explained](/blog/trust-explained/)). The verifier's job is to check that the returned hash belongs to what it asked for.

### Standard types: payments, logins, mandates

An entry's `type` tells the wallet how to display it, so verifiers and wallets need to agree on types. For strong customer authentication (SCA) in the EUDI Wallet, the technical specification TS12 defines a set of types, for example:

| `type` | Used for |
| --- | --- |
| `urn:eudi:sca:payment:1` | confirming a payment |
| `urn:eudi:sca:login_risk_transaction:1` | a login or another risky action |
| `urn:eudi:sca:account_access:1` | access to an account |
| `urn:eudi:sca:emandate:1` | an electronic mandate |

TS12 also asks more of the key binding JWT. SCA means two independent factors, so the wallet has to say in `amr` which ones it used, from at least two of the categories *knowledge* (a PIN), *possession* (the device key) and *inherence* (a fingerprint).

## Transaction data in EUDIPLO

EUDIPLO is the verifier side: it builds and signs the request, and it checks the response. Your backend only says what the transaction is.

### Send it with the request

Set `transaction_data` either in the presentation configuration, for transactions that are always the same, or per request in `POST /api/verifier/offer`. For payments it's usually per request, because every order has its own amount:

```json
{
    "response_type": "uri",
    "requestId": "payment-confirmation",
    "transaction_data": [
        {
            "type": "urn:eudi:sca:payment:1",
            "credential_ids": ["payment_credential"],
            "payload": {
                "transaction_id": "order-4711",
                "payee": { "name": "Example Shop", "id": "merchant-001" },
                "currency": "EUR",
                "amount": 49.99
            }
        }
    ]
}
```

`payment_credential` is the ID of a credential query in the configuration's DCQL query. EUDIPLO encodes each entry and adds it to the signed request; you never compute a hash yourself. For TS12 types, the credential has to play along: its type metadata must list the transaction types it may authorize, otherwise a wallet that follows TS12 refuses.

The request's list replaces the configured one for this session; the two are not merged. An optional `transaction_data_hashes_alg` per entry lets the wallet use `sha-384` or `sha-512` instead of the default `sha-256`.

### Mistakes are caught before a wallet sees them

When you save the configuration or create the request, EUDIPLO answers `400` if an entry can't be checked later:

- `credential_ids` is empty, or names an ID that isn't a query in the DCQL query,
- it names an `mso_mdoc` query. EUDIPLO checks transaction data in SD-JWT VC presentations only, so every referenced query must be `dc+sd-jwt`,
- a TS12 type (`urn:eudi:sca:…`) is unknown, or its `payload` is incomplete. A payment, for example, needs `transaction_id`, `payee.name`, `payee.id`, `currency` (three upper-case letters) and a numeric `amount`.

ISO 18013-7 requests can't carry transaction data at all, so EUDIPLO refuses them with `400` too. Otherwise the session would complete without the holder ever authorizing the transaction.

### What EUDIPLO checks in the response

[![EUDIPLO's checks: your backend creates the request with transaction data; EUDIPLO validates it and sends it signed; the wallet shows it and signs the hash; EUDIPLO verifies the credentials, then for every entry finds a presented SD-JWT VC it references, compares the hash, and checks the TS12 rules. On success, the session and webhook carry the transaction data; on any mismatch the session is failed.](/blog/transaction-data/4-eudiplo-checks.svg)](/blog/transaction-data/4-eudiplo-checks.svg)

After the usual checks (issuer signature, trust, holder binding, status, requested claims), EUDIPLO checks the transaction data:

- **Every entry is authorized.** At least one presented SD-JWT VC that the entry references must carry the entry's hash in its key binding JWT. If the entry references two credentials, one hash is enough, as OpenID4VP intends.
- **The hash fits exactly.** It's computed over the base64url-encoded entry exactly as it was sent, with an algorithm the entry allows.
- **No extra hashes.** A hash that matches no entry for that credential, such as data EUDIPLO never sent, fails the response. So do two identical entries sharing one hash: each entry needs its own.
- **TS12 rules.** For `urn:eudi:sca:` entries, the key binding JWT also needs a `jti`, the request's `response_mode`, `transaction_data_hashes_alg` set to `sha-256`, and an `amr` with factors from at least two categories.

If anything is missing or doesn't match, the session is `failed`, with the reason in its outcome. On success, the session and the webhook contain the `transaction_data` that was sent, next to the verified claims. Your backend matches it to its order, for example by `transaction_id`, and only then books the payment.

## Takeaways

- A presentation proves who the holder is and that it's fresh. On its own, it says nothing about what they agreed to.
- Logging in first, hiding the amount in the nonce or showing a confirmation page all leave a gap: either the user doesn't see the details, or the details aren't signed.
- OpenID4VP transaction data puts the details in the request, has the wallet show them, and binds a hash of them into the holder's signature.
- TS12 defines standard types for payments, logins, account access and mandates, and asks for two authentication factors.
- In EUDIPLO you add `transaction_data` to a configuration or a request. EUDIPLO rejects entries it couldn't check, verifies every hash, and hands the confirmed transaction to your backend.

## Try it yourself

- Reference: [Transaction data](https://docs.eudiplo.dev/presentation/transaction-data)
- Reference: [Create presentation requests](https://docs.eudiplo.dev/presentation/requests)
- Reference: [Receive results](https://docs.eudiplo.dev/presentation/receive-results)
- Specification: [OpenID4VP 1.0, transaction data](https://openid.net/specs/openid-4-verifiable-presentations-1_0.html#name-transaction-data)
