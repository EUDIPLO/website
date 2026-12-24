---
title: "When a credential can't be issued right away: deferred issuance"
description: Some credentials need a review or a slow back office first. How the wallet takes a ticket and comes back later, and how EUDIPLO holds, completes and encrypts it.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, issuance, oid4vci]
image:
  src: deferred-issuance.webp
  alt: "Illustration: A phone shows a waiting ticket next to an hourglass, and a dashed arrow loops from the phone to a locked credential that is ready later. Diplo watches from the left."
draft: true
---

Picture a town hall. You hand in a form for a fishing licence. The clerk doesn't print the licence while you wait. Someone has to check that you passed the exam and paid the fee. So you get a ticket with a number, and you come back tomorrow.

Digital credentials have the same problem. Most of them can be issued in a second: the issuer looks up your data and signs it. But some can't. A professional licence needs a person to check a diploma. A security clearance needs a background check. An old back-office system only answers once a night.

This post explains what a wallet does when the issuer isn't ready yet, why the obvious answers don't work, and how **deferred issuance** solves it. At the end we show how EUDIPLO handles it for you.

## The problem: the wallet can't wait for days

When a wallet gets a credential with [OpenID for Verifiable Credential Issuance](https://openid.net/specs/openid-4-verifiable-credential-issuance-1_0.html) (OID4VCI), it sends a **credential request** to the issuer. Normally the answer is the signed credential, a few hundred milliseconds later.

Now take the Chamber of Crafts of Lindenau, a fictional chamber that issues master craftsman certificates. Before it signs one, a clerk compares the request with the paper records. That takes hours, sometimes a day.

[![A wallet sends a credential request to the Chamber of Crafts at 9:00 on Monday. The Chamber's clerk needs until Tuesday morning to check the records. An HTTP request times out after seconds; the phone goes to sleep, the user closes the app, the network changes.](/blog/deferred-issuance/1-the-problem.svg)](/blog/deferred-issuance/1-the-problem.svg)

The credential request is a normal HTTP request. It can't stay open for a day. Phones lock, apps close, users move from Wi-Fi to mobile data. Load balancers cut idle connections after a minute or two. The issuer needs a way to say **"not yet, come back later"**, and the wallet needs a way to come back without starting over.

## Three obvious answers, and why they fall short

[![Three naive approaches. A: keep the request open until the review is done; it times out. B: send a new offer by email once the review is done; the user starts again, and the issuer needs a second channel to reach them. C: issue now and revoke later if the review fails; for a while a credential that was never checked is out there.](/blog/deferred-issuance/2-naive-approaches.svg)](/blog/deferred-issuance/2-naive-approaches.svg)

**A. Keep the request open.** The issuer just waits before it answers. This works for ten seconds, not for ten hours. Every timeout between the phone and the issuer ends the request, and the review result has nowhere to go.

**B. Start over later.** The issuer finishes the review and then sends the person a new credential offer, for example by email. It works, but the person has to log in and accept the offer again. The issuer needs a second way to reach them. And nothing ties the second request to the first one: it might not even come from the same wallet.

**C. Issue now, fix it later.** The issuer signs the credential at once and revokes it if the review fails. Now a credential that nobody checked is valid for a while. For a craftsman certificate or a clearance, that is exactly what the review was meant to prevent.

What we want: the wallet asks once, the issuer answers "later", and the wallet picks up the result on its own, from the same request.

## The idea: a ticket with a number

OID4VCI has this built in. Instead of a credential, the issuer answers the credential request with a **transaction ID**, the ticket number. It adds an **interval**: how many seconds the wallet should wait before it asks again.

The wallet keeps the ticket. Later it sends the ticket to the issuer's **deferred credential endpoint**. If the credential is still not ready, it gets the same ticket back and waits again. When it is ready, the answer is the credential.

[![Sequence between the wallet, the issuer and the issuer's back office. 1: the wallet sends a credential request with its key proof. 2: the issuer asks the back office for the claims. 3: the back office answers "deferred". 4: the issuer answers the wallet with a transaction_id and an interval of 5 seconds. 5: the wallet polls and gets "not yet". 6: the back office finishes the review and hands over the claims. 7: the wallet polls again and receives the signed credential.](/blog/deferred-issuance/3-flow.svg)](/blog/deferred-issuance/3-flow.svg)

Two details make this safe:

- **The wallet proves its key at the start.** The credential request carries a key proof, as always. The issuer keeps the wallet's key with the ticket. When the credential is finally signed, it is bound to that key, so only the wallet that asked can present it.
- **The ticket alone is not enough.** The wallet sends the poll with an access token of the same issuance. A stranger who learns a transaction ID can't pick up someone else's credential.

The interval is a suggestion, not a promise. It tells the wallet how often to knock, so a thousand wallets don't hammer the issuer every second. The wallet can also stop and come back later; the ticket waits, for as long as the issuer keeps it.

## What happens in between

While the wallet waits, the issuer's back office does the real work: a clerk checks the records, a background check runs, a batch job finishes. Then it does one of two things:

- **complete:** here are the claims, sign the credential,
- **fail:** don't issue; the wallet's next poll gets an error and stops polling.

So the back office needs to know the ticket number. In EUDIPLO, it gets told.

## Keeping the result private: encryption

A credential is personal data. TLS protects it on the wire, but TLS ends at the first proxy, load balancer or API gateway in front of the issuer. Anything that logs request and response bodies there sees the credential.

OID4VCI lets the wallet ask for **response encryption**: it sends a public key with its request, and the issuer encrypts the answer to that key. Only the wallet can read it. The same works for the request itself, which the wallet can encrypt to the issuer's key.

[![The wallet sends an encrypted poll with its transaction ID to the issuer through a proxy and a load balancer. The issuer answers with an encrypted credential. The proxy only sees ciphertext. Pending answers (202 with transaction_id and interval) are encrypted too; errors such as invalid_transaction_id stay plain JSON.](/blog/deferred-issuance/4-encryption.svg)](/blog/deferred-issuance/4-encryption.svg)

For deferred issuance this matters twice. The credential arrives on a poll, possibly hours later, and passes through the same infrastructure as any other request. So the poll follows the same rules as the original credential request: it can be encrypted, and the credential comes back encrypted.

## Deferred issuance in EUDIPLO

EUDIPLO runs the wallet side of the protocol for you: it hands out the ticket, answers the polls, stores the wallet's key and signs the credential. Your backend only decides **when** and **what**.

### 1. Say "later" from your attribute provider

An attribute provider is the endpoint in your backend that EUDIPLO asks for the claims of a credential. Normally it answers with the claims. To defer, it answers:

```json
{ "deferred": true, "interval": 5 }
```

EUDIPLO stores the wallet's key and answers the wallet with HTTP `202` and `{ "transaction_id": "…", "interval": 5 }`. `interval` is in seconds; the default is 5.

The wallet then polls `POST /issuers/{tenant}/vci/deferred_credential` with `{"transaction_id": "…"}` and its access token. While the transaction is pending, it gets `202` with the same ticket. The access token doesn't live as long as the ticket: EUDIPLO's built-in authorization server issues it for five minutes by default. For a longer review, the wallet uses its refresh token to get a new one and keeps polling.

One limit to know: a deferred request carries exactly one key proof. Batch requests, where the wallet asks for several copies at once, are rejected for deferred credentials.

### 2. Learn the ticket number

The attribute provider request carries the session ID, not the transaction ID: the transaction only exists after your provider said "later". To learn it, add a webhook endpoint that lists the `deferred.*` events:

```json
{
    "id": "attribute-provider-events",
    "name": "Deferred transactions",
    "url": "https://backend.example.com/eudiplo/deferred",
    "auth": { "type": "none" },
    "events": ["deferred.pending", "deferred.completed", "deferred.failed", "deferred.rejected", "deferred.delivered"]
}
```

Then name it as `webhookEndpointId` in the credential configuration, or in the offer. If both name one, the credential configuration wins.

When a request is deferred, your backend receives `deferred.pending`:

```json
{
    "type": "deferred.pending",
    "status": "pending",
    "transaction_id": "8a1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
    "session": "a6318799-dff4-4b60-9d1d-58703611bd23",
    "reference": "order-4711",
    "credentialConfigurationId": "membership",
    "cause": "claims_source",
    "interval": 5,
    "expiresAt": "2026-12-02T10:15:30.123Z",
    "changedAt": "2026-12-01T10:15:30.123Z"
}
```

EUDIPLO stores this event for delivery before the wallet gets its ticket, so the event exists before the first poll. The webhook never carries claim values. `reference` is your own ID from the offer, such as an order or case number, so you can match the ticket to your case file. Without a webhook, list the open tickets with `GET /api/issuer/deferred?status=pending`.

### 3. Complete or fail

When the review is done, send the claims:

```bash
curl -X POST "$EUDIPLO_URL/api/issuer/deferred/$TRANSACTION_ID/complete" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "claims": { "name": "Max", "member_id": "M-001" } }'
```

EUDIPLO checks the claims against the credential configuration's `fields`, signs the credential at once and answers `"status": "ready"`. The wallet's next poll gets the credential.

If the credential must not be issued:

```bash
curl -X POST "$EUDIPLO_URL/api/issuer/deferred/$TRANSACTION_ID/fail" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "error": "Identity verification failed" }'
```

The wallet's next poll gets `credential_request_denied` with your `error` as the description. The wallet sees that text as it is, so keep internal details out of it.

A few things EUDIPLO checks for you when you complete:

- **The signing certificate must outlive the credential.** If it wouldn't, `complete` answers `409` and the transaction stays pending. Rotate the key chain or shorten the lifetime, then complete again.
- **The signing service must be up.** If the KMS fails to sign, `complete` answers `503` and the transaction stays pending. Try again later.
- **The wallet must still be trusted.** With `revokeWithWalletUnit`, a transaction is marked failed instead of issued if the wallet provider's promise to maintain the status of the wallet or key attestation has run out in the meantime.

### Every ticket has a life cycle

[![The states of a deferred transaction. It starts as pending. complete leads to ready, then the wallet's poll leads to retrieved. fail leads to failed, an approver's reject leads to rejected. After 24 hours a transaction that is still open becomes expired. The wallet's next poll gets 202 while pending, the credential once when ready, credential_request_denied after failed or rejected, and invalid_transaction_id after retrieved or expired.](/blog/deferred-issuance/5-states.svg)](/blog/deferred-issuance/5-states.svg)

| Status | Meaning | Wallet's next poll |
| --- | --- | --- |
| `pending` | Waiting for complete, fail or an approval | `202` with the ticket |
| `ready` | Credential signed | the credential (once) |
| `retrieved` | The wallet fetched it | `invalid_transaction_id` |
| `failed` | Marked as failed | `credential_request_denied` |
| `rejected` | Rejected by an approver | `credential_request_denied` |
| `expired` | 24 hours passed | `invalid_transaction_id` |

Note the last row. A transaction expires **24 hours after it was created**, and expired transactions are deleted every hour. Your review has a day, not a week. If yours can take longer, finish the slow part before you send the offer, or send a new offer once it's done.

### Encryption

EUDIPLO always advertises request and response encryption in its issuer metadata. Two flags in the issuance configuration make them mandatory:

```json
{
    "credentialRequestEncryption": true,
    "credentialResponseEncryption": true
}
```

The deferred credential endpoint enforces them like the credential endpoint does. With `credentialRequestEncryption`, every poll must be encrypted. With `credentialResponseEncryption`, every poll must also ask for an encrypted answer. The `202` answer to such a poll is encrypted like the credential; errors such as `invalid_transaction_id` stay plain JSON. Set the flags only if every wallet you serve supports encryption.

### When a person has to say yes

Sometimes the review is not a background job but a decision. Set `approval` on a credential configuration, and EUDIPLO holds **every** credential of that type until a person approves it, without your attribute provider saying "later":

```json
{
  "id": "membership",
  "approval": { "fourEyes": true }
}
```

With `fourEyes`, two different people must approve, and the person who created the offer can't be the second one. Approvers need the `issuance:approve` role, which the issuing roles don't include. They see the claims and the checks EUDIPLO already ran (key proof, wallet attestation, presentation) in the web client under **Credential Issuance → Deferred Issuance**. An approval names the `datasetDigest` the approver reviewed. If the claims change after the review, the approval is refused.

Each decision lands in the audit log: who decided, when, and, for a rejection, why. The wallet just keeps polling the same ticket.

## Takeaways

- Some credentials can't be signed in the second the wallet asks: a person or a slow system has to check first.
- Keeping the request open, starting over or issuing first and revoking later all fall short.
- Deferred issuance gives the wallet a ticket and an interval; it polls until the credential is ready or refused.
- The key proof comes with the first request and the poll needs the issuance's access token, so only the wallet that asked gets the credential.
- The poll and the credential can be encrypted end to end, which matters because the result arrives later, through the same proxies.
- In EUDIPLO your attribute provider answers `{ "deferred": true }`, a webhook tells your backend the ticket, and `complete` or `fail` finishes it within 24 hours. `approval` adds a human, or two.

## Try it yourself

- Cookbook: [Issue a credential after a review](https://docs.eudiplo.dev/cookbooks/issue-after-review)
- Reference: [Deferred issuance](https://docs.eudiplo.dev/issuance/deferred-issuance)
- Reference: [Attribute providers](https://docs.eudiplo.dev/issuance/attribute-provider)
- Reference: [Webhook events](https://docs.eudiplo.dev/reference/webhook-events)
- Reference: [Encryption flags](https://docs.eudiplo.dev/issuance/issuance-configuration#encryption-flags)
- Specification: [OpenID for Verifiable Credential Issuance 1.0, deferred credential endpoint](https://openid.net/specs/openid-4-verifiable-credential-issuance-1_0.html#name-deferred-credential-respons)
