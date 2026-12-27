---
title: "When the phone is lost: revoking credentials together with their wallet"
description: A stolen phone gets its wallet revoked, but every credential on it stays valid. How issuers follow the wallet's status, and how EUDIPLO does it with one setting.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, trust, revocation]
image:
  src: wallet-unit-revocation.webp
  alt: "Illustration: A phone whose wallet is marked revoked with a red cross sends dashed arrows to three credential cards, and each of them now carries a red cross too, while Diplo looks on."
draft: true
---

On Saturday afternoon, someone's phone is stolen on the train. On it is their EUDI Wallet with three credentials: the national identity data (PID) from the state, a membership card from their sports club and a student card from their university.

That evening they call the wallet provider's hotline, and the provider revokes the wallet. Good. But what about the three credentials? The state, the sports club and the university have heard nothing. As far as they know, the credentials are fine, and a verifier who checks them will see three valid credentials.

This post is about that gap: why revoking a wallet does not revoke what is on it, why the obvious fixes don't close the gap, and how issuers can follow the wallet's status instead. At the end we show how EUDIPLO does this with one setting.

## The problem: the wallet and its credentials have different owners

A phone is not the only reason a wallet stops being trustworthy. A wallet provider also revokes wallets when:

- a device is reported lost or stolen,
- a version of the wallet app turns out to have a security hole,
- the secure hardware that guards the keys on a certain phone model is broken,
- the provider sees signs of tampering or fraud.

In each case, the provider knows that something is wrong with *one installation of its app on one device*. The credentials on that device, though, belong to other organisations. Each issuer signed its own credential and decides alone when it ends.

[![The wallet provider marks a stolen phone's wallet as revoked. The three credentials on it, a PID from the state, a club membership and a student card, are still marked valid by their issuers, who have not heard anything.](/blog/wallet-unit-revocation/1-the-problem.svg)](/blog/wallet-unit-revocation/1-the-problem.svg)

Can a thief use the credentials at all? Usually the keys sit in secure hardware and need the owner's PIN or fingerprint. But "usually" is exactly what fails when a wallet is revoked for a security hole. The whole point of the revocation is that the provider no longer vouches for the protection of those keys. Credentials bound to those keys should not outlive that promise.

## Why the obvious answers fall short

**A. The holder tells every issuer.** Someone who just lost their phone has other things on their mind. They may not remember which credentials they had, and they have no phone to look it up. If the wallet was revoked for a security hole in the app, the holders may not even know.

**B. The wallet provider tells every issuer.** The provider would have to know which credentials are in which wallet. In the EUDI Wallet, it deliberately does not: the wallet provider is not supposed to learn where its users go and what they collect. And it would need a channel to every issuer in Europe.

**C. Verifiers check the wallet too.** In the EUDI Wallet design, the wallet proves itself to issuers, not to verifiers. Verifiers see the credential, and the credential does not say "I live in wallet number X", for good privacy reasons.

What works is the other way round: **the issuer follows the wallet.** At issuance, the issuer remembers how to look up the wallet's status. Later, it looks it up on its own, and revokes its own credential when the wallet is gone.

## Wallet units and their attestations

To see how the issuer can do that, we need two terms.

A **wallet unit** is one installation of a wallet app on one device, together with the secure storage that holds its keys. If you install the same wallet on a new phone, you get a new wallet unit. If your phone is stolen, that one wallet unit is revoked, not the app for everybody.

When a wallet unit asks an issuer for a credential, it brings two statements signed by its wallet provider. [Trust, explained](/blog/trust-explained/) covers how an issuer checks them; here we only need what they say:

- the **wallet attestation**: "this app is a genuine instance of our wallet",
- the **key attestation**: "these keys are kept in secure storage of this level". In the EUDI Wallet, this is the wallet unit attestation (WUA).

[![A wallet unit: a wallet app on one phone with its secure key storage. The wallet provider signs a wallet attestation with client_status and a key attestation with key_storage_status. Both point to an entry in the provider's status list.](/blog/wallet-unit-revocation/2-wallet-unit.svg)](/blog/wallet-unit-revocation/2-wallet-unit.svg)

Both attestations can carry a **status**. It works like the status of any credential: a status list is a signed row of bits that the provider publishes, and each attestation points to one position in it. A `1` at that position means revoked, and anyone can download the list and read the bit.

In the current EUDI Wallet format (TS3 1.5), the wallet attestation carries its status in `client_status` and the key attestation in `key_storage_status`. Older formats use a top-level `status` claim:

```json
"key_storage_status": {
  "status": {
    "status_list": {
      "idx": 1207,
      "uri": "https://wallet-provider.example/status-lists/7"
    }
  },
  "exp": 1830297600
}
```

Instead of a status list, a provider may also use an **identifier list** (from ETSI TS 119 472-1): a signed list of the identifiers of revoked attestations. The idea is the same.

So the attestations give the issuer exactly what it needs: a public address where the wallet unit's status can be read, without asking the provider and without telling it which credential the question is about.

## Following the wallet unit

The issuer's side has three steps.

[![Sequence between wallet provider, wallet, issuer and verifier. At issuance the wallet sends its attestations, the issuer checks their status and remembers the status entries. Later the provider sets the bit to revoked. The issuer's regular check reads the provider's list, revokes its own credential and sends a webhook. A verifier checking the credential now sees revoked.](/blog/wallet-unit-revocation/3-flow.svg)](/blog/wallet-unit-revocation/3-flow.svg)

1. **At issuance, remember.** The wallet presents its attestations. The issuer checks them, including their status, and stores their status entries next to the status entry of every credential it issues to that wallet unit.
2. **Afterwards, look regularly.** The issuer reads the provider's status list for every wallet unit it follows. As with any status list, the same file serves many wallet units, so the provider does not learn which one the issuer cares about.
3. **When the wallet unit is revoked, revoke.** The issuer sets its own credentials to revoked in its own status list. From then on, every verifier sees the credential as revoked, without ever learning about the wallet.

This is not just a good idea. TS3 1.5 requires a PID provider to revoke a PID when the wallet attestation or the key attestation it was issued under is revoked, and ETSI TS 119 472-1 requires PID and attestation providers to check identifier lists of attestations too.

### A catch: how long does the provider keep the status?

A provider cannot maintain the status of every attestation forever. So the attestation says until when it does: the `exp` inside `client_status` or `key_storage_status`, the end of the **status maintenance period**. After that date, the provider may stop publishing a status for it, and following the wallet unit no longer works.

That means a credential that follows the wallet unit should not live longer than that period. TS3 1.5 requires this for the PID.

[![Timeline. The key attestation's status maintenance period ends on day 300. A credential configured for one year would end on day 365, so its expiry is moved to just before day 300. If the period has already ended, the credential is not issued.](/blog/wallet-unit-revocation/4-maintenance-period.svg)](/blog/wallet-unit-revocation/4-maintenance-period.svg)

## Wallet unit revocation in EUDIPLO

EUDIPLO does all three steps for you. You turn it on per credential type.

### Turn it on

Set `revokeWithWalletUnit: true` on the credential configuration. It needs status management, so that EUDIPLO has a status list to revoke in, and a required key attestation, so that there is a wallet unit to follow:

```json
{
    "statusManagement": true,
    "revokeWithWalletUnit": true,
    "config": {
        "keyAttestationsRequired": {}
    }
}
```

The API and the configuration import reject the setting without the other two. In the Web Client, it is **Revoke with Wallet Unit** under **Credential Features**; while it is on, **Status Management** and **Require Key Attestation** stay on. The setting applies to credentials issued while it is enabled.

You also need the wallet providers you accept in `walletProviderTrustLists` of the issuance configuration. EUDIPLO only trusts a status list that is signed under a certificate of that provider in those lists, so nobody else can revoke your credentials by publishing a list of their own.

### What EUDIPLO remembers

At issuance, EUDIPLO stores the status list or identifier list entry of the **key attestation** with the status entry of every credential issued for the keys it attests. When the `built-in` authorization server accepted a **wallet attestation** at its token endpoint, its entry is stored with those credentials too. Either one revoked is enough. An attestation that names no status entry cannot be followed. (Wallet attestations accepted by `chained`, `oid4vp` or external authorization servers are not followed yet.)

At issuance, EUDIPLO also checks that the attestations are not revoked already. `walletAttestationStatusCheckMode` decides what happens when a provider's list cannot be fetched: `strict` rejects the request, `best_effort` (the default) accepts it with a warning in the log, and `disabled` skips the check. `strict` also rejects attestations that name no status entry at all, so with it, every key attestation you accept can be followed. The later wallet unit check does not use this setting: even with `disabled`, the entries are recorded and followed.

### The regular check

Every `WALLET_UNIT_STATUS_CHECK_INTERVAL` seconds (by default 3600, so once an hour) and once after startup, EUDIPLO reads the status of every wallet unit it follows. Then:

- **Revoked** (`1`, or listed in an identifier list): EUDIPLO revokes the credentials issued under that attestation. The change is recorded in the audit log with the cause `wallet_unit_revoked` and the reason code `wallet_revoked`, like any other status change. Revocation is final.
- **Suspended** (`2`): logged, nothing changes. A suspended wallet unit may come back.
- **Cannot be read** (the list is down, its signature or certificate does not check out, or the provider is no longer in your trust lists): nothing is revoked, a warning is logged, and the next run tries again.

A credential leaves the check once it is revoked or expired, or when its configuration no longer has `revokeWithWalletUnit`.

### Tell the holder

Your backend probably wants to know, for example to tell the holder by email that they can get a new credential on their new phone. EUDIPLO sends a webhook per issuance session and credential configuration, to the webhook of the credential configuration or else of the offer (shown here without `event_id`, `sequence` and `occurredAt`, which every webhook body starts with):

```json
{
    "type": "credentials.revoked",
    "status": "revoked",
    "reason": "wallet_unit_revoked",
    "session": "a6318799-dff4-4b60-9d1d-58703611bd23",
    "reference": "member-0815",
    "credentialConfigurationId": "membership",
    "statusEntries": [
        { "uri": "https://issuer.example/issuers/club/status-management/status-list/1b4c…", "idx": 42 }
    ]
}
```

`reference` is your own reference from the offer, so you can find the member without looking up sessions.

### Expiry within the maintenance period

With `revokeWithWalletUnit: true`, EUDIPLO also handles the catch from above. It bounds every credential's expiry by the earlier end of the two status maintenance periods (`client_status.exp` and `key_storage_status.exp`). If the configured `lifeTime` would reach past that end, the credential expires one second before it. If the period has already ended, the credential request is refused with `credential_request_denied`, and the wallet has to come back with a fresher attestation.

## Takeaways

- Revoking a wallet unit does not revoke the credentials on it. Each issuer has to do that for its own credentials.
- The holder, the wallet provider and the verifier are all in a bad position to close that gap. The issuer is not.
- Wallet and key attestations carry a status entry. The issuer remembers it at issuance and reads it again later, without the provider learning which credential it is about.
- Credentials that follow a wallet unit should not live longer than the provider maintains that wallet unit's status.
- In EUDIPLO, `revokeWithWalletUnit: true` does all of it: it records the entries, checks them hourly by default, revokes, sends a webhook and bounds the expiry.

## Try it yourself

- Reference: [Revoke credentials with their wallet unit](https://docs.eudiplo.dev/trust/attestation#revoke-credentials-with-their-wallet-unit)
- Reference: [Wallet and key attestation](https://docs.eudiplo.dev/trust/attestation)
- Reference: [Revoke and suspend credentials](https://docs.eudiplo.dev/issuance/revocation)
- Reference: [Wallet unit revocation webhook](https://docs.eudiplo.dev/reference/webhooks#wallet-unit-revocation-webhook)
- Background: [Trust, explained](/blog/trust-explained/), on how issuers check wallets in the first place

Questions, or a wallet provider whose attestations EUDIPLO does not follow? Come by on [Discord](https://discord.gg/5Q4bgBQABa).
