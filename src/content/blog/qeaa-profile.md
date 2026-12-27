---
title: "What makes an attestation qualified? QEAA, Pub-EAA and EAA"
description: Not every credential in a wallet carries the same legal weight. What "qualified" adds, how a verifier recognises it, and what EUDIPLO does and doesn't do for you.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, trust, qeaa]
image:
  src: qeaa-profile.webp
  alt: "Illustration: A balance scale. The lower pan holds a card with a gold seal and a card marked with a public building; the higher pan holds a plain card. Diplo watches from the right."
draft: true
---

Mara is an architect. She applies online for a building permit with the town of Riverton, and the town's form asks her wallet for three things:

- her **registration** with the Chamber of Architects,
- proof of **professional liability insurance**,
- a **reference** from a past client, saying she finished a similar project.

All three arrive as signed credentials. All three signatures check out. But if the permit is ever challenged in court, the town's lawyer will ask a different question: which of these can we rely on as if they were paper documents with a stamp?

The answer is not the same for all three. The EU's eIDAS regulation knows three kinds of electronic attestation, and they carry different legal weight. This post explains the difference, how a verifier tells them apart, and what EUDIPLO does when it issues or verifies a **qualified** attestation. It also explains what EUDIPLO cannot do for you.

## Three attestations, three kinds of weight

The revised eIDAS regulation, [Regulation (EU) No 910/2014 as amended by Regulation (EU) 2024/1183](http://data.europa.eu/eli/reg/2014/910/oj), calls a credential with facts about a person an **electronic attestation of attributes**. It then splits them into three kinds:

- **EAA**, an electronic attestation of attributes. Anyone can issue one: a club, an employer, a past client using some app. It may not be refused in court *only* because it is electronic, but nobody promises it is as good as paper.
- **QEAA**, a *qualified* electronic attestation of attributes. It is issued by a **qualified trust service provider** (QTSP), a company that has passed an independent audit and that a national supervisory body has approved for exactly this service.
- **Pub-EAA**, an electronic attestation of attributes issued by or on behalf of a **public sector body** that is responsible for an authentic source, such as the register of a professional chamber.

Article 45b of the regulation gives QEAAs and Pub-EAAs the same legal effect as lawfully issued paper attestations. A plain EAA doesn't get that promise.

[![Mara's wallet holds three credentials for the town of Riverton. The client reference is an EAA, issued by anyone, with a valid signature but no promise beyond "not refused for being electronic". The insurance proof is a QEAA, issued by a qualified trust service provider that is audited and supervised, with the same legal effect as paper. The chamber registration is a Pub-EAA, issued by or for the public body that keeps the register, also with the same legal effect as paper.](/blog/qeaa-profile/1-three-kinds.svg)](/blog/qeaa-profile/1-three-kinds.svg)

In our example, the Chamber of Architects keeps the official register, so it issues Mara's registration as a Pub-EAA. Her insurer, Harbor Mutual, isn't a trust service provider itself, so it has Brightline Trust Services, a QTSP, issue the insurance proof as a QEAA. The client reference comes from a small company with no special status: a plain EAA.

None of this makes the EAA useless. A town can accept it for a reference letter, where nothing legal hangs on it. It just can't treat it like a stamped document.

## Why the obvious checks don't tell them apart

So how does Riverton's system find out which kind it holds? The obvious answers all fall short.

**"Check the signature."** All three are signed, and all three signatures are valid. A signature shows that the data wasn't changed and which key signed it. It says nothing about the legal status of whoever holds that key.

**"Check that the issuer is on a trust list."** That is necessary, and it already rules out strangers. (For the full picture of who checks whom, see [Trust, explained](/blog/trust-explained/).) But a list of attestation issuers only says that an organisation may issue attestations at all. Being on such a list is not the same as being qualified.

**"Look inside the credential."** A QEAA does carry a marker: a `category` claim with the value `urn:etsi:esi:eaa:eu:qualified`. But that is just text. Anyone who can sign a credential can write the same text into it. A marker the issuer sets about itself proves nothing on its own.

What the verifier needs is a statement from someone *other* than the issuer, with the authority to say: this provider is qualified, for this service, right now.

## What "qualified" really means

"Qualified" is not a feature of a credential. It is a status that a **provider** earns for a **service**, and that someone else can take away again.

[![The path to qualified status. The provider applies and a conformity assessment body audits it. The national supervisory body checks the audit report and grants qualified status. The Member State adds the service to its Trusted List as "granted". The provider is audited again at least every 24 months. If it fails, the supervisory body withdraws the status and the Trusted List shows "withdrawn".](/blog/qeaa-profile/2-becoming-qualified.svg)](/blog/qeaa-profile/2-becoming-qualified.svg)

Here is the path, as eIDAS sets it out:

1. **Audit.** The provider has an independent conformity assessment body audit it against the requirements for qualified trust services (Articles 20 and 24). These cover security, staff, liability, record keeping and how keys are kept.
2. **Grant.** The national supervisory body reviews the audit and grants qualified status for the service (Article 21).
3. **Publish.** The Member State lists the service in its **Trusted List** with the status *granted* (Article 22).
4. **Supervise.** The provider is audited again at least every 24 months, and the supervisory body can step in at any time.
5. **Withdraw.** If the provider stops meeting the requirements, the status is withdrawn, and the Trusted List says so.

Being qualified also comes with rules for the attestation itself. Annex V of the regulation lists what a QEAA must contain, such as who issued it, who it is about, how long it is valid, and where to check whether it was revoked. A later implementing act, [Commission Implementing Regulation (EU) 2025/1569](http://data.europa.eu/eli/reg_impl/2025/1569/oj), sets the rules for issuing and revoking. The technical format comes from [ETSI TS 119 472-1](https://www.etsi.org/deliver/etsi_ts/119400_119499/11947201/01.02.01_60/ts_11947201v010201p.pdf), with profiles for SD-JWT VC and mdoc.

Pub-EAAs follow a similar idea through a different door. The public body, or the body acting for it, is **notified** to the European Commission, and the notified providers are published in their own list. In ETSI TS 119 602 that is the Pub-EAA providers list (Annex H), where a provider's service carries the status *notified*.

## How a verifier recognises a QEAA

The Trusted Lists are not new. EU Member States have published them in the [ETSI TS 119 612](https://www.etsi.org/deliver/etsi_ts/119600_119699/119612/) format for years, for qualified signatures and seals. With eIDAS 2, the same lists also carry qualified attestation services. The European Commission publishes a **list of trusted lists** (the LOTL) that points to every Member State's list.

[![A verifier checks a QEAA in four steps. It loads the EU list of trusted lists, signed by the European Commission, and follows it to the Member State's Trusted List. In that list it looks for a service of type EAA/Q with status granted. It follows the credential's certificate chain up to that service's certificate. Rejected along the way: a service whose status is withdrawn, a service that is not of the qualified type, and a credential whose only proof is its own category claim.](/blog/qeaa-profile/3-recognise.svg)](/blog/qeaa-profile/3-recognise.svg)

To accept a credential as a QEAA, the verifier:

1. **Loads the list of trusted lists**, checks the Commission's signature, and follows the pointers to the Member States it cares about. Each Member State list is signed by its own scheme operator.
2. **Finds the qualified services.** Only services of the type `http://uri.etsi.org/TrstSvc/Svctype/EAA/Q` count, and only while their current status is *granted*.
3. **Follows the credential's certificate chain** up to the certificate of such a service. The credential carries that chain in its header.
4. **Checks the revocation status** the credential points to, and that the status list was signed under the same provider's certificate.

The current status decides. When a supervisory body withdraws a provider, a verifier that reads the current status rejects that provider's QEAAs, also the ones issued before the withdrawal. That is the point of supervision: trust can be taken back.

And the categories stay apart. A Trusted List adds only QEAA issuers. A list of attestation issuers in the newer ETSI TS 119 602 format never makes anyone qualified, even if an entry claims the qualified service type.

## What a QEAA carries

Annex V and ETSI TS 119 472-1 tell the provider exactly what to put into the credential. Most of it is familiar from any SD-JWT VC. A few parts are specific to qualified attestations.

[![An SD-JWT VC that is a QEAA, opened up. The protected header holds x5c, the qualified certificate chain; x5u, a URL where the chain can be fetched; and x5t#S256, the SHA-256 thumbprint of the signing certificate. The payload holds category with the qualified URN, vct for the scheme, cnf with the holder's key, nbf and exp for the validity period, status pointing to a status list, and the attested attributes. Each part is marked with the point of Annex V it fulfils.](/blog/qeaa-profile/4-anatomy.svg)](/blog/qeaa-profile/4-anatomy.svg)

The **certificate headers** matter most for recognition. The credential always carries its certificate chain in `x5c`, so a verifier can follow it to the Trusted List. For QEAAs and Pub-EAAs, ETSI TS 119 472-1 also requires two headers in the signed (protected) part of the credential: `x5u`, a URL where the certificate chain can be downloaded, and a thumbprint of the signing certificate (`x5t#S256` in an SD-JWT VC). The thumbprint ties the certificate behind the URL to the signature, so nobody can swap the certificate the URL points to.

## QEAAs in EUDIPLO

EUDIPLO handles both sides. As an **issuer**, it produces the elements a QEAA must carry, for SD-JWT VC and mdoc. As a **verifier**, it reads the official Trusted Lists and accepts only granted qualified services.

### Issuing: the certificate headers

You sign QEAAs with an attestation key chain that holds your qualified certificate. Turn on the certificate headers for that key chain:

```bash
curl -X PUT "$EUDIPLO_URL/api/key-chain/$KEY_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  --data '{ "credentialHeaders": { "x5u": true, "thumbprint": true } }'
```

- `x5u` needs `thumbprint`. A key chain with `x5u` but no thumbprint is refused with `400`.
- EUDIPLO serves the chain at the `x5u` URL itself, without authentication. RFC 7515 requires TLS for `x5u`, so run EUDIPLO with an `https` `PUBLIC_URL`.
- The URL names the certificate by its thumbprint, so it keeps working after you replace the key, as long as the old key stays published. Don't use EUDIPLO's key rotation for an imported qualified certificate, though: the new key would get a self-signed one. [Import the renewed key and certificate](https://docs.eudiplo.dev/trust/keys-and-certificates#rotate-keys) instead.
- For mdoc, the headers go into the protected header of the `IssuerAuth`. `"protectedX5chain": true` also moves the certificate chain there, as ETSI recommends for QEAAs. Verifiers that follow only ISO/IEC 18013-5 then can't find the chain, so turn it on only where your relying parties read both places.

### Issuing: the credential configuration

The qualified marker is a claim with a fixed value that the holder can't hide. A policy makes sure no QEAA configuration drifts away from the rules. Here is a shortened version of the example in the [QEAA profile reference](https://docs.eudiplo.dev/reference/qeaa-profile#example-configuration), in the configuration folder format:

`issuance/policies/qeaa.json`:

```json
{
  "$schema": "https://eudiplo.dev/schemas/v2/IssuancePolicyConfigFile.schema.json",
  "spec": {
    "id": "qeaa",
    "oid": "1.3.6.1.4.1.99999.1.1",
    "description": "Qualified attestations of membership",
    "rules": {
      "statusManagementRequired": true,
      "keyAttestationRequired": true,
      "maxCredentialLifetimeSeconds": 31536000
    }
  }
}
```

`issuance/credentials/membership-qeaa.json` (SD-JWT VC; `$schema`, `config`, `display` and `schemaMeta` left out):

```json
{
  "spec": {
    "id": "membership-qeaa",
    "vct": { "name": "Membership", "description": "Qualified attestation of membership" },
    "keyChainId": "qeaa-seal",
    "policyId": "qeaa",
    "keyBinding": true,
    "statusManagement": true,
    "lifeTime": 31536000,
    "fields": [
      {
        "path": ["category"],
        "type": "string",
        "mandatory": true,
        "disclosable": false,
        "defaultValue": "urn:etsi:esi:eaa:eu:qualified"
      },
      { "path": ["member_id"], "type": "string", "mandatory": true, "disclosable": true }
    ]
  }
}
```

What each part does:

- `category` with `defaultValue` puts the qualified marker into every credential, and `disclosable: false` keeps it visible to every verifier.
- `keyChainId` selects the key chain with your qualified certificate. Because that certificate names the issuer and its country, the SD-JWT VC leaves out issuer claims; the profile says to.
- `keyBinding: true` binds the credential to the holder's key (`cnf`), so it refers to one subject.
- `statusManagement: true` gives every credential a status list entry, so you can revoke it. The policy makes this mandatory.
- `lifeTime` sets `exp`. An offer can shorten it per credential, never extend it.
- `policyId` adds the policy OID to every credential and records the policy version on every session. Because this policy sets `keyAttestationRequired`, the `config` left out here also has to set `keyAttestationsRequired`, as the full example does.

The mdoc version looks similar, with `category` in the namespace `org.etsi.01947201.010101` and the issuer's name and country as data elements. The reference has the full file.

For revocation, keep the default of one bit per status list entry and don't suspend QEAAs: the rules for QEAAs only allow "revoked", and permanently. EUDIPLO doesn't enforce this per credential configuration, so it is a setting you keep.

### Verifying: trust the Trusted Lists

To accept QEAAs, reference a Trusted List in the credential query, with `format: "trusted-list"`:

```json
{
  "trusted_authorities": [
    {
      "type": "etsi_tl",
      "values": [
        {
          "format": "trusted-list",
          "url": "https://ec.europa.eu/tools/lotl/eu-lotl.xml",
          "signingCertificates": ["MIIH...", "MIIH..."],
          "schemeTerritories": ["DE", "FR"]
        }
      ]
    }
  ]
}
```

- `signingCertificates` is required. For the EU LOTL, these are the certificates the European Commission publishes in the Official Journal. A list signed with another key is not used.
- `schemeTerritories` picks the Member State lists to follow. Name only the ones you need: each list is fetched and checked one after another.
- EUDIPLO trusts only services of type `.../Svctype/EAA/Q` whose current status is `.../Svcstatus/granted`. A withdrawn service is rejected, also for QEAAs issued before the withdrawal.
- A Trusted List adds only QEAA issuers. To also accept Pub-EAAs or plain EAAs in the same query, add their lists in the ETSI TS 119 602 format to the same `etsi_tl` entry. The lists you name decide which kinds a query accepts.
- Every list is checked on its own. An unreachable or outdated Member State list is skipped, and the QEAAs of the other Member States still work.

### What stays your job

[![Two columns. EUDIPLO does: produces the elements of a QEAA (qualified marker, certificate headers, holder binding, validity period, status list), enforces rules with an issuance policy, keeps an event register as evidence, and verifies QEAAs against granted services in Trusted Lists. The operator does: becomes a qualified trust service provider through audit and supervision, gets a qualified certificate, keeps the signing key as its QTSP rules require (for example in an HSM or a CSC service), meets the organisational requirements of ETSI EN 319 401, and decides on the configuration choices EUDIPLO doesn't enforce.](/blog/qeaa-profile/5-who-does-what.svg)](/blog/qeaa-profile/5-who-does-what.svg)

Installing EUDIPLO doesn't make anyone a qualified trust service provider. EUDIPLO can put every required element into the credential, but "qualified" is a status a supervisory body grants to *you*:

- **The status.** The audit, the grant, the entry in the Trusted List and the audits every 24 months are between you and your supervisory body.
- **The certificate and the key.** A signature is a qualified seal only when the certificate is a qualified certificate following ETSI TS 119 412-6, and the key is kept as your QTSP rules require, for example in an HSM or a remote signing service (CSC). EUDIPLO signs through the [key management provider](https://docs.eudiplo.dev/operate/kms) you configure.
- **The organisation.** Issuing under ETSI EN 319 401 covers staff, processes and risk management. That is not software.
- **The settings EUDIPLO doesn't enforce,** such as never suspending a QEAA.

EUDIPLO helps with the evidence. Its event register records the policy, configuration version and lifetime each credential was signed under, and every published status list. A tenant export gives you one archive of it all, with digests.

A few elements aren't covered yet, and the [QEAA profile reference](https://docs.eudiplo.dev/reference/qeaa-profile) says so: SD-JWT VCs carry no `jti` as an attestation identity code, a `vct` given as a URI is issued without `vct#integrity`, and short-lived QEAAs without a status reference aren't produced.

## Takeaways

- eIDAS knows three kinds of attestation. QEAAs and Pub-EAAs have the same legal effect as paper; a plain EAA only may not be refused for being electronic.
- "Qualified" is a status of the provider, granted after an audit and published in a Member State's Trusted List. It can be withdrawn.
- A `category` claim marks a QEAA, but proves nothing alone. A verifier recognises a QEAA by following its certificate chain to a *granted* qualified service in a Trusted List.
- QEAAs and Pub-EAAs must carry `x5u` and a certificate thumbprint in the protected header.
- EUDIPLO produces those elements when it issues, and checks Trusted Lists when it verifies. Becoming a QTSP, getting the qualified certificate and keeping its key stay your job.

## Try it yourself

- Reference: [QEAA profile mapping](https://docs.eudiplo.dev/reference/qeaa-profile), every required element and how EUDIPLO produces it, with a full example for SD-JWT VC and mdoc
- Guide: [Certificate headers in credentials](https://docs.eudiplo.dev/trust/credential-certificate-headers)
- Guide: [Trusted Lists for QEAAs](https://docs.eudiplo.dev/trust/trust-lists#trusted-lists-for-qeaas)
- Guide: [Issuance policies](https://docs.eudiplo.dev/issuance/issuance-policies)
- Law: [Regulation (EU) No 910/2014](http://data.europa.eu/eli/reg/2014/910/oj) as amended by [Regulation (EU) 2024/1183](http://data.europa.eu/eli/reg/2024/1183/oj), and [Commission Implementing Regulation (EU) 2025/1569](http://data.europa.eu/eli/reg_impl/2025/1569/oj)
- Specifications: [ETSI TS 119 472-1](https://www.etsi.org/deliver/etsi_ts/119400_119499/11947201/01.02.01_60/ts_11947201v010201p.pdf) (EAA profiles), [ETSI TS 119 612](https://www.etsi.org/deliver/etsi_ts/119600_119699/119612/) (Trusted Lists) and [ETSI TS 119 602](https://www.etsi.org/deliver/etsi_ts/119600_119699/119602/) (Lists of Trusted Entities)
