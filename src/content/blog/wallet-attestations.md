---
title: "Is this a real wallet? Wallet and key attestations"
description: An issuer hands a credential to an app it has never seen. Wallet and key attestations tell it whether that app and its keys can be trusted, and how EUDIPLO checks them.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, trust, issuance]
image:
  src: wallet-attestations.webp
  alt: "Illustration: A phone keeps its key locked inside a chip, carries a green shield and is waved through to the issuer's building. A second phone keeps its key in a plain file, copies of the key spill out, and a red cross marks it. Diplo watches from the left."
draft: true
---

Picture a driving licence office that issues licences to anyone who shows up with a plastic sleeve. It never looks at the sleeve. Most people bring a proper wallet. Some bring a sleeve with a slit in the back, so the licence can be pulled out, photocopied and handed to a friend.

Digital credentials have the same problem, one level down. When someone taps "Add to wallet", the issuer's server gets a request from an app it has never seen before. In this post we look at why that matters, why the obvious checks don't work, and how **wallet attestations** and **key attestations** let an issuer know what it is talking to. At the end we show how EUDIPLO requires and checks them.

## The problem: the credential is only as safe as the key

A credential in the EU Digital Identity (EUDI) Wallet is bound to a key. The issuer writes the holder's public key into the credential before it signs it. Later, when the holder shows the credential, the wallet signs the presentation with the matching private key. The verifier checks that signature, so a copied credential alone is useless: you also need the key.

That only works if the private key stays where it is. A genuine wallet keeps it in secure hardware on the phone, where it can be used but not read out. A modified or fake wallet could do anything with it:

- store the key in a plain file, so the key and the credential can be copied to a second phone,
- skip the PIN or fingerprint check before each use,
- run on a rooted phone where other apps can read its memory,
- not be a wallet at all, but a script that collects credentials.

[![Kestrel Licence Office receives two identical requests. One comes from a genuine wallet that keeps the key in secure hardware. The other comes from a modified copy that stores the key in a file, so the key and credential end up on a second phone. Both requests look the same to the issuer.](/blog/wallet-attestations/1-the-problem.svg)](/blog/wallet-attestations/1-the-problem.svg)

To the issuer, both requests look the same. They use the same protocol, ask for the same credential and carry a valid key. The issuer needs a way to ask **"are you a genuine wallet, and where does this key live?"**, and to get an answer it can check.

## Three obvious answers, and why they fall short

[![Three naive approaches. A: a secret built into the app, which can be extracted from the app package and is the same for every install. B: trust what the app says about itself, which any client can fake. C: check every phone yourself, which means knowing every platform and every wallet.](/blog/wallet-attestations/2-naive-approaches.svg)](/blog/wallet-attestations/2-naive-approaches.svg)

**A. Build a secret into the wallet app.** The issuer gives each wallet app a client secret, and the app sends it along. But an app package can be taken apart, and the secret is the same in every install. Once one person extracts it, every fake app can use it. And it says nothing about the key.

**B. Trust what the app says.** The app could send "I'm the official wallet, version 3.2, and my key is in secure hardware". Anyone can write that into a request. A statement only counts if someone the issuer trusts has signed it.

**C. Check the phone yourself.** Phones can prove things about themselves: Android and iOS offer integrity checks and hardware-backed key attestation. But every platform does it differently, and the issuer would have to know every wallet app and every version, and follow every security update. There are many issuers and only a few wallet providers. The work belongs with the providers.

What we want is a signed statement from someone who knows the wallet and the phone, that the issuer can check in one standard way.

## The idea: the wallet provider vouches

Every wallet app comes from a **wallet provider**: the company or government body that builds and runs it. The provider knows its own app. When a user sets up the wallet on a phone, the provider can check that installation, for example with the platform's integrity checks and the phone's secure hardware. In the EUDI Wallet, such an installation is called a **wallet unit**.

Once the provider is satisfied, it signs two statements for the issuer to read.

[![The wallet provider signs two statements. The wallet attestation says this app is a genuine instance of the provider's wallet, and names the instance key. The key attestation lists the attested keys and says they are stored at level iso_18045_high and protected by user authentication at level iso_18045_high. Both carry a status entry and are signed with the provider's certificate.](/blog/wallet-attestations/3-two-attestations.svg)](/blog/wallet-attestations/3-two-attestations.svg)

**The wallet attestation** says: "this app is a genuine instance of our wallet." It names a key that belongs to this one instance. Whenever the wallet sends it, it adds a short proof, freshly signed with that instance key. So a copied attestation is worthless on its own: whoever sends it must also hold the key, which stays inside the genuine wallet. In OAuth terms, the wallet authenticates itself as a client. The EUDI specifications call this the wallet instance attestation (WIA).

**The key attestation** says: "these keys live in this kind of storage, and using them needs this kind of user authentication." It lists the keys (`attested_keys`) and states two levels:

- `key_storage`: how well the storage resists attacks, for example `iso_18045_high` for a secure element,
- `user_authentication`: how well the check before each use (PIN, fingerprint) resists attacks.

The values come from ISO/IEC 18045, which grades how much effort an attacker needs. An issuer of a high-value credential, such as a person identification (PID) credential, can insist on `iso_18045_high` and refuse anything weaker. In the EUDI Wallet, the key attestation is the wallet unit attestation (WUA).

The two answer different questions. The wallet attestation is about the **app**: is this a real wallet? The key attestation is about the **keys** the credential will be bound to: can they be copied?

### Who vouches for the provider?

A signed statement is only worth as much as the signer. Anyone can set up a "wallet provider" and sign glowing attestations for a fake app. So the issuer needs to know which providers count.

That is the job of a **wallet-provider trust list**: a signed list, published for the ecosystem, of the providers whose wallets are allowed in, with the certificates they sign attestations with. It is the same list format that verifiers use to decide which credential issuers to believe, only with wallet-provider entries. [Trust, explained](/blog/trust-explained/) shows where this fits among the other trust relationships.

### Wallets get revoked too

A phone is stolen. A wallet version turns out to have a security hole. A device is found to be rooted. The provider then **revokes the wallet unit**: its attestations are no longer valid, even though their signatures still check out.

Attestations handle this the same way credentials do: they carry a reference to a **status list**, a signed row of bits the provider publishes, with one position per attestation. The issuer downloads the list and reads the bit. `0` means valid, `1` revoked, `2` suspended.

That covers new requests. But what about credentials the issuer already handed to that wallet? They are still bound to keys that may now be in the wrong hands. The issuer has to keep watching the attestation's status after issuance, and revoke its own credentials when the wallet unit is revoked. The EUDI specifications require exactly that from PID providers.

## How an issuer checks it, step by step

[![The wallet sends the wallet attestation and a proof of possession to the PAR and token endpoints. EUDIPLO checks the signatures, the path to a wallet provider in the trust list and the status. Then the wallet sends the key attestation with its credential request. EUDIPLO checks the signer, that the proof key is in attested_keys, the levels and the status, and issues the credential bound to the attested key.](/blog/wallet-attestations/4-issuance-flow.svg)](/blog/wallet-attestations/4-issuance-flow.svg)

1. When the wallet starts the authorization, and again when it asks for a token, it sends its wallet attestation and a proof of possession of the instance key.
2. The issuer checks both signatures and follows the attestation's certificate chain to a provider on the wallet-provider trust list.
3. If the attestation names a status list entry, the issuer downloads the list and checks that the wallet unit is not revoked or suspended.
4. With the credential request, the wallet sends a key attestation along with the proof that it holds the key.
5. The issuer checks that a trusted provider signed it, that the proven key is one of the attested keys, that the levels are high enough and that it is not revoked.
6. It issues the credential, bound to the attested key.

## Wallet and key attestations in EUDIPLO

EUDIPLO checks both attestations when it issues credentials. You decide which trust lists count, whether attestations are required, and how strict the status check is.

### 1. Tell EUDIPLO which providers to trust

Reference one or more wallet-provider trust lists in the issuance configuration. Each entry is either a list published by someone else, with the certificate that signs it:

```json
{ "url": "https://...", "verifierX509Der": "MIIB..." }
```

or a list you manage in EUDIPLO yourself, created under **Trust Lists** with the profile **Wallet providers**:

```json
{ "trustListId": "wallet-providers" }
```

Then put the lists into the issuance configuration and require wallet attestation on the authorization server:

```json
{
    "walletProviderTrustLists": [{ "trustListId": "wallet-providers" }],
    "authorizationServers": [
        { "type": "built-in", "id": "issuer-built-in", "walletAttestationRequired": true }
    ]
}
```

A few rules worth knowing:

- An attestation that arrives without a configured trust list is always rejected. EUDIPLO never trusts a provider by default.
- `walletAttestationRequired` is `false` unless you set it. Then a wallet may skip the attestation, but one it sends must still be valid and trusted.
- EUDIPLO advertises attestation-based client authentication (`attest_jwt_client_auth`) in its authorization server metadata only when attestation is required.
- An authorization server can override `walletAttestationRequired`, `walletProviderTrustLists` and the status check mode. Otherwise it uses the values of the issuance configuration.
- Wallet attestations are checked at the PAR and token endpoints of the authorization servers EUDIPLO runs itself (`built-in`, `chained` and `oid4vp`). An external authorization server checks wallets by its own rules.

### 2. Require key attestations per credential type

Key attestations are set on the credential configuration, because the right level depends on the credential. A library card does not need what a PID needs:

```json
{
    "config": {
        "proofTypesSupported": ["attestation"],
        "keyAttestationsRequired": {
            "key_storage": ["iso_18045_high"],
            "user_authentication": ["iso_18045_high"]
        }
    }
}
```

With `keyAttestationsRequired`, every proof in a credential request must carry a key attestation, every proven key must be listed in its `attested_keys`, and the attestation must state one of the listed levels. Anything else is rejected with `invalid_proof`. EUDIPLO publishes the requirement as `key_attestations_required` in the issuer metadata, so wallets know in advance. An empty object `{}` requires a key attestation without any minimum level.

Wallets send the key attestation either as an `attestation` proof, where EUDIPLO issues one credential per attested key (and refuses more keys than the batch size), or inside a `jwt` proof as its `key_attestation` header. Key attestations are always checked against the issuance configuration's `walletProviderTrustLists`, also when they are optional.

### 3. Decide how strict the status check is

Both attestations may name a status list entry. `walletAttestationStatusCheckMode` decides what happens when that entry says revoked, or when the list can't be checked:

| Mode | Revoked or suspended | Status list cannot be fetched | Status list invalid or not the named list |
| --- | --- | --- | --- |
| `strict` | rejected | rejected | rejected |
| `best_effort` (default) | rejected | accepted, with a warning in the log | rejected |
| `disabled` | accepted | accepted, not fetched | accepted |

`strict` also rejects an attestation that names no status entry at all; the other two modes accept it.

`best_effort` keeps issuance running when a provider's list is briefly unreachable. `strict` gives up availability for certainty. For a high-value credential, `strict` is usually the right choice.

EUDIPLO also requires the status list to be signed by the same provider, under its revocation certificate from the trust list, or under its attestation certificate if it lists none. A status list signed by anyone else rejects the attestation, unless the mode is `disabled`.

### 4. Revoke credentials with their wallet unit

Checking at issuance is half the job. Set `revokeWithWalletUnit: true` on a credential configuration, and EUDIPLO keeps watching:

```json
{
    "statusManagement": true,
    "revokeWithWalletUnit": true,
    "config": {
        "keyAttestationsRequired": {}
    }
}
```

[![Timeline. Day 0: EUDIPLO issues a credential and remembers the status entry of the key attestation. Day 40: the phone is stolen and the wallet provider revokes the wallet unit; its status bit becomes 1. At the next hourly check, EUDIPLO reads the bit, revokes the credentials issued to that wallet unit and sends a webhook. New requests from that wallet unit fail the status check at issuance.](/blog/wallet-attestations/5-revoke-with-wallet-unit.svg)](/blog/wallet-attestations/5-revoke-with-wallet-unit.svg)

- At issuance, EUDIPLO remembers the status reference of the key attestation with every credential issued for its keys. It does the same for the wallet attestation that its `built-in` authorization server accepted.
- Every hour by default (`WALLET_UNIT_STATUS_CHECK_INTERVAL`), and once after startup, it reads the status of every wallet unit it follows.
- When an attestation is revoked, EUDIPLO revokes the credentials issued under it and sends a wallet unit revocation webhook to your backend. This revocation is final. A suspended wallet unit is logged, but nothing changes.
- If a list can't be read, nothing is revoked, and the next run tries again.

It needs status management for your own credentials (you can only revoke what has a status list position) and a required key attestation (there has to be something to follow).

Attestations that follow version 1.5 of TS3, the EUDI specification for them, also say until when the provider maintains their status. After that date, revoking the wallet unit no longer reaches your credential. With `revokeWithWalletUnit`, EUDIPLO caps the credential's expiry at that date, and refuses the request when the period has already ended.

## Takeaways

- A credential is bound to a key, so it is only as safe as the place the key is kept, and the issuer can't see that place.
- Secrets built into apps can be extracted, and self-descriptions can be faked. The wallet provider is the one who can check the app and the phone.
- A wallet attestation says "this is a genuine instance of our wallet", and a proof of possession makes a copied attestation useless on its own.
- A key attestation says which keys are attested and at which level they are stored and protected.
- Wallet-provider trust lists decide which providers count, and status lists tell the issuer when a wallet unit has been revoked.
- In EUDIPLO you reference the trust lists, require wallet attestation per authorization server and key attestation per credential type, pick a status check mode, and let `revokeWithWalletUnit` revoke credentials when their wallet unit is revoked.

## Try it yourself

- Reference: [Wallet and key attestation](https://docs.eudiplo.dev/trust/attestation)
- Reference: [Authorization servers](https://docs.eudiplo.dev/issuance/authorization-servers)
- Reference: [Trust lists](https://docs.eudiplo.dev/trust/trust-lists)
- Specification: [OpenID for Verifiable Credential Issuance 1.0](https://openid.net/specs/openid-4-verifiable-credential-issuance-1_0.html), Appendix D (key attestations) and E (wallet attestations)
