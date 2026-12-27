---
title: "Every clock in a credential: expiry, certificate lifetimes and key rotation"
description: A credential, its signing certificate, the CA above it and the status list each run on their own clock. Why they have to fit inside each other, and how EUDIPLO keeps them in line while keys rotate.
date: 2026-12-10
tags: [deep-dive, trust, eudi-wallet, key-rotation]
image:
  src: validity-and-key-rotation.webp
  alt: "Illustration: Stacked bars, each fitting inside the one above, with a check mark where the last one ends, a clock in the corner, and a dashed arrow passing from an old key to a new yellow key. Diplo watches from the left."
draft: true
---

In November, the Northside Rowing Club issues a membership credential to one of its members. It says "valid until next November". In February, the member shows it at a partner gym, and the gym's system rejects it. Nobody revoked it. Nobody changed anything. The wallet still shows a valid membership.

What happened? The certificate the club used to sign the credential ended in January. The credential had a longer life than the key that vouches for it, and nobody noticed until a verifier did the math.

In this post we look at the different clocks inside a credential, why they have to fit inside each other, and why signing keys have to be replaced regularly at all. At the end we show how EUDIPLO keeps the clocks in line for you.

## The problem: one credential, four clocks

A credential is not checked on its own. The verifier checks a whole stack of signed things, and each of them has its own validity period:

- **The credential** has an expiry date (`exp` in an SD-JWT VC, `validUntil` in an mdoc), set by the issuer.
- **The signing certificate** holds the public key that checks the credential's signature. It has a "not after" date.
- **The CA certificate** above it signed the signing certificate. It has a "not after" date too, usually years away.
- **The status list token**, which says whether the credential is revoked, is signed again and again and is valid for a short time, often an hour.

Each layer only means something as long as the layer it depends on is valid. A credential whose certificate has expired is like a signed letter from someone whose ID card has expired: the signature may be real, but the proof of who signed it has run out.

[![Four timelines over two years: the CA certificate runs for ten years, the signing certificate for one year, a credential issued in month ten for one year, and a status list token renewed every hour. The credential's last ten months lie after the signing certificate has ended, marked in red as the time when it no longer verifies](/blog/validity-and-key-rotation/1-four-clocks.svg)](/blog/validity-and-key-rotation/1-four-clocks.svg)

The dangerous part is that this failure is silent. The credential looks fine in the wallet. The issuer sees no error when it signs. It only shows up later, at a verifier, as "certificate expired", for a person who has done nothing wrong.

## Three obvious answers, and why they fall short

**A. Give the signing certificate a very long life.** Ten years, and the problem never comes up. But then one key signs everything for ten years. If it leaks, an attacker can sign credentials that look perfect for a decade, and every credential ever issued is under suspicion. Profiles also set limits: ISO/IEC 18013-5, the standard behind the mobile driving licence, allows document signer certificates at most 457 days.

**B. Let the verifier check the certificate as it was when the credential was signed.** The credential says when it was issued (`iat`), so why not check the certificate on that date? Because `iat` is written by whoever signs. There is no trusted timestamp. Someone who gets hold of an old, expired key could sign a new credential, write last year's date into `iat`, and the check would pass. So a verifier checks the chain as it is **now**.

**C. Quietly cut the credential short.** If the certificate ends in January, issue a credential that ends in January too. Now the member who was promised a year gets two months, without anyone telling them or the club. Every credential gets a different, surprising lifetime depending on where in the key's life it was signed.

What we want is short-lived keys, credentials that last as long as promised, and certificates that always outlive the credentials they sign.

## The idea: clocks that fit inside each other

The rule is simple to state: **each clock has to end before the clock it depends on.**

- A credential ends before its signing certificate ends.
- A signing certificate ends before its CA certificate ends.
- A status list token ends before the certificate that signs it ends.

A verifier then checks every layer against the same moment, *now*. If now lies inside every validity period, the stack is valid. If any one has ended, or has not started yet, the whole check fails.

[![A vertical line marks the moment of the check. It crosses five validity periods: the CA certificate, the signing certificate, the credential from nbf to exp, the status list token and its signing certificate. Each check passes because the line lies inside each bar. A second line marks the same check a few months later, which fails because the signing certificate has ended](/blog/validity-and-key-rotation/2-verifier-checks.svg)](/blog/validity-and-key-rotation/2-verifier-checks.svg)

So the issuer has to plan ahead. When it signs a credential that lasts a year, the signing certificate needs at least a year left, at that moment. For an overview of who checks whose certificate in the first place, see [Trust, explained](/blog/trust-explained/).

## Why keys have to rotate

If certificates must outlive credentials, the easy way out would be answer A: one long-lived key. Rotation, replacing the signing key with a fresh one on a schedule, is the better way, for a few reasons:

- **Less damage when a key leaks.** A key that signs for 90 days and is then retired is worth much less to an attacker than a key that signs for ten years. After a leak, you know which credentials are affected: the ones signed in that window.
- **A practiced routine.** A team that rotates every 90 days knows the process works. A team that rotates once a decade finds out on the day it has to.
- **Profiles ask for it.** With a 457-day limit on document signer certificates, rotation is not optional for mdoc issuers.

Rotation creates a new problem, though. Verifiers must keep trusting the new key, and credentials signed with the old key must keep verifying. Two things make that work:

1. **A CA that stays the same.** The issuer keeps a CA certificate that lives for years, and each new signing key gets a certificate from it. Trust lists list the CA, not the signing key, so nothing changes for verifiers when the key rotates.
2. **Old certificates stay valid.** A retired key no longer signs, but its certificate keeps running until it ends. Credentials signed with it still carry its certificate in their `x5c` header and still verify.

## The timing: when to rotate

Rotation and validity have to be planned together. Take credentials that last one year and a key that is rotated every 90 days.

The last credential a key signs is signed on day 90 and ends on day 455. So the key's certificate has to last at least until then: 90 days of signing plus 365 days of credential lifetime, plus a small margin. That's where 457 days comes from, which happens to be exactly the ISO limit.

[![Timeline of three rotations every 90 days. Each signing key signs for 90 days, but its certificate runs for 457 days, so the last credential it signed, ending one year after day 90, still lies inside it. The CA certificate above stays the same across all rotations](/blog/validity-and-key-rotation/3-rotation-overlap.svg)](/blog/validity-and-key-rotation/3-rotation-overlap.svg)

In other words, a key may only sign as long as its certificate still has the longest credential lifetime left. After that, it has to step aside, whether or not its rotation interval is over.

## Clocks in EUDIPLO

EUDIPLO treats the rule "the certificate outlives the credential" as a hard rule, and arranges rotation around it.

### Set up a key chain that rotates

A **key chain** in EUDIPLO is a signing key with its certificate chain. For credentials, use one with its own CA (`internalChain`), or import your own CA (an external CA chain). EUDIPLO creates a root CA valid for ten years and signing certificates under it, and rotates the signing key:

```bash
curl -X POST "$EUDIPLO_URL/api/key-chain" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  --data '{
    "usageType": "attestation",
    "type": "internalChain",
    "description": "Membership signing key",
    "rotationPolicy": { "enabled": true, "intervalDays": 90, "certValidityDays": 457 }
  }'
```

- `intervalDays` is how often the key is replaced.
- `certValidityDays` is how long each new signing certificate is valid. It defaults to 365. New signing certificates never end after the CA certificate that issues them.
- The docs give a rule of thumb: `certValidityDays` of at least `intervalDays` plus the longest credential `lifeTime` plus two days.
- Where the private keys live is up to the [KMS provider](https://docs.eudiplo.dev/operate/kms): the database, Vault, AWS KMS, an HSM over PKCS#11, or your own signing service. Rotation keeps the key chain's signing algorithm.

A daily check, which also runs when the backend starts, rotates every key chain whose interval has passed. You can rotate at any time with `POST /api/key-chain/{id}/rotate`.

### Set the credential's clock

The credential configuration sets how long credentials last, in seconds, and which key chain signs them:

```json
{
    "vct": "urn:example:membership:1",
    "lifeTime": 31536000,
    "keyChainId": "membership-signing",
    "statusManagement": true
}
```

A single offer can only shorten this, per credential type, with `credentialLifetimeSeconds`, for example a one-day credential for a guest pass. It can never make a credential last longer than the configuration allows.

### Refuse instead of failing later

When a wallet asks for a credential, EUDIPLO compares the credential's expiry with the end of the signing certificate and of its CA certificate. If the credential would outlive either one, the request is refused with `credential_request_denied`, and the backend log names the key chain and both dates.

EUDIPLO does **not** shorten the lifetime you configured to fit the certificate. A refused credential is visible and can be fixed. A credential that is quietly two months long is not. (One exception: an mdoc without any `lifeTime` gets a default of one year, which ends no later than its certificate chain.)

### Rotate early when the certificate runs short

The rotation check doesn't only look at `intervalDays`. It also looks at the longest `lifeTime` of all credential configurations that use the key chain. Once the signing certificate has less than that left, plus a margin of one day and one hour, the key is rotated, even before its interval is over. So a key signs for about `min(intervalDays, certValidityDays − longest lifeTime)`.

[![Two cases for a key chain with 457-day certificates and a 90-day interval. With one-year credentials, the key signs for the full 90 days. After someone raises the lifeTime to 400 days, EUDIPLO rotates the key after about 56 days, because from then on its certificate could no longer cover a new credential. A third case with certValidityDays shorter than the lifeTime: no rotation helps, and credentials are refused](/blog/validity-and-key-rotation/4-early-rotation.svg)](/blog/validity-and-key-rotation/4-early-rotation.svg)

This matters when someone changes a credential type. Raise `lifeTime` from one year to 400 days, and the key chain adapts on its own. Only if `certValidityDays` itself is shorter than the longest `lifeTime` (plus the margin) can no rotation help: the log reports it at every check, and those credentials are refused until you change the key chain or the lifetime.

Key chains without rotation are never rotated automatically. Once their certificate has less than a credential's `lifeTime` left, that credential is refused until you rotate the key chain or renew its certificate.

### Old keys stay published, until they shouldn't

After a rotation, the replaced key no longer signs, but EUDIPLO keeps publishing it until its certificate chain expires: in the OpenID Federation entity configuration, where verifiers look up keys by `kid`, and in trust lists built from the key chain. With an internal or external CA chain, the CA is the same before and after, so trust lists don't need a new entry at all.

If a key may have leaked, you want the opposite. Rotate and withdraw the old key at once:

```bash
curl -X POST "$EUDIPLO_URL/api/key-chain/$KEY_ID/rotate?withdrawReplacedKey=true" \
  -H "Authorization: Bearer $TOKEN"
```

What that key signed then no longer verifies where verifiers look the key up or trust its self-signed certificate. Update the trust lists that list it as well.

For verifiers who trust your CA, that is not enough. The leaked key's certificate still chains to the same CA, so what it signs keeps verifying until that certificate expires. To shut it out, create a new key chain with a new CA and replace the old CA on the trust lists. That also ends the credentials signed under the old CA, so issue them again.

### The status list's clock

Status list tokens follow the same rule. A token is valid for its `ttl`, one hour by default, but never longer than its signing certificate chain: if the chain ends sooner, the token's `exp` is the end of the chain. Once the chain has expired, EUDIPLO signs no token, and the status list endpoint answers `503` until the key chain is rotated or its certificate renewed. Status changes in that time are stored and appear in the first token signed afterwards.

### Imported certificates need care

Rotating a standalone or imported key chain replaces its certificate with a self-signed one. So don't rotate a key chain whose certificate comes from a registrar or your own PKI. Import the renewed key and certificate, [request a renewed certificate with a CSR](https://docs.eudiplo.dev/trust/keys-and-certificates#request-a-certificate-with-a-csr), or use an external CA chain, where EUDIPLO creates and rotates the signing keys under your CA.

### As a verifier

When EUDIPLO checks a presented credential, it checks the signatures and the validity periods of the certificate path up to the certificate on the trust list, for the credential and for its status list. An expired certificate anywhere in that path fails the check, whatever `iat` says.

## Takeaways

- A credential, its signing certificate, the CA and the status list token each have their own validity period, and each has to end before the one it depends on.
- Verifiers check all of them against *now*, because `iat` is not a trusted timestamp. A credential that outlives its certificate silently stops verifying.
- Rotating signing keys limits the damage of a leaked key; a CA that stays the same keeps verifiers' trust through every rotation.
- Plan certificate validity as rotation interval plus longest credential lifetime plus a margin: 90 days and one year give 457 days.
- EUDIPLO refuses credentials that would outlive their certificate, rotates keys early when the certificate runs short, caps status list tokens at the chain's end and keeps old keys published until they expire.

## Try it yourself

- Reference: [Keys and certificates](https://docs.eudiplo.dev/trust/keys-and-certificates), especially [Rotate keys](https://docs.eudiplo.dev/trust/keys-and-certificates#rotate-keys) and [Certificate validity covers the credentials](https://docs.eudiplo.dev/trust/keys-and-certificates#certificate-validity-covers-the-credentials)
- Reference: [Credential configuration](https://docs.eudiplo.dev/issuance/credential-configuration) (`lifeTime`) and [Credential lifetime in offers](https://docs.eudiplo.dev/issuance/credential-offers#credential-lifetime)
- Operations: [Key Management (KMS)](https://docs.eudiplo.dev/operate/kms)
- Specification: [ISO/IEC 18013-5](https://www.iso.org/standard/69084.html) (mobile driving licence, Annex B certificate profiles)
