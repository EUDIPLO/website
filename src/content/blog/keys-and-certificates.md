---
title: Keys and certificates for people who never touched PKI
description: Private and public keys, what a certificate adds, CAs, chains, and the mDOC pair of IACA and document signer, and how EUDIPLO organises all of it as key chains.
date: 2026-12-10
tags: [deep-dive, trust, x509, eudi-wallet]
image:
  src: keys-and-certificates.webp
  alt: "Illustration: Three certificates, each holding a key and a seal, step down from top to bottom and are linked by dashed arrows. A large golden key lies beside them, and Diplo watches from the right."
draft: true
---

Riverside Rowing Club wants to put its membership cards into the EUDI Wallet. Its developer installs EUDIPLO, opens the Web Client and is asked for an "attestation key chain". A partner gym that will check the cards asks which "IACA" it should trust. The national wallet's test team wants an "access certificate signed by the registrar", and someone mentions sending them a "CSR".

None of that is hard. It's just a vocabulary nobody explained. This post explains it from the start: keys, certificates, certificate authorities and chains, then the special pair that mDOC credentials use. At the end we show how EUDIPLO organises all of it, so you know which buttons to press and why.

## The problem: proving a message came from you

A credential is a message: "this person is a member of Riverside Rowing Club until June 2027". The wallet stores it, and later a gym reads it. The gym has never talked to the club. How does it know the club wrote this message, and that nobody changed "2027" to "2028" on the way?

Two obvious ideas don't work:

- **A shared password.** The club and the gym could agree on a secret and mix it into every card. But then the gym knows the secret too, and could make its own cards. And the club would need a different secret for every gym in the country.
- **Asking the club every time.** The gym could call the club's server for each card it sees. That works until the server is down, and it tells the club where every member trains. Wallets are designed so that the issuer does *not* learn where a credential is used.

What we want is a way to seal a message that anyone can check, but only the club can make.

## Keys: a seal only you can make, and anyone can check

That is what a **key pair** does. A computer creates two numbers that belong together:

- The **private key** stays with the club, and only the club. It makes signatures.
- The **public key** can be given to the whole world. It checks signatures.

A signature is a short value computed from the message and the private key. Change one letter of the message and the signature no longer fits. Without the private key, nobody can compute a signature that fits.

[![The club signs a membership card with its private key, which never leaves the club. The gym checks the signature with the public key. A forged card from someone else fails the check, and so does a card whose date was changed.](/blog/keys-and-certificates/1-sign-and-verify.svg)](/blog/keys-and-certificates/1-sign-and-verify.svg)

So the gym needs only the club's public key, and no secret. Good. But that moves the problem: **how does the gym know that this public key belongs to the club?** A fraudster can create a key pair in a second and say "this is Riverside Rowing Club's public key". A public key is just a number. It has no name on it.

## Certificates: a name bound to a key, signed by someone

A **certificate** solves that. It is a small document with a few fields:

- the **subject**: whose key this is, for example "Riverside Rowing Club, DE",
- the **public key** itself,
- a **validity period**: not before, not after,
- what the key may be used for,
- the **issuer**: who vouches for all of this,
- and the issuer's **signature** over everything above.

[![A certificate opened up: the subject Riverside Rowing Club, the club's public key, valid from 1 January 2027 to 1 April 2028, the allowed use, the issuer Example Registrar CA, and the issuer's signature across all fields.](/blog/keys-and-certificates/2-certificate.svg)](/blog/keys-and-certificates/2-certificate.svg)

The format everyone uses is called **X.509**. That's the same kind of certificate your browser checks for every `https` site. The certificate itself is public. It's not a secret, and it's useless without the private key that belongs to it.

The important part is the last line: **someone signs it**. A certificate is only as believable as whoever signed it.

### Self-signed: "I vouch for myself"

The simplest certificate is signed with its own private key. The subject and the issuer are the same. That's a **self-signed** certificate. It proves that whoever made it owns the private key, and nothing else. Anyone can write "Riverside Rowing Club" into a self-signed certificate.

Self-signed certificates are perfect for development and for keys where you tell the other side about them directly. For anything a stranger has to trust, someone else has to sign.

### CA-signed: "someone I trust vouches for you"

A **certificate authority (CA)** is an organisation whose job is to check who someone is and then sign their certificate. If the gym trusts the CA, it can trust every certificate the CA has signed, without knowing each club in advance.

A CA has a certificate too, usually self-signed. That **root certificate** is the one the gym installs or finds on a trust list. Everything else is checked against it.

## Chains: from the root down to the signature

In practice a CA rarely signs credentials itself. It signs the certificate of another key, and that key signs the credentials. That gives a **chain**:

1. The **root CA certificate**, the anchor of trust. Its key is used rarely and kept very safe.
2. The **leaf certificate** (also called end-entity or signing certificate), signed by the root. Its key does the daily work: it signs the credentials.
3. The **credential**, signed by the leaf key. It carries the leaf certificate with it, so a verifier can follow the chain upwards.

[![Left: a self-signed certificate, where the subject and the issuer are both the club, so anyone could make one. Right: a chain where the Rowing Club Root CA signs the leaf certificate, which signs the membership card. The verifier checks each signature up to the root it trusts. When the leaf key is rotated, the new leaf is signed by the same root and the verifier needs no change.](/blog/keys-and-certificates/3-chain.svg)](/blog/keys-and-certificates/3-chain.svg)

The verifier checks each link: does each signature fit, is each certificate within its validity, and is each certificate allowed to sign the next one? A certificate marked **CA** may sign other certificates. A leaf may not.

Why not let the root sign the credentials directly? Because the leaf key is used every day, on an online server, and so it is the one most at risk. With a chain you can **rotate** it, replace it with a new key, as often as you like. The new leaf is signed by the same root, and every verifier that trusts the root keeps working. The root's key can stay offline for years.

Which roots a verifier trusts is a separate question, answered by trust lists or OpenID Federation. Our post [Trust, explained](/blog/trust-explained/) covers who trusts whom. Here we stay with the keys and certificates themselves.

## The mDOC pair: IACA and document signer

mDOC credentials, the format of ISO/IEC 18013-5 that started with the mobile driving licence, give the two levels of the chain their own names and rules:

- The **IACA** (Issuing Authority Certificate Authority) is the root. It signs certificates (and lists of revoked certificates), never credentials.
- The **document signer** is the leaf. Its certificate carries a special marker, the *extended key usage* for "mDL document signer", that says this key signs mDOCs. The standard allows a document signer certificate at most 457 days of validity.

The mDOC carries the document signer certificate in a header called `x5chain`. The verifier reads it, checks that an IACA it trusts signed it, and then checks the credential's signature with the document signer's key.

[![The IACA, a CA certificate allowed only to sign certificates and CRLs, signs the document signer certificate, which carries the extended key usage for mDL document signer and is valid at most 457 days. The document signer key signs the mDOC, which carries the document signer certificate in x5chain. The verifier trusts the IACA, follows x5chain, and checks the mDOC.](/blog/keys-and-certificates/4-iaca-document-signer.svg)](/blog/keys-and-certificates/4-iaca-document-signer.svg)

SD-JWT VC credentials use the same idea with a different header: the chain travels in `x5c`. So when the partner gym asks "which IACA should we trust?", the answer is: the root certificate of the club's attestation key chain.

## Keys and certificates in EUDIPLO

EUDIPLO puts a key and its certificates together into one object: a **key chain**. Each tenant has one per purpose, and the purpose is its `usageType`.

### One key chain per job

[![A tenant with six key chains. access signs presentation requests and signed issuer metadata, checked by wallets. attestation signs SD-JWT VC and mDOC credentials, checked by wallets and verifiers. statusList signs status lists, checked by verifiers. trustList signs the trust lists you publish. federation signs the OpenID Federation entity configuration. authorizationServer signs access tokens and ID tokens, created by EUDIPLO itself.](/blog/keys-and-certificates/5-usage-types.svg)](/blog/keys-and-certificates/5-usage-types.svg)

| `usageType` | Signs |
| --- | --- |
| `access` | Presentation requests (it determines the `client_id`), signed issuer metadata, ISO 18013-7 `readerAuth` |
| `attestation` | Issued credentials, SD-JWT VC and mDOC |
| `statusList` | Status lists for revocation |
| `trustList` | Trust lists you publish |
| `federation` | The tenant's OpenID Federation entity configuration |
| `authorizationServer` | Access tokens of EUDIPLO's authorization servers and ID tokens of its OpenID Provider |

Keeping them apart limits the damage of a mistake: the key that signs your presentation requests can't sign a credential. You need at least an `access` key chain to verify and an `attestation` key chain to issue. EUDIPLO creates the `authorizationServer` key chain itself when it first needs one.

### Four ways to get a key chain

Everything in the first half of this post shows up as a choice of key chain type:

| Type | What you get | When it rotates |
| --- | --- | --- |
| **Standalone** | One key with a self-signed certificate | New key, new self-signed certificate |
| **Internal chain** | EUDIPLO creates a root CA (valid 10 years) and a leaf signed by it | New leaf, same root |
| **Imported key** | Your key and the certificate chain your CA issued for it | New key with a self-signed certificate, so don't rotate it |
| **External CA chain** | You import your CA's key; EUDIPLO creates leaf keys signed by it | New leaf, signed by your CA |

In the Web Client they appear under **Cryptographic Assets → Keys → Create Key** as **Key Chain with Root CA**, **Standalone Key** and **External CA Chain**, and for access keys as **Self-Signed Certificate** and **External Certificate**.

For attestation and status list keys, use one of the two **CA chains**. Trust lists publish the CA certificate, so your entry stays valid while the leaf rotates underneath it. That is exactly the reason chains exist.

Creating an internal chain for the club's membership cards is one call:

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

- `alg` picks the algorithm: `ES256` (the default, and the one every wallet supports), `ES384` or `ES512`.
- With rotation on, EUDIPLO replaces the leaf every `intervalDays`. Old credentials keep their old leaf in `x5c` and still chain to the same root.
- A signing certificate has to outlive every credential it signs, because verifiers check the chain as it is *today*. EUDIPLO refuses to issue a credential that would outlive its certificate, and rotates early when the certificate has too little time left. As a rule of thumb, set `certValidityDays` to at least `intervalDays` plus the longest credential lifetime plus two days: 457 for credentials valid a year, which is also the mDOC limit for document signers.

### The IACA and document signer, built in

The certificates EUDIPLO creates follow the mDOC profiles of ISO/IEC 18013-5:

- Every root CA it creates follows the **IACA** profile: `CA=true`, allowed only to sign certificates and CRLs, and with no CA below it (path length 0).
- The leaf certificates of `attestation` key chains follow the **document signer** profile, with the mDL document signer extended key usage. Under a CA that EUDIPLO created, they also name that CA's list of revoked certificates (CRL), which EUDIPLO serves under your `PUBLIC_URL`. The list is empty, but strict verifiers fetch it, so they must be able to reach that address.

So an internal chain for `attestation` *is* an IACA with a document signer. The same certificate also signs your SD-JWT VCs. SD-JWT VC defines no extended key usage, and a verifier that reads the rules strictly may reject the marker there; the docs say what to do in that case. A self-signed attestation certificate gets the same marker, but verifiers expect a document signer issued by an IACA, so use a chain.

If your trust framework asks for more certificate information in the credential, such as `x5u` and a certificate thumbprint for qualified attestations, an attestation key chain can add them with `credentialHeaders`.

### Getting a certificate from someone else: the CSR

In production, a registrar or your organisation's own CA often has to sign your certificate. You don't send them your private key for that. You send a **certificate signing request (CSR)**: your public key and the name you want in the certificate, signed with your private key to prove you hold it. The CA checks who you are and sends back a certificate.

[![Four steps. One: create a standalone key chain in EUDIPLO; the private key stays in its KMS. Two: ask EUDIPLO for a CSR with the subject C=DE, O=Riverside Rowing Club, CN=Riverside Verifier and send it to the registrar or your CA. Three: the CA checks who you are and signs a certificate. Four: store the returned certificate chain, leaf first, on the key chain. EUDIPLO checks that the first certificate holds the key chain's public key and that each certificate issued the one before it.](/blog/keys-and-certificates/6-csr.svg)](/blog/keys-and-certificates/6-csr.svg)

1. Create a standalone key chain without rotation. Until step 3 it has a self-signed certificate.
2. Ask for the CSR. Write the subject in certificate order, country first:

   ```bash
   curl -G "$EUDIPLO_URL/api/key-chain/$KEY_ID/csr" \
     -H "Authorization: Bearer $TOKEN" \
     --data-urlencode "subject=C=DE, O=Riverside Rowing Club, CN=Riverside Verifier"
   ```

   The answer is `{ "csr": "-----BEGIN CERTIFICATE REQUEST-----\n..." }`.

3. Store the chain the CA sends back, leaf first:

   ```bash
   curl -X PUT "$EUDIPLO_URL/api/key-chain/$KEY_ID" \
     -H "Authorization: Bearer $TOKEN" \
     -H "Content-Type: application/json" \
     --data '{ "activeCertificate": "-----BEGIN CERTIFICATE-----\n<leaf>\n-----END CERTIFICATE-----\n-----BEGIN CERTIFICATE-----\n<intermediate>\n-----END CERTIFICATE-----" }'
   ```

EUDIPLO refuses a chain whose first certificate doesn't hold the key chain's public key, or in which a certificate didn't issue the one before it. In the Web Client the same steps are on the key's page, in the card **Certificate from an External CA**. To renew the certificate later, create a new CSR for the same key and store the new certificate. Don't rotate the key chain: rotation would replace the CA's certificate with a self-signed one.

If the CA gives you the key as well as the certificate, import both with `POST /api/key-chain/import` instead. EUDIPLO checks that key and certificate match.

### Where the private keys live

By default, EUDIPLO stores private keys encrypted in its database. For production you can keep them in HashiCorp Vault, AWS KMS, a hardware security module over PKCS#11, a remote signing service of your own, or a Cloud Signature Consortium service. Choose the provider before you create key chains: some providers can't import keys, so keys there have to be created in place. With an external provider the private key never leaves it, and even an export only contains the public key.

## Takeaways

- A **private key** signs; the matching **public key** checks. Only the first is secret.
- A **certificate** binds a name to a public key, and is only as believable as whoever signed it.
- **Self-signed** means "I vouch for myself": fine for development, not for strangers.
- A **chain** separates a long-lived root from a leaf that does the daily signing, so the leaf can rotate without anyone updating their trust.
- For mDOC, the root is the **IACA** and the leaf is the **document signer**.
- In EUDIPLO, a **key chain** is a key with its certificates, one per `usageType`. Use a CA chain for credentials and status lists, and a **CSR** when a registrar or your own CA has to sign.

## Try it yourself

- Reference: [Keys and Certificates](https://docs.eudiplo.dev/trust/keys-and-certificates), with every key chain type, rotation and the certificate profile
- Reference: [Certificate Headers in Credentials](https://docs.eudiplo.dev/trust/credential-certificate-headers)
- Operations: [Key Management (KMS)](https://docs.eudiplo.dev/operate/kms), to choose where private keys live
- Cookbook: [Issue a membership credential](https://docs.eudiplo.dev/cookbooks/first-credential), step 2 creates a key chain with a root CA and an access key chain
- Cookbook: [Certificates from the EUDI Hub](https://docs.eudiplo.dev/cookbooks/eudi-hub-certificates)
