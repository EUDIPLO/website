---
title: "Anyone can sign a credential. So who do you believe?"
description: "Trust lists explained from scratch: why a valid signature isn't enough, what a trust list contains, and how EUDIPLO checks and publishes them."
date: 2026-12-10
tags: [trust, trust-lists, deep-dive, eudi-wallet]
image:
  src: trust-lists.webp
  alt: "Illustration: A signed list of three trusted organisation buildings, each with a green check and a gold seal at the bottom. A fourth building outside the list is marked with a red cross, while Diplo watches."
draft: true
---

Someone applies for a job and shows a master's degree from their wallet. The employer's system checks it: the signature is valid, the data has not been changed, and the issuer is "University of Example". Should the employer believe it?

Not yet. In this post we look at why a valid signature is not enough, why the trust model of the web doesn't fit, and how **trust lists** close the gap. At the end we show how EUDIPLO reads trust lists as a verifier and publishes its own.

*For the big picture of who trusts whom in the EUDI Wallet ecosystem, read [Trust, explained](/blog/trust-explained/) first. This post goes deep on one part of it: trust lists.*

## The problem: a signature tells you who signed, not who they are

A digital signature proves one thing: the data was signed with a certain key and has not been changed since. It says nothing about *who owns that key*.

The name "University of Example" is just text inside a certificate. Anyone can create a key pair in a few seconds and write any name they like into a certificate. A diploma from a fraudster's laptop has a signature that checks out just as well as one from the real university.

[![Two diplomas, one from the real university and one from a laptop pretending to be it. Both signatures are valid; the verifier can't tell which is real](/blog/trust-lists/01-who-to-believe.svg)](/blog/trust-lists/01-who-to-believe.svg)

So the verifier needs an answer to a different question: **is this key really the university's, and is the university allowed to issue diplomas?**

## Certificate chains move the question, they don't answer it

The usual tool here is a chain of certificates (X.509). The university keeps a **root certificate** somewhere safe. With it, it signs the certificate of the system that actually issues diplomas. That system signs the credential, and the credential carries the chain along.

[![A root certificate signs a signing certificate, which signs the credential. The verifier checks each link, but still has to decide whether to trust the root](/blog/trust-lists/02-chain-of-trust.svg)](/blog/trust-lists/02-chain-of-trust.svg)

The verifier checks each link: is each signature correct, is each certificate still valid, and is each certificate allowed to sign the one below it? That is useful. The university can replace its signing keys without anyone noticing, and the verifier only needs to know one root per issuer.

But the chain only moves the question up. A fraudster can build a chain too, with a root of their own that looks just like the real one. Someone still has to say **which roots count**.

### Why not do what browsers do?

Your browser solves this with a built-in list of about 150 root authorities. If a website's certificate chains up to one of them, the lock icon appears.

That model answers "does this server belong to this domain?". The EUDI Wallet ecosystem needs to answer much more specific questions:

- Is this organisation allowed to issue **national identity data** (PID)?
- Is it allowed to issue **qualified** attestations, which have legal weight?
- Is this **wallet app** certified, so it is safe to give it credentials?
- Is this **verifier** registered, and allowed to ask for this data?

A domain certificate answers none of these. We need lists that say who is trusted **for which role**, kept by someone with the authority to decide.

## The idea: a signed list of who is trusted for what

A **trust list** is a document, published and signed by a **scheme operator**: a body with the authority to decide who belongs, such as a ministry, a national supervisory body or the European Commission. It names the trusted entities, their certificates and the role each certificate has.

[![Anatomy of a trust list: scheme information with operator, sequence number and next update; entities with issuance and revocation certificates; and the operator's signature](/blog/trust-lists/03-trust-list-anatomy.svg)](/blog/trust-lists/03-trust-list-anatomy.svg)

- **Scheme information:** who operates the list, a **sequence number** that goes up with every new version, and a **next update** date after which the list counts as outdated.
- **Entities:** every trusted organisation, with one or more **services**. Each service has a type, such as "issues PIDs", "issues attestations" or "provides a wallet", and the certificate that service uses.
- **Revocation services:** the certificate an entity uses to sign its status lists. This is how a verifier knows that a "still valid" answer really came from the issuer and not from someone else.
- **Signature:** the operator signs the whole list, so nobody can add themselves to it.

The format is standardised by ETSI: **ETSI TS 119 602** "Lists of Trusted Entities" (LoTE) for the EUDI Wallet ecosystem, and the older **ETSI TS 119 612** "Trusted Lists" that EU Member States have published for years for qualified trust services (qualified e-signatures, and now qualified attestations).

Trust then works like this: you trust the operator, because you configured its signing certificate yourself. The operator vouches for the entities. The entities' certificates vouch for their credentials.

## How a verifier uses a trust list

[![Four steps: load the list, follow the credential's chain to a listed certificate, check the role, check who signed the status list. Next to each step, an example of what gets rejected](/blog/trust-lists/04-verification-steps.svg)](/blog/trust-lists/04-verification-steps.svg)

1. **Load the trust list.** Check the operator's signature, that the list has not passed its next update date, and that it is not older than a version seen before (more on that below).
2. **Follow the credential's certificate chain** up to a certificate on the list. If the chain never reaches a certificate on the list, the issuer is unknown.
3. **Check the role.** The certificate must be listed for *issuing this kind of credential*. A wallet provider's certificate is on a trust list too, but it may not sign diplomas or identity data.
4. **Check the status list's signer.** The status list the credential points to must be signed under the *same entity's* revocation certificate. Otherwise anyone could publish a list that says "still valid".

Only when all four pass is the issuer trusted. Then come the usual checks: is the credential revoked, has it expired, and does it belong to the person presenting it.

## One list per role

Trust in the EUDI Wallet ecosystem runs in every direction. Each party checks the others, and each check uses its own kind of list.

[![List operators publish lists of wallet providers, relying parties, PID providers and attestation issuers. The issuer checks wallets, the wallet checks verifiers, the verifier checks issuers](/blog/trust-lists/05-ecosystem.svg)](/blog/trust-lists/05-ecosystem.svg)

- A **verifier** checks a credential's issuer against lists of PID providers and attestation issuers.
- An **issuer** checks the wallet app against a list of wallet providers before it hands out credentials. A credential bound to an insecure or fake wallet is worthless.
- A **wallet** checks the verifier's access certificate against a list of relying-party certificate providers before it shows the user a request.

Keeping these lists apart matters. Being trusted for one role never makes you trusted for another.

## Keeping lists honest over time

A trust list changes: new issuers join, and an issuer caught issuing fake diplomas is removed. Removing an issuer only helps if verifiers can't be fooled into using the old version.

[![List no. 5 still lists Diploma Mill Ltd.; list no. 6 removes it. An attacker serves the old list no. 5, which is still within its validity. The verifier rejects it because it has already seen no. 6](/blog/trust-lists/06-old-list-replay.svg)](/blog/trust-lists/06-old-list-replay.svg)

Two mechanisms protect against that:

- **Next update:** every list says when the next version will be published at the latest. After that date the list is treated as outdated and not used.
- **Sequence number:** every new version gets a higher number. A verifier remembers the highest number it has accepted and discards any list with a lower one, even when that list is correctly signed and not yet expired.

## Trust lists in EUDIPLO

EUDIPLO works with trust lists in both directions: it **reads** them when it verifies credentials and wallets, and it **publishes** lists that you manage.

### Verifying credentials

Every presentation configuration names the trust lists its credentials are checked against (or, for the other trust model below, a federation trust anchor). EUDIPLO refuses a configuration that doesn't, so a verifier can't forget to check the issuer by accident.

```json
"trusted_authorities": [
  {
    "type": "etsi_tl",
    "values": [
      { "trustListId": "membership-issuers" },
      { "url": "https://trust.example.org/lists/pid.jwt", "verifierX509Der": "MIIB..." }
    ]
  }
]
```

- A list is either one of your own (`trustListId`) or an external one by URL, together with the certificate its operator signs it with, or that certificate's public key. Without either, EUDIPLO doesn't use the list at all.
- **Qualified attestations (QEAA)** are checked against the official ETSI TS 119 612 Trusted Lists. EUDIPLO can start from the EU's "list of trusted lists" and follow it to the Member States you choose. It trusts only services that are currently *granted* qualified status, so once a Member State withdraws a provider in its list, that provider's attestations are rejected too, including ones issued before.
- EUDIPLO runs all four checks above for SD-JWT VC and mdoc credentials, remembers sequence numbers per list in the database, and discards outdated or replayed lists.
- The certificate on the list can be a root, an intermediate CA or the signing certificate itself; EUDIPLO follows the chain up to it and ignores what comes above. By default, it also checks the certificates below it against their CA's revocation list (CRL), if they name one.
- The wallet doesn't need to download the list. EUDIPLO sends it the key identifiers of the trusted issuers, so the wallet can pick a matching credential and the user isn't asked for one the verifier would reject anyway.
- It protects itself from oversized lists: at most 1,000 certificates per check and limits on chain length. This matters on a shared instance, where one tenant's list should not slow down everyone else.
- For development there is `allowUntrustedIssuers`, which skips the issuer check. It is meant for testing interoperability, never for production.

### Checking wallets before issuing

As an issuer, EUDIPLO can require a **wallet attestation**: a statement from the wallet provider that the app is genuine. With `walletProviderTrustLists` you choose which wallet providers you accept, and EUDIPLO checks the attestation against those lists before it issues a credential.

### Publishing your own trust lists

Not every scheme has an official list yet. A sector association, a group of universities or a company with several subsidiaries can run its own. EUDIPLO publishes managed trust lists in the ETSI TS 119 602 format:

- **Internal entities** point to key chains in EUDIPLO, so your own issuer is listed. If the key chain has its own CA, it stays listed when keys are rotated, because the list names the CA. After rotating a standalone key, update the list.
- **External entities** are other organisations, added with their certificates.
- **Profiles** decide what kind of list it is: attestation issuers (`eaa-providers`), PID providers (`pid-providers`) or wallet providers (`wallet-providers`). The last two follow an ETSI annex and ask for the fields it requires. One list never mixes roles.
- **Automatic renewal:** a list is valid for 30 days. EUDIPLO re-signs it in the last 10 days with a new sequence number, so it never expires because someone forgot it.
- **History:** older versions stay available, as the ETSI profiles require, so anyone can follow how the list changed.

You can create lists in the Web Client under **Cryptographic Assets → Trust Lists**, through the API, or as files in your configuration folder.

### Trust lists aren't the only model

Some ecosystems decide trust through **OpenID Federation** instead, a chain of signed statements from the issuer up to a trust anchor. EUDIPLO supports that as well; it gets a post of its own.

## Takeaways

- A valid signature proves who signed, not that the signer is legitimate.
- Certificate chains reduce the question to "which roots count?", but someone has to answer it.
- A trust list is a signed list, kept by an authority, that says which certificates are trusted **for which role**.
- Verifiers check the chain, the role and the status list signer, and only accept current lists: not expired and not older than one already seen.
- In EUDIPLO every presentation names its trust lists. You can read official lists, including the EU's Trusted Lists for qualified attestations, and publish your own lists that renew themselves.

## Try it yourself

- Cookbook: [Accept only trusted issuers](https://docs.eudiplo.dev/cookbooks/trusted-issuers)
- Cookbook: [Your first presentation](https://docs.eudiplo.dev/cookbooks/first-presentation), chapter 3 publishes a trust list and verifies against it
- Reference: [Trust Lists](https://docs.eudiplo.dev/trust/trust-lists) and [Trust List Profiles](https://docs.eudiplo.dev/trust/trust-list-profiles)
- Specifications: [ETSI TS 119 602](https://www.etsi.org/deliver/etsi_ts/119600_119699/119602/) (Lists of Trusted Entities) and [ETSI TS 119 612](https://www.etsi.org/deliver/etsi_ts/119600_119699/119612/) (Trusted Lists)
