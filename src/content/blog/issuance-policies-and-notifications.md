---
title: "Who gets which credential, and did the wallet accept it?"
description: An issuer has two blind spots, before and after it hands over a credential. How issuance policies and OID4VCI notifications close them, and how EUDIPLO reports both.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, issuance]
image:
  src: issuance-policies-and-notifications.webp
  alt: "Illustration: A shield with a check mark passes a credential to a phone, while a laptop running a script is refused with a red cross. A bell notification on the phone sends a dashed arrow back to the shield."
draft: true
---

Riverton Transit, a fictional city transport company, wants to put its student travel pass into the EU Digital Identity (EUDI) Wallet. The plan sounds simple: a student opens the transit website, scans a QR code, and the pass appears on their phone.

Then the questions start. The finance team asks: "Can a student get two passes and give one to a friend?" The security team asks: "Will we hand a pass to any app that speaks the protocol, or only to real wallets?" And on day one, the support team asks: "A student says the pass never arrived. Did it?"

These are the two blind spots of every issuer. **Before** issuance: who may receive which credential, how many, and into which wallet? **After** issuance: the credential leaves your server, and you never see the phone again. Did the wallet store it, or throw it away?

This post looks at both, why the obvious answers fall short, and how EUDIPLO handles them with **issuance policies** and **wallet notifications**.

[![Timeline of one issuance. Before the handover the issuer has three questions: who may receive it, how many, and which wallet. Then the credential goes to the wallet. After the handover the issuer cannot see whether the wallet stored it, rejected it or could not process it.](/blog/issuance-policies-and-notifications/1-two-blind-spots.svg)](/blog/issuance-policies-and-notifications/1-two-blind-spots.svg)

## Blind spot 1: before the handover

An issuer signs data and gives it to a wallet. Whatever it signs, a verifier will later trust. So the important decisions happen *before* signing:

- **Who** may receive the credential? A student pass should go to a person whose identity was checked, not to whoever found the QR code.
- **How many?** One pass per student. If a student can collect five, four of them can end up with friends.
- **Into which wallet?** A credential is only as safe as the place where its key lives. A real EUDI Wallet keeps keys in secure hardware. A script on someone's laptop does not.

## Why the obvious answers fall short

**"We check that in our backend."** Your backend can check who the person is. But it can't see which wallet app sits on the other side, or where that wallet keeps its keys. Those facts arrive in the protocol, at the issuer's endpoints.

**"We set it up correctly once."** A credential type has many settings: lifetime, revocation, key binding, wallet attestation. Someone changes one of them six months later to fix a test, and nothing warns them that the setting broke a promise you made to your auditors.

**"We write it in a document."** An attestation provider in the EUDI ecosystem publishes the policy it issues under (ETSI TS 119 471 sets the requirements for such policies). A PDF does not stop a configuration that contradicts it. And a year later, nobody can tell which version of the rules applied to a given credential.

What you want is rules that the issuer itself enforces, that can't be broken by a config change, and that leave a trace on every credential.

## The idea: an issuance policy

An **issuance policy** is a named set of rules with an identifier, an OID, as the provider publishes it. Credential types point to a policy. From then on, the issuer refuses any configuration that contradicts it, and every credential issued under it carries the OID.

[![An issuance policy answers three questions. Who: the wallet must first present a PID (requiredPresentationConfigId). Which wallet: wallet attestation required, accepted wallet provider trust lists, key attestation required, accepted key storage levels. Which credential: maximum lifetime, status management required, issuance mode. EUDIPLO checks the rules when a configuration is saved, and the credential carries the policy OID.](/blog/issuance-policies-and-notifications/2-policy-rules.svg)](/blog/issuance-policies-and-notifications/2-policy-rules.svg)

The rules map to the three questions:

- **Who:** the wallet first has to present another credential, such as the PID (the person identification data in the EUDI Wallet), before it can get this one.
- **Which wallet:** the wallet has to prove that it is a genuine app of a trusted wallet provider (a *wallet attestation*), and that its keys are stored at a certain security level (a *key attestation*). Both are signed by the wallet provider. The [trust overview](/blog/trust-explained/) explains who trusts whom here.
- **Which credential:** a maximum lifetime, revocation must be possible, and whether a person has to approve every credential before it is issued.

"How many" is not a rule of the policy. It needs state: the issuer has to remember who already holds a pass. We come back to it below.

## Blind spot 2: after the handover

Back to the student who says the pass never arrived. The issuer signed the credential and sent it in the credential response. As far as the server knows, that was the end.

But many things can happen on the phone:

- the wallet stores the credential, and all is well,
- the wallet can't process it, for example because it doesn't understand the format or the signature check fails,
- the user looks at the pass, sees the wrong name, and taps "reject".

Without a message from the wallet, all three look the same to the issuer: "sent". Support has nothing to go on, and your statistics count passes that nobody holds.

## The idea: the wallet reports back

OpenID for Verifiable Credential Issuance (OID4VCI), the protocol wallets use to receive credentials, has an answer: the **notification endpoint**. A credential response can contain a `notification_id`; EUDIPLO adds one, except when the credential was deferred and is picked up later. The wallet sends it back to the issuer with one event:

| Event | Meaning |
| --- | --- |
| `credential_accepted` | The wallet stored the credential. |
| `credential_failure` | The wallet could not process it. |
| `credential_deleted` | A user action stopped the issuance, for example the user rejected the credential. |

[![Sequence between wallet, EUDIPLO and your backend. The wallet requests the credential; EUDIPLO answers with the credential and a notification_id, and the session becomes fetched. The wallet posts the notification_id and an event to the notification endpoint; EUDIPLO answers 201. EUDIPLO sets the session to completed or failed and posts a credential.notification webhook to your backend, retried until it answers 2xx.](/blog/issuance-policies-and-notifications/4-notification-flow.svg)](/blog/issuance-policies-and-notifications/4-notification-flow.svg)

Two honest limits:

- **The wallet may not send it.** A notification is the wallet's choice. Plan for issuances that never get one.
- **It covers the issuance, not the months after.** `credential_deleted` means the user stopped the issuance. If the student deletes the pass from the wallet in March, the issuer is not told. That's by design: the issuer should not learn what you do with your wallet afterwards.

## How it works in EUDIPLO

### Write the policy

A policy is created with `POST /api/issuer/policies` (or in the Web Client under **Issuance Policies**). Riverton Transit's policy could look like this:

```json
{
  "id": "student-pass",
  "oid": "1.3.6.1.4.1.99999.1.1",
  "description": "Student travel passes, issued under policy 1.1",
  "rules": {
    "requiredPresentationConfigId": "pid",
    "walletAttestationRequired": true,
    "acceptedWalletProviderTrustListIds": ["wallet-providers"],
    "keyAttestationRequired": true,
    "acceptedKeyStorageLevels": ["iso_18045_high"],
    "maxCredentialLifetimeSeconds": 31536000,
    "statusManagementRequired": true,
    "issuanceMode": "immediate"
  }
}
```

Every rule is optional; a rule that is not set restricts nothing. What the rules ask for:

| Rule | A credential configuration under the policy must … |
| --- | --- |
| `requiredPresentationConfigId` | list this presentation configuration (here the PID) as an `openid4vp_presentation` step in `iaeActions`, so that the wallet presents it before issuance. The wallet has to support [interactive authorization](https://docs.eudiplo.dev/issuance/interactive-authorization) for this. Without a verified presentation in the session, the credential request is refused. |
| `walletAttestationRequired` | run under an issuance configuration that requires a wallet attestation at every enabled authorization server. |
| `acceptedWalletProviderTrustListIds` | accept wallet providers only from these managed trust lists. |
| `keyAttestationRequired` | require key attestations (`config.keyAttestationsRequired`). |
| `acceptedKeyStorageLevels` | accept only these key storage levels. |
| `maxCredentialLifetimeSeconds` | set `lifeTime` to at most this many seconds. |
| `statusManagementRequired` | set `statusManagement: true`, so its credentials can be revoked. |
| `issuanceMode` | `immediate`, `deferred` or `deferred-with-approval`. |

The rules are declarative: each one checks a setting EUDIPLO already has. A check that needs your own records, such as "is this person enrolled at a university?", stays with your [attribute provider](https://docs.eudiplo.dev/issuance/attribute-provider), the service that supplies the claims.

### Point the credential type at it

The credential configuration names the policy with `policyId`:

```json
{
  "id": "student-pass",
  "policyId": "student-pass",
  "statusManagement": true,
  "lifeTime": 2592000,
  "...": "..."
}
```

Now EUDIPLO checks the rules whichever side changes: a new or changed credential configuration, a change to the policy's rules, or a change to the issuance configuration. A configuration that breaks a rule is refused with `400` and a message that names the rule:

```text
Credential configuration "student-pass" contradicts issuance policy "student-pass": maxCredentialLifetimeSeconds: lifeTime must be at most 31536000 seconds, but is 63072000; statusManagementRequired: statusManagement must be true.
```

[![Three changes are checked against the policy: a credential configuration, the policy's rules, and the issuance configuration. A change that contradicts the policy is refused with 400 and a message naming the rule. A change that fits is stored; a change of the OID or the rules stores a new policy version, and old versions stay readable.](/blog/issuance-policies-and-notifications/3-checked-on-save.svg)](/blog/issuance-policies-and-notifications/3-checked-on-save.svg)

The broken setup never reaches a wallet. A policy that credential configurations still reference can't be deleted (`409`).

### The trace on every credential

Every credential issued under a policy carries its OID: in SD-JWT VC as the claim `credential_policy_oid`, always disclosed, and in mdoc as the data element `credential_policy_oid` in the namespace `dev.eudiplo.policy.1`. No specification defines a claim for this yet, so verifiers have to know the name.

The session records the policy, its version and the OID for each credential type:

```json
"issuancePolicies": [
  { "credentialConfigurationId": "student-pass", "policyId": "student-pass", "version": 2, "oid": "1.3.6.1.4.1.99999.1.1" }
]
```

A change of `oid` or `rules` stores a new version, and every version stays readable with `GET /api/issuer/policies/{id}/versions`, even after the policy was deleted. A year later, you can still answer "which rules applied to this pass?".

### One pass per student

"How many" is a setting of the credential configuration, `activeCredentials`. It keeps at most one active credential of this type per person: when the same person receives a new one, EUDIPLO revokes the previous ones.

```json
{
  "statusManagement": true,
  "activeCredentials": { "enabled": true, "tracking": "internal" }
}
```

It needs `statusManagement: true`, because revoking means flipping a bit in a status list. And, as always with revocation, only verifiers that check the status list see it.

To know that two passes belong to the same person, EUDIPLO needs a durable identifier. It takes the `iss` and `sub` of the access token from an [external authorization server](https://docs.eudiplo.dev/issuance/authorization-servers), for example your own student login, and remembers the person by a pseudonymous fingerprint of it. Tokens of the other authorization server types carry no such subject, so the setting is skipped for them.

One catch: up to version 11.3.0, a bug skips the setting for the first credential of an offer, so the old pass stays valid. The fix ships with the release after 11.3.0; don't rely on `activeCredentials` before that.

The external login also has a consequence for the policy above: the two wallet attestation rules don't allow an enabled external authorization server, because EUDIPLO can't require a wallet attestation there. With that policy in place, Riverton Transit can't also have "one pass per student" through `activeCredentials`. It has to decide which matters more, and change the policy or the setup accordingly.

### Hear back from the wallet

The notification endpoint is on by default. EUDIPLO publishes it in its issuer metadata as `notification_endpoint`:

```text
POST /issuers/{tenant}/vci/notification
```

To be told when a wallet reports, create a [webhook endpoint](https://docs.eudiplo.dev/reference/webhooks) for your backend and name it when you create the offer:

```json
{
  "response_type": "uri",
  "flow": "authorization_code",
  "credentialConfigurationIds": ["student-pass"],
  "webhookEndpointId": "issuance-events",
  "reference": "enrolment-2026-0815"
}
```

The flow is `authorization_code`: the policy requires a PID first, so EUDIPLO refuses a pre-authorized offer for this pass with `400`. `reference` is your own identifier, here an enrolment case, and comes back in every webhook. It is stored in plaintext, so never put personal data in it. When the wallet reports, your backend receives:

```json
{
  "type": "credential.notification",
  "notification": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "event": "credential_accepted",
    "credentialConfigurationId": "student-pass"
  },
  "session": "a6318799-dff4-4b60-9d1d-58703611bd23",
  "reference": "enrolment-2026-0815"
}
```

The webhook is stored and retried until your backend answers with `2xx`, for up to 72 hours by default. A delivery can arrive twice, so use the `event_id` of the envelope or the notification ID to skip duplicates.

### The session tells the story

Even without a webhook, EUDIPLO records every notification on the issuance session, and the session status shows where the issuance stands:

[![Session states of an issuance. Active: offer created. Fetched: the wallet received its credentials, no notification yet. Then completed after credential_accepted, or failed after credential_failure or credential_deleted, with failureCode and outcome.description. Without a notification, the session stays fetched.](/blog/issuance-policies-and-notifications/5-session-states.svg)](/blog/issuance-policies-and-notifications/5-session-states.svg)

| Status | Meaning |
| --- | --- |
| `active` | The offer was created. |
| `fetched` | The wallet received its credentials and has not sent a notification yet. |
| `completed` | The wallet reported `credential_accepted`. |
| `failed` | The wallet reported `credential_failure` or `credential_deleted`. |

For a failure, the event becomes the session's `failureCode`, and the wallet's own explanation, if it sent one, is kept in `outcome.description`. The Web Client shows both on the session page. So when the student calls support, the answer is one look away: `fetched` means the pass reached the wallet but the wallet never said more; `failed` with `credential_deleted` means the student rejected it.

The **first** event decides the session's status. Later events, for another credential of the same offer or a repeated notification, are stored and forwarded to the webhook, but don't change the finished session. To catch up after a failed delivery, read them from `notifications` of `GET /api/session/{id}`.

If your backend wants to follow the steps in between too, a webhook endpoint can list `session.fetched` and `session.expired` in its `events`. Those aren't sent by default.

## Takeaways

- An issuer has two blind spots: what it should check before signing, and what happens on the phone afterwards.
- An issuance policy turns "who, which wallet, which credential" into rules that EUDIPLO enforces whenever a configuration changes, not just once.
- Every credential carries the policy OID, and every session records the policy version it was issued under.
- "One pass per student" is `activeCredentials`: with a login at an external authorization server, and a release after 11.3.0, a new credential revokes the person's previous one.
- OID4VCI notifications tell the issuer whether the wallet stored the credential, failed or the user rejected it, but only at issuance, and only if the wallet sends one.
- EUDIPLO turns each notification into a session status, a failure code and a webhook to your backend.

## Try it yourself

- [Issuance policies](https://docs.eudiplo.dev/issuance/issuance-policies): every rule, versions and policies as files
- [Receive wallet notifications](https://docs.eudiplo.dev/issuance/notifications): the endpoint and the session status
- [Webhook events](https://docs.eudiplo.dev/reference/webhook-events): which events your backend can receive
- [Credential configuration](https://docs.eudiplo.dev/issuance/credential-configuration): `activeCredentials`, lifetime and key attestation
- [Integrate into your backend](https://docs.eudiplo.dev/cookbooks/integrate-backend): a cookbook that receives issuance notifications

Questions, or a wallet that never reports back? Come by on [Discord](https://discord.gg/5Q4bgBQABa).
