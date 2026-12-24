---
title: 'What "verified" actually means: receiving presentation results'
description: The wallet answers your server, not the page that asked. How your application learns the result, what EUDIPLO has checked by then, and the one check left to you.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, presentation]
image:
  src: receiving-results.webp
  alt: "Illustration: A phone sends a locked envelope to a server with a yellow check shield, and a green dashed arrow carries the result from the server to a laptop page with a green check mark."
draft: true
---

Picture an online shop for wine, Vinoteca Example. Before checkout, it needs to know that the customer is over 18. The checkout page shows a QR code. The customer scans it with the EU Digital Identity (EUDI) Wallet on their phone, taps "Share", and the wallet says "Done".

The checkout page on the laptop still shows the QR code. It hasn't heard a thing.

That is not a bug. The wallet never talks to the page that asked. In this post we look at where the answer actually goes, how your application finds out about it, and what "verified" means by the time it does. At the end we show how this works in EUDIPLO, including one check that only your application can do.

## The problem: the answer goes somewhere else

A presentation has three parties: the page that wants the data, the wallet that holds it, and the verifier's server that asks for it. With OpenID for Verifiable Presentations (OpenID4VP), the protocol EUDI Wallets use, the wallet fetches a signed request from the verifier's server and later posts its answer back to that server, at an address the request names.

The page in the browser is not part of that conversation. It may even be on a different device: the QR code is on the laptop, the wallet is on the phone.

[![The checkout page on the laptop shows a QR code. The wallet on the phone scans it, fetches the request from EUDIPLO and posts the encrypted answer to EUDIPLO. EUDIPLO verifies it, but the page on the laptop is still waiting. Something has to carry the result from EUDIPLO to the shop's backend and from there to the page.](/blog/receiving-results/1-two-channels.svg)](/blog/receiving-results/1-two-channels.svg)

So the application has two questions:

1. **How do I learn that an answer arrived?** The page can't just wait for a response; there is no response coming its way.
2. **What does the answer actually prove?** A wallet said "Done". Is the customer really over 18, or did someone send something that only looks like an answer?

## Why the obvious approaches fall short

**Let the wallet send the data to the page.** Then the page, running in the customer's browser, would have to check signatures, trust lists and revocation itself, with code the customer can change. And on a laptop there is no wallet to talk to.

**Let the page ask the verifier "is it done?"** That works, but how does the page prove which request is its own? If the page knows the session's ID and the verifier answers anyone who knows it, the ID becomes a password that sits in the browser, in links and in logs. And the page would need credentials for the verifier's API, which don't belong in a browser either.

**Trust the redirect.** On the phone, the wallet can send the browser back to the shop after it answered, to something like `https://shop.example.com/verified`. Arriving there feels like proof. It isn't: anyone can type that address. And as we will see, even a real redirect can arrive in the wrong browser.

What works is to split the job: the verifier's server receives and checks the answer, the application's **backend** learns the result from it, and the backend decides what the page may know.

## What has been checked before anyone hears "completed"

Before we look at how the result travels, let's look at what the result means. When EUDIPLO reports a presentation as `completed`, it has already done all of the following. If a check fails, the session is `failed` instead, with the reason and, for most checks, a stable code.

[![The checks EUDIPLO runs on a wallet's answer, from top to bottom: decrypt the response with the session's key and match its state; all requested credentials present; issuer signature and certificate chain valid; issuer on a trust list the request names; holder binding with the request's nonce and audience; status list says not revoked or suspended; type and claims as requested; transaction data signed. If all pass the session is completed, otherwise failed with a code such as trust_chain_not_trusted or credential_revoked.](/blog/receiving-results/2-checks.svg)](/blog/receiving-results/2-checks.svg)

1. **Encryption and state.** EUDIPLO only accepts encrypted answers. Every request gets a fresh key pair; the wallet encrypts to its public key, so only this session can read the answer. The answer must also return the request's `state`, which ties it to the session. An answer that can't be decrypted is turned away with an error, and the session keeps waiting, so the wallet can send it again.
2. **Completeness.** Every credential the request requires must be there.
3. **Signature and certificate chain.** The issuer's signature must be valid, and every certificate in its chain must be within its validity period.
4. **Issuer trust.** A valid signature only proves who signed, not that you should believe them. The issuer has to be on one of the trust lists the request names. Our post [Trust, explained](/blog/trust-explained/) covers how that works.
5. **Holder binding.** The credential is bound to a key in the holder's wallet. The wallet signs a short proof with that key over the request's **`nonce`**, a random value made for this request, and over the verifier as audience. That proves the credential is presented by the wallet it was issued to, and that this answer was made for *this* request. A presentation copied from another session fails here.
6. **Status.** The credential's status list must not say revoked or suspended. If the issuer's certificates name a revocation list, EUDIPLO checks that too.
7. **Type and claims.** The credential must be of a type the request asked for, with the requested claims disclosed, and with accepted values if the request named some. (The exception is the ISO 18013-7 protocol in the browser: there EUDIPLO checks the type, and the claims are yours to check.)
8. **Transaction data.** If the request carried transaction data, such as a payment to approve, the wallet's proof must cover it.

Each response can only be used once: the first answer that completes or fails a session wins, and a second answer for the same request is rejected.

So "verified" means more than "the signature checks out". It means: genuine, from an issuer you trust, still valid, presented by its holder, made for this request, and exactly what you asked for.

## Three ways to hear about the result

The result now sits in a **session** on the verifier's server. The backend has three ways to learn about it.

[![Three ways for the shop's backend to learn the result. Webhook: EUDIPLO posts the result to the backend. Event stream: the backend keeps a connection open and receives each status change. Polling: the backend asks every one or two seconds. In all three, the backend then tells the page; the page never holds the API token.](/blog/receiving-results/3-three-ways.svg)](/blog/receiving-results/3-three-ways.svg)

- **Webhook.** The verifier calls the backend with the result when the session ends. Nothing to wait for, but the backend needs an address the verifier can reach, and it has to cope with retries.
- **Event stream.** The backend opens a long-running connection and receives every status change of one session, as it happens. A good fit next to a QR code.
- **Polling.** The backend asks "is it done?" every second or two. Simple, and it works where nothing can reach the backend, at the cost of some extra requests.

In all three, the backend talks to the verifier with its own API credentials and then passes on to the page whatever the page needs. The page never holds the verifier's API token.

## The redirect that arrives in the wrong browser

On a single phone, there is a fourth channel: after answering, the wallet sends the browser back to the shop. That is a good user experience, and it hides a trap called **session fixation**.

[![Top: without a check, an attacker starts a request at the shop and sends its link to a victim. The victim's wallet presents the victim's credential. The attacker's browser asks the shop whether the session it started is done, and the shop attaches the victim's verified data to the attacker's account. Bottom: with the check, the wallet's redirect carries a one-time response_code to the victim's browser. The shop only accepts the result from the browser that brings the code that matches the session. The attacker never sees the code.](/blog/receiving-results/4-session-fixation.svg)](/blog/receiving-results/4-session-fixation.svg)

1. An attacker opens the shop and starts an age check. The shop creates a request and remembers that this request belongs to the attacker's browser.
2. The attacker sends the request's link to a victim: "Confirm your age to claim your prize".
3. The victim opens it, and their wallet presents their own, perfectly valid credential.
4. The verifier checks everything. All of it is genuine.
5. The shop sees that the attacker's request is done, and attaches the victim's verified data to the attacker's browser.

Every check in the list above passed, because the credential *was* presented by its holder, for that very request. The problem is which browser gets to claim the result.

OpenID4VP's answer is the **`response_code`**. After a verified answer, the verifier creates a random one-time code and adds it to the redirect the wallet opens. Only the browser the victim's wallet redirected receives it. The shop accepts the result only from the browser that brings back the matching code. The attacker's browser never sees it, so it gets nothing.

## Receiving results in EUDIPLO

EUDIPLO is the verifier's server in the picture above. It receives the wallet's answer, runs the checks and stores the result in a session. Your backend creates the request and reads the result.

### Create the request, keep the session ID

```json
POST /api/verifier/offer

{
    "response_type": "uri",
    "requestId": "age-check",
    "redirectUri": "https://shop.example.com/verified?session={sessionId}",
    "reference": "order-4711"
}
```

The answer has `uri` to open on the phone, `crossDeviceUri` for a QR code, and `session`, the session ID. Keep the session ID in your backend, next to your own customer's browser session. The wallet never sees it: its URLs carry a separate random value, the `walletNonce`, so someone who photographs the QR code learns nothing that unlocks your result. A QR code from `crossDeviceUri` never redirects, so the phone doesn't open the shop after a cross-device presentation.

`reference` is optional: your own ID, such as an order number. It comes back with the session and in webhooks. It is stored in plaintext, so never put personal data in it.

### Read the session outcome

Wherever you read it, the result looks the same. A session moves forward only: `active` → `fetched` (the wallet fetched the request) → `completed`, `failed`, `expired` or `cancelled` (you withdrew the request). The last four are final.

```json
{
    "id": "3f0c1d9e-4c1b-4f63-9a59-2f4f0b6a2c11",
    "status": "completed",
    "requestId": "age-check",
    "responseCode": "6b1f0d0e-1c4e-4a54-8f7e-0b8f1c2d3e4f",
    "credentials": [{ "id": "age", "values": [{ "age_over_18": true }] }],
    "outcome": {
        "result": "success",
        "source": "verifier",
        "credentials": [{ "id": "age", "verified": true, "trust": { "matchedIssuer": "Age Proof Example", "matchMode": "ca" } }]
    }
}
```

- `credentials` holds the disclosed claims per credential query. It is only there when the session is `completed`.
- `outcome.trust` names the trust list entry the issuer matched.
- On failure, `outcome.error` usually carries a stable code to branch on, such as `trust_chain_not_trusted`, `credential_revoked` or, when the user declined, the wallet's `access_denied`. A few failures, such as a missing claim, come with a `message` only, so handle a missing code too. `outcome.source` says whether the wallet or the verifier decided. Treat `message` as display text only.

### Webhook

Point a presentation configuration at a reusable webhook endpoint with `webhookEndpointId`, or pass an inline `webhook` with a single request. EUDIPLO posts a `presentation.result` when the session reaches `completed` or `failed`:

```json
{
    "event_id": "5f0d3c1e-7a0b-4a8e-9b51-2c6f1f3e8d42",
    "sequence": 1287,
    "occurredAt": "2026-12-10T10:15:30.123Z",
    "type": "presentation.result",
    "status": "completed",
    "outcome": { "result": "success", "source": "verifier", "credentials": [{ "id": "age", "verified": true }] },
    "credentials": [{ "id": "age", "values": [{ "age_over_18": true }] }],
    "session": "3f0c1d9e-4c1b-4f63-9a59-2f4f0b6a2c11",
    "reference": "order-4711"
}
```

A few things to know:

- **At least once.** EUDIPLO stores the event first and retries until your receiver answers `2xx`, backing off up to an hour between attempts for 72 hours by default. A retry carries the same `event_id`, so drop the ones you have already processed.
- **In order.** Events of one webhook endpoint arrive in `sequence` order.
- **Signed, if you want.** Give a webhook endpoint a signing secret and every delivery is signed as in [Standard Webhooks](https://www.standardwebhooks.com). The inline webhook of a request is never signed; use HTTPS and an API key header there.
- **Missed something?** After an outage, read past events with `GET /api/webhook-events?after=<sequence>`.
- **Answer quickly.** The wallet waits for your webhook's answer, because the answer can change where the browser is sent: reply with `{ "redirectUri": "..." }` to override it. Do slow work afterwards. The session's result never depends on whether your webhook worked.
- **Expiry is opt-in.** An expired request sends no presentation webhook; list `session.expired` in the webhook's `events` to hear about it.

### Event stream

Your backend can follow one session as a stream of Server-Sent Events:

```bash
curl -N "$EUDIPLO/api/session/$SESSION/events" -H "Authorization: Bearer $TOKEN"
```

The first event carries the current status, so a late subscriber can't miss a result. Each status is sent once, and the stream ends after `completed`, `failed`, `expired` or `cancelled`. The token must be in the `Authorization` header; EUDIPLO doesn't accept it in the URL, which keeps it out of access logs. A browser's `EventSource` can't send that header, and that is on purpose: read the stream in your backend and pass the status to your page, then read the full result with `GET /api/session/{id}`.

### Polling

`GET /api/session/{id}`, every one or two seconds, until `status` is `completed`, `failed`, `expired` or `cancelled`. One detail: EUDIPLO rejects a late wallet answer as soon as `expiresAt` has passed, but the status only changes to `expired` when the session maintenance job runs, by default once an hour. So stop waiting once `expiresAt` is behind you, rather than waiting for the status.

### The check that is left to you: `response_code`

When the request has a `redirectUri`, the wallet sends the browser to it with the session ID and a one-time `response_code`:

```text
https://shop.example.com/verified?session=3f0c1d9e-4c1b-4f63-9a59-2f4f0b6a2c11&response_code=6b1f0d0e-1c4e-4a54-8f7e-0b8f1c2d3e4f
```

EUDIPLO can't tell which browser is your customer's; only your application knows that. So before you attach the result to this browser:

1. Read the session with `GET /api/session/{id}` from your backend, using the session ID **you stored** when you created the request, not one from the URL.
2. Check that `status` is `completed` and that `responseCode` equals the `response_code` from the URL.
3. Only then attach the verified claims to the browser's session.

EUDIPLO has no lookup by response code on purpose: you always start from your own session ID. If the presentation failed, the redirect carries `error` and `error_description` instead, for example `access_denied` when the user declined.

### And afterwards

Sessions hold personal data, so they don't live forever. EUDIPLO clears or deletes them after the tenant's retention time, and webhook events after their own retention (seven days by default). Store what you need when you receive it, and nothing more.

## Takeaways

- The wallet answers the verifier's server, never the page that asked. The application's backend has to fetch or receive the result.
- `completed` in EUDIPLO means a lot was checked: decryption and state, completeness, signature, issuer trust, holder binding to the request's nonce, status, type and claims, and transaction data.
- A failed session tells you why, for most checks with a stable code.
- Use a webhook for every result, the event stream next to a QR code, and polling where nothing can reach your backend. Keep the API token in your backend.
- Webhooks arrive at least once and in order; deduplicate by `event_id`.
- On the same device, compare the redirect's `response_code` with the session's `responseCode` before you trust the browser. It stops an attacker from collecting someone else's verified result.

## Try it yourself

- Cookbook: [Your first presentation](https://docs.eudiplo.dev/cookbooks/first-presentation)
- Guide: [Receive results](https://docs.eudiplo.dev/presentation/receive-results)
- Reference: [Session outcome](https://docs.eudiplo.dev/reference/session-outcome) and [Webhooks](https://docs.eudiplo.dev/reference/webhooks)
- Concepts: [Sessions](https://docs.eudiplo.dev/concepts/sessions) and [Presentation under the hood](https://docs.eudiplo.dev/concepts/presentation)
- Specification: [OpenID4VP 1.0, session fixation](https://openid.net/specs/openid-4-verifiable-presentations-1_0.html#name-session-identifier-separati)
