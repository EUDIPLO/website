---
title: "Proving what happened without keeping what you shouldn't: audit logs and data retention"
description: Auditors want proof of every credential you issued and revoked. GDPR wants personal data gone. How EUDIPLO keeps evidence and personal data apart, and deletes one without losing the other.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, audit, data-protection]
image:
  src: audit-and-data-retention.webp
  alt: "Illustration: On one side a chain of linked records protected by a green shield; on the other a personal data card breaking apart into fragments beside an hourglass."
draft: true
---

Picture Citywheel, a fictional car-sharing company. When you sign up, the app asks your EUDI Wallet for your driving licence. Citywheel checks it and then issues a membership credential into your wallet. Months later, after a few unpaid trips, Citywheel revokes that membership.

A year on, two letters arrive on the same day.

The first comes from an auditor: *"Customer case cw-1182 says you revoked their membership without reason. Show us when you issued it, with which key, who revoked it, why, and prove that your records have not been edited since."*

The second comes from Citywheel's own data protection officer: *"Why do we still have the birth date and licence number of everyone who signed up last year? We only needed them for the check."*

Both are right, and they pull in opposite directions. This post looks at why that tension is hard, why the obvious fixes don't work, and how EUDIPLO keeps the evidence and the personal data in separate places, so you can delete the one and keep the other.

## The problem: evidence and personal data live in the same place

Every issuance or presentation in EUDIPLO is a **session**. A session holds what the flow needs while it runs: the offer, the claims that go into the credential, the credentials a wallet presented and their verification results. That is personal data, often a lot of it.

The same session is also the obvious place to look for evidence later: when was the credential issued, what did it contain, what happened to it afterwards? So the two letters ask for opposite things about the same rows:

- **The auditor** wants a record that is complete, old and unchanged: who issued, revoked or changed what, and when.
- **Data protection** wants personal data deleted as soon as its purpose is done. Under the GDPR that is storage limitation: keep it no longer than necessary.

[![Two pulls on the same session. On the left the auditor asks who issued, revoked or changed what and when, and wants it kept for years and unchanged. On the right data protection wants the birth date, licence number and presented credentials deleted once the check is done. In the middle, a session holds both the claims and the facts of the flow.](/blog/audit-and-data-retention/1-two-pulls.svg)](/blog/audit-and-data-retention/1-two-pulls.svg)

## Three obvious answers, and why they fall short

**A. Keep the sessions forever.** The auditor is happy. Every trip back in time works. But you now hold the birth date and licence number of every customer you ever checked, for no current purpose. That breaks storage limitation, and every one of those rows is a liability in a data breach.

**B. Delete the sessions after a day.** Data protection is happy. But when the auditor asks about case cw-1182, there is nothing left. You can't show that the membership was issued, with which key, or that it was revoked for a reason. You can't even show that you *didn't* do something.

**C. Write everything into the application log.** Logs are cheap and kept for months anyway. But a log line that helps you debug a failed request often contains a token, a full request body or a claim. Now the personal data you deleted from the database lives on in your log platform, which more people can read. And anyone with access to the log files can edit them without a trace.

What we want is a record that tells **what happened** without **what it was about**, that nobody can quietly change, and personal data that disappears on its own schedule.

## The idea: separate the facts from the content

The way out is to notice that the auditor rarely needs the content. They need facts:

- an offer for a membership was created at 10:15,
- a credential was signed at 10:16 with key chain X and algorithm ES256,
- this exact credential (identified by its hash) was delivered to the wallet,
- on 3 March its status changed to revoked, with the reason `policy_non_compliance`, requested by an operator.

None of that needs the birth date. If you ever have to prove *which* credential it was, a **digest** (a cryptographic fingerprint) of it is enough: you can hash the credential the customer shows you and compare.

So EUDIPLO keeps three kinds of records apart, each with its own purpose, its own readers and its own lifetime:

[![Three stores side by side. The session holds the claims, offer and presented credentials; it is personal data and is cleared or deleted by retention rules. The event register holds every issuance step with identifiers and digests; it is hash-chained, append-only and kept without limit. The audit log holds management actions with actor, time and changed field names; it is kept until the operator's limits remove entries. Below, a red box lists what goes into none of them: claim values, tokens, codes, nonces, keys, secrets and caller IP addresses.](/blog/audit-and-data-retention/2-three-records.svg)](/blog/audit-and-data-retention/2-three-records.svg)

| Record | Answers | Contains | Kept |
| --- | --- | --- | --- |
| **Session** | "What does this flow need right now?" | Claims, offer, presented credentials | Cleared by retention rules |
| **Event register** | "What happened in this issuance?" | Steps, identifiers, digests | Without limit, hash-chained |
| **Audit log** | "Who changed the configuration or read a session, and when?" | Actor, time, action, names of changed fields | Until the operator's limits remove entries |

Let's look at each, and then at what goes into none of them.

## The event register: evidence of every issuance

The event register is EUDIPLO's durable record of issuance. Every tenant has one: an append-only list of events, one per step of the OID4VCI flow. A completed pre-authorized issuance produces:

```text
offer.created → token.issued → credential.requested → credential.prepared
→ credential.signed → credential.delivered → notification.received
```

Revoking or suspending a credential later adds `credential.status_changed`, and every status list the issuer publishes adds `status_list.published`. A refused token or credential request ends with `issuance.rejected` and the error the wallet received, and other flows (authorization code, deferred issuance) add their own events.

An event names its tenant, its session, its type and outcome, and structured details. Here is the signing step:

```json
{
  "eventId": "6f1c0e8a-6f0e-4a3e-9a63-8f5c1d1b2a77",
  "tenantId": "citywheel",
  "sequence": 42,
  "timestamp": "2025-11-14T10:16:02.123Z",
  "sessionId": "0b8f4a52-1e0c-4d7e-8d0e-3c8d6e5f9a10",
  "reference": "cw-1182",
  "type": "credential.signed",
  "outcome": "success",
  "reason": null,
  "details": {
    "credentialConfigurationId": "membership",
    "format": "dc+sd-jwt",
    "keyChainId": "c3f24b6e-9b71-4b62-8d37-5f1a2c9e47ad",
    "kmsProvider": "db",
    "algorithm": "ES256",
    "credentialDigest": "sha-256:9f2c…"
  },
  "prevHash": "5d0f…",
  "hash": "a41b…"
}
```

Notice what is missing: no name, no birth date, no credential. The `reference` is your own identifier, set when you create the offer, so you can find the events of case cw-1182 without storing who the customer is. Pick one that says nothing on its own: it stays in the register, and as long as you can link it to a person, it is still personal data. Events recorded away from the session, such as a later status change, carry the `sessionId` instead.

Two details make the register useful as evidence without making it a second copy of the personal data:

- **Digests instead of content.** `credential.delivered` lists the digests of the credentials the wallet received, so each one can be matched to its signature and status list entry. Before signing, `credential.prepared` records a digest of the payload.
- **Keyed digests where content could be guessed.** A plain hash of a payload with a birth date could be attacked by trying every date until the hash matches. So the payload digest is an HMAC under a key derived from the instance's encryption key. Without that key, nobody can test guesses against it; with it, the operator can recompute it from the payload as signed.

The register stays when the session goes. Deleting a session does not touch its events, because there is no database relation between them. That is how the auditor's question can still be answered after data protection's question has been.

## Tamper evidence: a chain of hashes

A record only works as evidence if a change shows. EUDIPLO protects the register in three ways:

- **Sequence.** A tenant's events are numbered 1, 2, 3 … without gaps. A missing number means an event was removed.
- **Hash chain.** Each event's `hash` is the SHA-256 of all its other fields, including `prevHash`, the hash of the event before it. Change, insert or remove one event, and every link after it breaks.
- **Append only.** There is no endpoint, job or setting that changes or deletes an event.

[![Three events in a row, sequence 41, 42 and 43, each with a prevHash pointing to the hash of the one before. When the middle event is edited, its recomputed hash no longer matches and the link from event 43 breaks. Below, a monthly export keeps its headHash outside the database; the next export's first event must link to it, so a rewrite of the database is caught.](/blog/audit-and-data-retention/3-hash-chain.svg)](/blog/audit-and-data-retention/3-hash-chain.svg)

There is one honest limitation, and the docs state it plainly: the hash is not keyed or signed. Someone who can write to the database could delete the newest events, or rewrite an event and recompute every later hash, and the stored chain would still verify. Protection against that comes from **outside** the database.

So export the register at regular intervals, and keep each export (or at least its manifest) somewhere else. Each export's manifest carries a `headHash`, the hash of its last event. The next export's first event must link to it. If someone rewrites the database in between, the new chain no longer meets the old anchor.

Callers with the `audit:read` role can list, verify and export the register:

```bash
# Check the stored chain for a period
curl "https://eudiplo.example/api/events/verify?from=2026-11-01T00:00:00Z" \
  -H "Authorization: Bearer $TOKEN"

# Export November as JSON Lines, with a manifest on the first line
curl "https://eudiplo.example/api/events/export?from=2026-11-01T00:00:00Z&to=2026-11-30T23:59:59.999Z" \
  -H "Authorization: Bearer $TOKEN" > november.jsonl
```

The auditor doesn't need EUDIPLO to check the file. The CLI does it offline, linked to the previous export's `headHash`:

```bash
eudiplo events verify november.jsonl --prev-hash 3b9a…
```

The check needs nothing but SHA-256 and RFC 8785 (canonical JSON), so the format reference even shows how to do it in about 20 lines of Python. Evidence you can only check with the vendor's tool is weak evidence; this one isn't.

## The audit log: who changed what

The event register covers what happens to credentials. The **audit log** covers what people and API clients do to the system: changes to credential, issuance and presentation configurations, key chains, trust lists, API clients, users, status lists, webhook endpoints, legal holds, retention settings and more. Every status change of an issued credential is in it too, as `credential_status_changed`, with the reason and who requested it.

Each entry has the actor, the time, the action and the names of the fields that changed. For credential, issuance and presentation configurations, webhook endpoints and attribute providers, it also holds the configuration before and after, so you can see what it was. For key chains, clients and users, it records only the field names. Key material, passwords and secrets are never in it: API keys show up as `[REDACTED]`, and a changed secret is still listed among the changed fields, so you know *that* it changed. Audit entries record no IP address of the caller.

Two switches decide how much access is recorded:

```env
AUDIT_LOG_READS=true      # record reads of sessions and evidence (default false)
AUDIT_LOG_DENIALS=true    # record refused requests and failed client authentication (default true)
```

`AUDIT_LOG_READS` matters for data protection too. Reading a session means reading personal data. With it on, `GET /api/session/{id}` and friends are recorded with the actor and the outcome, so you can answer "who looked at this customer's data?".

The audit log is kept forever unless the operator limits it. Tenants can't delete entries. A daily job applies the operator's limits by age (`AUDIT_LOG_RETENTION_DAYS`) and by count (`AUDIT_LOG_MAX_ENTRIES_PER_TENANT`) and writes an `audit_log_pruned` entry saying how many it removed and why, so a gap is never silent. Access entries have their own budget, so a client that floods the API with refused requests can't push the record of a real change out of the log.

Read it with `audit:read` under **Administration → Activity Logs** in the web client, or through the API:

```http
GET /api/admin/audit-logs/search?from=2026-03-01T00:00:00Z&actionType=credential_status_changed
```

Entries never change after they are written, so a SIEM can poll this endpoint with `from` set to the last entry it read.

## Session data: personal data on a timer

Now to the data protection officer's letter. A maintenance job runs every hour (`SESSION_TIDY_UP_INTERVAL`) and clears session data by **category**, each with its own period. Claims and evidence count from when the session was created, log entries and webhook events from when they were stored:

| Category | What it covers | Default |
| --- | --- | --- |
| Claims | The credential payload, the offer, authorization queries, request objects and similar | `SESSION_TTL`, 24 hours |
| Evidence | The presented credentials and their verification results | `SESSION_EVIDENCE_RETENTION`, unset = same as the TTL |
| Session logs | Stored protocol log entries of the session | `SESSION_LOG_RETENTION`, unset = until the session is deleted |
| Webhook events | Bodies of webhook events, presented credentials included | `WEBHOOK_EVENT_RETENTION`, 7 days |

Splitting claims from evidence is the important part. Citywheel needs the birth date only for the check, so 24 hours is plenty. But it may want the verified licence as proof of the check for longer, for example as long as an insurance claim can still be raised. The stored licence contains whatever you asked for, so ask for no more than you need, and keep it no longer than you can justify. A tenant sets the periods with `PUT /api/session-config`:

```json
{
  "ttlSeconds": 3600,
  "cleanupMode": "full",
  "evidenceRetentionSeconds": 31536000,
  "logRetentionSeconds": 2592000,
  "keepIssuanceRecords": true
}
```

One side effect to know: by default, a wallet's refresh token stops working once the claims are gone. If wallets should renew credentials after that, set `token.refreshTokenClaims` to `token` on the authorization server. The refresh token then carries the claims itself, encrypted, and the session that each refresh creates loses its claims a minute after its access token expires.

What happens to the session itself depends on `cleanupMode`:

- **`full`** (default): the session is deleted once both its claims and evidence periods have passed.
- **`anonymize`**: the job never deletes the session. Claims and evidence are cleared, but the status, timestamps, outcome, `reference` and the IDs and versions of the credential configurations stay.

[![A timeline of one issuance session with example settings. At creation it holds claims, evidence and logs. After one hour the claims are cleared. After 30 days the log entries go. After one year the evidence goes and the session is deleted in full mode, or kept as an empty shell in anonymize mode. An issuance record with a status list entry keeps its shell so the credential stays revocable. A legal hold freezes every step. Below, the event register events of the session stay through the whole timeline.](/blog/audit-and-data-retention/4-session-timeline.svg)](/blog/audit-and-data-retention/4-session-timeline.svg)

Two exceptions keep the evidence side whole:

- **Issuance records.** An issuance session whose credentials carry a status (so they can be revoked) is kept by default (`keepIssuanceRecords`). Its claims and evidence are still cleared on schedule, but the session itself stays, so its credentials can still be revoked a year later. `DELETE /api/session/{id}` answers `409 Conflict` for it.
- **Legal hold.** When a dispute starts, you can stop the clock. A hold names one session, or a `reference`, and then covers every session with that reference, also ones created later:

```bash
curl -X POST https://eudiplo.example/api/legal-hold \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{ "reference": "cw-1182", "reason": "case 2026-114" }'
```

Held sessions are neither deleted nor anonymized, and their logs and webhook events stay. Setting and lifting a hold is recorded in the audit log. The `reason` is stored in plain text there, so it should never contain personal data. Once the hold is lifted, the next cleanup run applies the periods again, so overdue data goes right away.

## What never ends up in logs

The third obvious answer, "just log it", failed because logs leak. EUDIPLO's logging is built so that the normal setup does not copy personal data or secrets into your log platform:

- **The event register** holds no claim values, tokens, codes, nonces, keys or attestations. A wallet attestation is named only by its issuer.
- **The audit log** holds configurations and the names of changed fields, but no claims from sessions, no secrets and no caller IP addresses.
- **HTTP request logs** (off by default) log method, URL, user agent and content type. Not the caller's IP address or forwarding headers, and never headers such as `Authorization`, `Cookie` or `DPoP`.
- **Values in URLs that act like keys are redacted.** The `walletNonce` in wallet-facing paths, with which anyone could fetch an offer, is replaced by `[redacted]`, and so are query parameters such as `code`, `issuer_state` and `request_uri`.
- **Response bodies** are only logged if you turn them on, and then `access_token`, `credential` and similar fields are redacted by default.
- **Session logs** are stored in the database only if you enable them, and they go with their session.

The switches that *do* put personal data into logs exist for debugging, and the docs say so: `LOG_HTTP_RESPONSE_BODY` can contain credentials, and `LOG_OID4VP_DECRYPTED_RESPONSE` logs decrypted wallet responses. Never turn those on in production.

## Back to Citywheel's two letters

For the auditor, Citywheel exports the register for the period, together with the export from the month before. The events of case cw-1182, found by its reference and session ID, show the offer, the signing with key chain and algorithm, the delivery with the credential digest, and the `credential.status_changed` event with its reason. The chain verifies, and it links to the `headHash` Citywheel kept outside the database. The audit log adds who requested the revocation.

For the data protection officer, the answer is a retention setting: claims after an hour, evidence after a year, logs after 30 days, and everything else in records that never contained the birth date in the first place.

## Takeaways

- Evidence and personal data usually sit in the same session, so "keep it" and "delete it" fight over the same rows.
- Most audit questions need facts and fingerprints, not content: who, what, when, with which key, and the digest of what was issued.
- EUDIPLO separates three records: **sessions** (personal data, cleared by category), the **event register** (issuance steps, kept, hash-chained) and the **audit log** (management actions and, if you want, reads).
- The hash chain shows edits, gaps and removals; exports with their `headHash` kept elsewhere protect against someone who can write to the database.
- Claims, evidence, logs and webhook bodies each have their own retention period. Issuance records and legal holds keep what must stay.
- Claim values, tokens, secrets and caller IP addresses stay out of the register, the audit log and the default logs.

## Try it yourself

- Concept: [Event register](https://docs.eudiplo.dev/concepts/event-register)
- Reference: [Event register format and offline verification](https://docs.eudiplo.dev/reference/event-register)
- Operate: [Data retention and legal holds](https://docs.eudiplo.dev/operate/data-retention)
- Operate: [Logging and the audit log](https://docs.eudiplo.dev/operate/logging)
- Background: [Who trusts whom in the EUDI Wallet ecosystem](/blog/trust-explained/)
