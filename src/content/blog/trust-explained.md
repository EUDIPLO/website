---
title: "Trust, explained: who trusts whom in the EUDI Wallet ecosystem"
description: Access certificates, registration certificates, trust lists, OpenID Federation and wallet attestations, sorted by who proves what to whom, and how EUDIPLO checks each one.
date: 2026-12-13
updated: 2026-12-24
tags: [trust, deep-dive, eudi-wallet]
image:
  src: trust-explained.webp
  alt: "Illustration: An issuer building, a shop and a phone form a triangle of dashed lines. Each line carries a symbol: a list between building and shop, a green shield between building and phone, and a badge between shop and phone."
draft: false
---

In real life, trust takes years to build and seconds to lose. In the EUDI Wallet ecosystem it takes an X.509 chain, two JWTs and a signed list from ETSI. That's less romantic, but much easier to audit.

If you've opened the trust part of the EUDI specs and closed it again, I get it. There are access certificates, registration certificates, Lists of Trusted Entities, Trusted Lists (yes, those are different things), federation trust anchors, wallet attestations and key attestations. Each one gets explained on its own, and almost never alongside the others.

This post covers all of them through one question: **who proves what to whom?** Once you have that map, the acronyms fall into place.

## The map: four directions

A wallet and a service talk in two roles, so there are four directions of trust:

[![The verifier, the wallet and the issuer, stacked. The verifier sends the wallet its access certificate and registration certificate (1). The issuer sends the wallet a signed credential with its certificate chain (2). The wallet shows the credential to the verifier, which checks the issuer against trust lists or OpenID Federation (3). The wallet proves itself to the issuer with a wallet attestation and a key attestation, checked against wallet-provider lists (4).](/blog/trust-explained/1-map.svg)](/blog/trust-explained/1-map.svg)

One rule to keep in mind: **wallets never present registration certificates.** Services present theirs to wallets, and wallets prove themselves with attestations. Let's go through the directions one at a time.

## 1. Verifier → wallet: "Who are you, and why do you want that?"

When a verifier asks for data, the wallet wants answers to two separate questions, and each one has its own certificate.

**The access certificate answers "who are you?"** It's a normal X.509 certificate, issued to a relying party by a provider the ecosystem trusts. EUDIPLO signs every presentation request with it, and the certificate also determines the `client_id` the wallet sees. Think of it as the company badge at the door.

**The registration certificate answers "what are you allowed to ask for?"** It's a JWT issued by a registrar. It lists exactly which credentials and claims this relying party registered, and why (the GDPR purpose). EUDIPLO adds it to the request as `verifier_info`. Think of it as the signed permit that says the person with the badge is allowed into the server room, but not the CEO's office.

[![A presentation request opened up: the access certificate in the header and the registration certificate in verifier_info both name the relying party LEIXG-529900T8BM49AURSDO55; the registration certificate authorizes given_name and birthdate of a PID, exactly what the DCQL query asks for; and it expires on 30 June 2027. EUDIPLO checks the same relying party, no overasking, and validity before every request.](/blog/trust-explained/2-badge-and-permit.svg)](/blog/trust-explained/2-badge-and-permit.svg)

A badge without a permit is just a stranger with a lanyard. A permit without a badge is a piece of paper anyone could have found. So EUDIPLO checks both, and that they belong together:

- **Overasking check.** The registration certificate has to cover everything the DCQL query asks for: each requested credential must match an authorized one in format and metadata, and every requested claim must be registered. Asking for *more* than registered fails. Asking for *less* is fine; EUDIPLO accepts it since 11.1, and nobody ever complained about a verifier that was too modest. If the query grows, the registration has to grow with it: request a new certificate.
- **Access certificate match.** Starting with 11.0, the registration certificate must have been issued to the **same relying party** as the access certificate that signs the request. EUDIPLO compares the registration certificate's `sub` with the relying party identifier of the access certificate (the `organizationIdentifier` for a legal person, the `serialNumber` for a natural person), as ETSI TS 119 475 describes. Wallets do this check anyway, and I'd rather EUDIPLO fails at configuration time than your users fail at the checkout.
- **Time.** An expired registration certificate isn't sent.

All three checks run when you save a presentation configuration, when you run `eudiplo config plan`, and again on every request. A broken setup never reaches a wallet.

## 2. Issuer → wallet and verifier: "This credential is really from me"

An issuer signs every credential with a key from its **attestation key chain**. The certificate chain travels inside the credential (`x5c` for SD-JWT VC, `x5chain` for mDOC), so anyone can check the signature later.

Two design decisions matter here.

**Use a CA chain, not a lone certificate.** EUDIPLO can create a key chain with its own root CA, or use a CA you import. The leaf key that signs credentials then rotates regularly while the CA stays the same. Trust lists publish the CA, so your entry stays valid through every rotation. Without the CA, you'd update your trust list entry every 90 days and wonder why verifiers keep breaking.

**The certificate has to outlive the credential.** This one is subtle. Credentials carry no trusted timestamp, so a verifier checks the certificate chain as it is *now*, not as it was when the credential was issued. If the signing certificate expires before the credential does, the credential either stops verifying, or the verifier has to trust the `iat` claim. Trusting `iat` also means that someone holding a leaked old key could sign backdated credentials.

[![Two timelines. Top: a signing certificate valid 365 days and a credential issued on day 60 that is valid one year; it would end 60 days after the certificate, so EUDIPLO refuses it. Bottom: a certificate valid 457 days whose key signs for 90 days, then rotates; the last credential it signs ends on day 455, before the certificate. Rule of thumb: certValidityDays at least intervalDays plus the longest lifeTime plus 2 days.](/blog/trust-explained/3-certificate-lifetime.svg)](/blog/trust-explained/3-certificate-lifetime.svg)

Starting with 11.0, EUDIPLO refuses to issue a credential that would outlive its signing certificate, and it rotates keys *early* when the remaining certificate validity can no longer cover the longest credential lifetime. As a rule of thumb, `certValidityDays` should be at least `intervalDays` plus the longest credential `lifeTime` plus two days. For credentials valid a year with 90-day rotation, that's 457 days, which happens to be exactly the maximum ISO 18013-5 allows for document signers. Sometimes the specs line up.

Issuers can also publish a **registration certificate** of their own in the credential issuer metadata (`issuer_info`). It lists the credential types they're registered to issue, so wallets can tell a registered issuer from an enthusiastic one.

## 3. Wallet → verifier: "Do I trust whoever issued this?"

Here's the part people most often get wrong: a valid signature only proves the credential wasn't changed. It doesn't prove the issuer is someone you should believe. Anyone can create a key pair and sign a perfectly valid "PID" for Mickey Mouse.

So for every credential it requests, a verifier says which issuers it accepts, in the `trusted_authorities` of the DCQL query. EUDIPLO supports two ways to do that.

### Trust lists

A **List of Trusted Entities (LoTE, ETSI TS 119 602)** is a signed JWT naming trusted entities, each with an issuance certificate and a revocation certificate. EUDIPLO both **publishes** lists you manage (handy for your own ecosystem of issuers) and **reads** lists published by others. For qualified attestations (QEAAs), it also reads **ETSI TS 119 612 Trusted Lists** in XML, directly or through the EU's list of trusted lists.

To accept a credential, EUDIPLO:

1. loads the lists, checks their signatures, and throws away any that are expired or **older than a list it already accepted**. It tracks each list's sequence number, so nobody can replay last month's list that still contains an issuer who has since been removed.
2. builds a certificate path from the credential's chain to a certificate listed as an *issuance* service (PID, Pub-EAA or EAA). A certificate the same entity uses for something else, like its wallet solution, doesn't count, even for an entity that's also a PID provider.
3. checks that the **status list** was signed under a revocation certificate of the **same** entity. Otherwise, a trusted issuer A plus a status list from someone else could make a credential look unrevoked.

[![The credential is signed by a signing certificate issued by the issuer CA, which the trust list lists as the issuance service of the entity Example Club. The credential's status list is signed by a status list certificate, listed as the revocation service of the same entity. A status list signed by another entity's certificate is rejected.](/blog/trust-explained/4-trust-check.svg)](/blog/trust-explained/4-trust-check.svg)

### OpenID Federation

Instead of a list, you can name a federation **trust anchor**. EUDIPLO resolves the chain from the issuer's entity configuration up to the anchor and verifies every statement on the way. One detail matters: an issuer naming a trust anchor in its `authority_hints` proves nothing. Anyone can write "my mum vouches for me". The anchor, or an intermediate below it, has to list the issuer in a **signed subordinate statement**. And you register the anchor's keys out of band, so whoever runs DNS can't quietly swap in their own anchor.

### And for development?

Every credential needs at least one trust entry. For tests and interop events, a presentation configuration can opt in with `allowUntrustedIssuers`. It's per configuration, it's off by default, and the Web Client shows a warning as long as it's on. It's a debugging tool, not an on-switch for production.

## 4. Wallet → issuer: "Are you a real wallet?"

Issuers have trust problems too. Before handing over a PID, an issuer wants to know two things:

- **Wallet attestation:** is this OAuth client a genuine app of a trusted wallet provider, or a script on someone's laptop? EUDIPLO checks it at the PAR and token endpoints.
- **Key attestation:** how are the holder keys protected (secure element, software, which user authentication)? EUDIPLO checks it at the credential endpoint.

Both are signed by the wallet provider and checked against **wallet-provider trust lists**: the same LoTE format, just with wallet-solution service types. That's one trust machinery for both directions, which is exactly what you want from something you'll have to debug at 2 a.m.

## The cheat sheet

| You are | You present | You check |
| --- | --- | --- |
| Verifier | Access certificate, registration certificate | Issuer trust (trust lists or federation), status lists |
| Issuer | Credential signing chain, optionally signed metadata and a registration certificate | Wallet attestation, key attestation |
| Wallet | Wallet attestation, key attestation | Access + registration certificate of verifiers, issuer certificates |

## Three principles behind how EUDIPLO handles trust

If you only remember one section, make it this one:

1. **Refuse rather than quietly weaken.** An expired list, a mismatched registration certificate, a credential that outlives its certificate: EUDIPLO says no and logs why, instead of guessing.
2. **Fail when you save, not when your user scans.** The checks that can run at configuration time do run then: in the API, in the Web Client and in `eudiplo config plan`.
3. **Trust is per tenant.** Trust lists, federation anchors and the sequence numbers EUDIPLO remembers all belong to one tenant. One tenant's trust decisions never leak into another's.

## Try it yourself

- [Trust overview](https://docs.eudiplo.dev/trust/) is the same map, with links to every detail
- [Your first presentation, chapter 3](https://docs.eudiplo.dev/cookbooks/first-presentation) publishes a trust list and verifies against it
- [Accept only trusted issuers](https://docs.eudiplo.dev/cookbooks/trusted-issuers) shows what happens when an untrusted issuer knocks
- [EUDI Hub](https://docs.eudiplo.dev/trust/eudi-hub) explains how to get real access and registration certificates for the German ecosystem

Questions, or a trust setup that doesn't do what you expect? Come by on [Discord](https://discord.gg/5Q4bgBQABa). We trust you. Within the constraints of your certificate path, of course.
