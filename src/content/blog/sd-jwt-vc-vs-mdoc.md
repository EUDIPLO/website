---
title: "SD-JWT VC and mdoc: two credential formats, one idea of selective disclosure"
description: Why the EUDI Wallet speaks two credential formats, how both hide claims behind salted hashes until the holder shows them, and what that means for your EUDIPLO configuration.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, selective-disclosure, credential-formats]
image:
  src: sd-jwt-vc-vs-mdoc.webp
  alt: "Illustration: Two credentials of different shapes, each with most rows hidden behind locked bars and a single row revealed with a green check, next to an intact yellow seal. Diplo watches from the left."
draft: true
---

Picture a shop that sells wine online. Before it ships, it has to know that the buyer is at least 18. Today the buyer uploads a photo of their driving licence. The shop now has their name, address, birth date, licence number and photo, and it only wanted one fact: "over 18, yes or no".

A credential in the EU Digital Identity (EUDI) Wallet can do better. The holder shows the one fact and nothing else, and the shop can still check that the issuer signed it. This is called **selective disclosure**.

In this post we look at why that is harder than it sounds, how the trick works, and why the EUDI Wallet has two credential formats that use it: **SD-JWT VC** and **mdoc**. At the end we show what this means when you configure credentials and presentation requests in EUDIPLO.

## The problem: a signature covers everything

A credential is a set of claims that the **issuer** signs. The verifier checks the signature and knows the claims are real and unchanged. (Why the verifier should believe *that* issuer is a separate question; [Trust, explained](/blog/trust-explained/) covers it.)

A signature is all or nothing. Change one character, or remove one claim, and it no longer matches. So if the holder deletes their name and address before showing the licence, the verifier sees a broken signature, not a smaller credential.

[![A driving licence credential with six claims under one signature. The holder removes name, address, licence number and portrait; the signature no longer matches and the verifier rejects it](/blog/sd-jwt-vc-vs-mdoc/1-the-problem.svg)](/blog/sd-jwt-vc-vs-mdoc/1-the-problem.svg)

## Three obvious answers, and why they fall short

**A. One credential per claim.** The issuer signs "name", "birth date" and "address" as separate credentials. The holder shows only the ones needed. But a wallet would hold dozens of small credentials per document, and the verifier can't tell that two of them belong to the same person unless each one carries an ID, which links them all again.

**B. Ask the issuer every time.** The verifier sends the request to the issuer, and the issuer answers with just the fact asked for. That works, but now the issuer learns where and when the holder uses their credential, and nothing works while the issuer is offline.

**C. Sign hashes instead of values.** The issuer signs a list of hashes, one per claim, and the holder reveals the values they want to show. The verifier hashes each value and finds it in the signed list. This is close. But a birth date has only about 36,500 possible values in a century. A verifier can hash every one of them and see which hash is in the list, so the "hidden" birth date is not hidden at all.

[![Three naive approaches: one credential per claim, which is many credentials that can't be tied together; asking the issuer each time, which tells the issuer everything; and plain hashes, which can be guessed](/blog/sd-jwt-vc-vs-mdoc/2-naive-approaches.svg)](/blog/sd-jwt-vc-vs-mdoc/2-naive-approaches.svg)

## The idea: salted hashes

Approach C only needs one fix. Before hashing a claim, the issuer adds a **salt**: a long random value, different for every claim.

1. For every claim, the issuer creates a random salt and computes `hash(salt + name + value)`.
2. It signs the list of these hashes, called **digests**, and gives the wallet the signed list together with every salt, name and value.
3. To show a claim, the holder sends the signed list plus the salt, name and value of that claim only.
4. The verifier hashes what it received and checks that the result is in the signed list.

The verifier can't guess the hidden claims anymore: it would have to guess a random salt of 128 bits or more along with the value. The digests of hidden claims are just random-looking numbers.

[![The issuer hashes each claim with its own salt and signs the list of digests. The holder reveals one claim with its salt. The verifier recomputes its digest, finds it in the signed list, and sees only random digests for the rest](/blog/sd-jwt-vc-vs-mdoc/3-salted-hashes.svg)](/blog/sd-jwt-vc-vs-mdoc/3-salted-hashes.svg)

Both formats in the EUDI Wallet use exactly this idea. They differ in how they write it down.

## Two worlds, two formats

The two formats come from two communities that solved the same problem at about the same time.

**mdoc** comes from the world of the **mobile driving licence**. The standard is [ISO/IEC 18013-5](https://www.iso.org/standard/69084.html), written for a phone that shows a licence to a police officer's reader over NFC or Bluetooth, even without internet. Its data is encoded in CBOR, a compact binary format, and a document has a **document type** (`docType`) and claims, called **data elements**, grouped by **namespace**.

**SD-JWT VC** comes from the web. [SD-JWT](https://www.rfc-editor.org/rfc/rfc9901) (now RFC 9901) adds selective disclosure to the JSON Web Token that every web developer already knows, and [SD-JWT VC](https://datatracker.ietf.org/doc/draft-ietf-oauth-sd-jwt-vc/) defines how to use it for credentials. A credential has a **type** (`vct`) and claims in plain JSON.

[![Two columns. mdoc: ISO/IEC 18013-5, CBOR, docType and namespaces, built for the mobile driving licence and readers at a traffic stop. SD-JWT VC: IETF, JSON, vct and JSON claims, built for web and app developers. Both: salted digests signed by the issuer, a key bound to the wallet, delivered with OpenID4VCI and requested with OpenID4VP](/blog/sd-jwt-vc-vs-mdoc/4-two-worlds.svg)](/blog/sd-jwt-vc-vs-mdoc/4-two-worlds.svg)

The EUDI Wallet uses both. The person identification data (PID) is defined in both formats, the mobile driving licence is an mdoc, and many other attestations are SD-JWT VCs. A wallet holds both kinds side by side, and a verifier may get either one.

### What the salted hashes look like in SD-JWT VC

The issuer turns every disclosable claim into a **disclosure**: a small JSON array of salt, name and value, base64url-encoded.

```text
["Qg_O64zqAxe412a108iroA","birthdate","2001-04-12"]
  → WyJRZ19PNjR6cUF4ZTQxMmExMDhpcm9BIiwiYmlydGhkYXRlIiwiMjAwMS0wNC0xMiJd
```

The SHA-256 digest of that string goes into an `_sd` array inside the signed JWT, instead of the claim:

```json
{
  "vct": "urn:example:pid:1",
  "_sd": ["k4r5Xh1CkY_o0gZ7pRVsvMbq0SKBOrNC2oJw5I2FSNY", "…"],
  "_sd_alg": "sha-256"
}
```

To present, the wallet sends the signed JWT, the disclosures it chooses to reveal, and a short **key binding JWT** signed with the wallet's key, all joined with `~`. The issuer can also leave a claim visible to everyone: it then sits in the JWT as a normal claim, without a digest.

### What the salted hashes look like in mdoc

The issuer wraps every data element in an `IssuerSignedItem` with a digest ID, a random salt (`random`), the element's name and its value. The digests of these items go into the **Mobile Security Object** (MSO), sorted by namespace. The issuer signs the MSO.

To present, the wallet sends the signed MSO, only the `IssuerSignedItem`s it reveals, and a **device signature** made with the key of the device the mdoc was issued to. In mdoc, every data element is disclosable this way. There is no data element that every verifier sees.

[![Side by side. SD-JWT VC: an issuer-signed JWT with an _sd array of digests, followed by the disclosures the holder reveals and a key binding JWT. mdoc: an issuer-signed Mobile Security Object with value digests per namespace, followed by the IssuerSignedItems the holder reveals and a device signature. The same three parts in each: signed digests, revealed salts and values, proof of the holder's key](/blog/sd-jwt-vc-vs-mdoc/5-side-by-side.svg)](/blog/sd-jwt-vc-vs-mdoc/5-side-by-side.svg)

| | SD-JWT VC | mdoc |
| --- | --- | --- |
| Standard | IETF SD-JWT, SD-JWT VC | ISO/IEC 18013-5 |
| Encoding | JSON, base64url | CBOR |
| Credential type | `vct` | `docType` |
| Claim address | JSON path, such as `["address", "locality"]` | namespace and element, such as `["eu.europa.ec.eudi.pid.1", "given_name"]` |
| Signed digests | `_sd` arrays in the JWT | value digests in the MSO |
| Revealed claim | disclosure | `IssuerSignedItem` |
| Proof of the holder's key | key binding JWT | device signature |
| Issuer certificate | `x5c` header | `x5chain` header |

## Over 18, without the birth date

Selective disclosure hides claims, but it can't compute new ones. If the credential only contains the birth date, the holder can either show it or not. The shop from the start would learn the exact date.

So the issuer adds **age claims** at issuance: separate yes/no claims such as "over 18", each with its own salt and digest. The holder reveals only that one.

- In the PID as SD-JWT VC, these are the claims under `age_equal_or_over`, for example `age_equal_or_over` → `18`: `true`.
- In the PID and the mobile driving licence as mdoc, they are data elements such as `age_over_18`.

[![A PID with birth date, name, address, age over 18 and age over 21, each behind its own salted digest. The wine shop asks for age over 18; the wallet reveals only that claim with its salt, and the shop sees true, and only digests it can't read for the rest](/blog/sd-jwt-vc-vs-mdoc/6-over-18.svg)](/blog/sd-jwt-vc-vs-mdoc/6-over-18.svg)

There is one honest limit. The signed digests and the issuer's signature are the same every time the holder shows the **same** credential. Two shops that compare notes can see it was the same credential, even if each only saw "over 18". Wallets avoid this with **batch issuance**: they receive several copies, each with fresh salts and its own key, and use a different copy for each verifier.

## SD-JWT VC and mdoc in EUDIPLO

EUDIPLO issues and verifies both formats over OpenID4VCI and OpenID4VP, and mdoc also over the Digital Credentials API (ISO/IEC 18013-7 Annex C). It does not do mdoc proximity flows over NFC or Bluetooth. The salts, digests and signatures are EUDIPLO's job; your job is to say which claims exist and which ones the holder may hide.

### Issuing: one configuration per format

A credential configuration has one `format`: `dc+sd-jwt` or `mso_mdoc`. To issue the same data in both, you create two configurations. EUDIPLO's demo configuration ships a PID in each format; here are excerpts.

**SD-JWT VC.** The type goes into `vct`. Each claim in `fields` needs `disclosable: true` to get its own disclosure. `disclosable` defaults to `false`, so a claim without it is visible in every presentation:

```json
{
  "id": "pid",
  "config": { "format": "dc+sd-jwt" },
  "vct": "urn:eudi:pid:de:1",
  "keyBinding": true,
  "statusManagement": true,
  "fields": [
    { "path": ["birthdate"], "type": "string", "mandatory": true, "disclosable": true },
    {
      "path": ["age_equal_or_over"],
      "type": "object",
      "disclosable": true,
      "children": [
        { "path": ["18"], "type": "boolean", "mandatory": true, "disclosable": true }
      ]
    }
  ]
}
```

A few claims can never be disclosable: `iss`, `nbf`, `exp`, `cnf`, `vct`, `vct#integrity` and `status`. The verifier needs them to check the credential, and issuing fails if you mark them. For arrays, a disclosable element path such as `["nationalities", null]` gives every element its own disclosure, so the holder can show one nationality and hide the others.

**mdoc.** The type goes into `config.docType`, and each field gets a `namespace`. There is no `disclosable`: every data element is disclosable anyway. Dates need `"format": "date"`, so they are issued as the CBOR `full-date` that ISO/IEC 18013-5 and the PID rules expect:

```json
{
  "id": "pid-mdoc",
  "config": { "format": "mso_mdoc", "docType": "eu.europa.ec.eudi.pid.1" },
  "keyBinding": true,
  "statusManagement": true,
  "fields": [
    { "namespace": "eu.europa.ec.eudi.pid.1", "path": ["birth_date"], "type": "string", "format": "date", "mandatory": true },
    { "namespace": "eu.europa.ec.eudi.pid.1", "path": ["age_over_18"], "type": "boolean" }
  ]
}
```

Notice that the same fact has different names: `birthdate` in the SD-JWT VC PID, `birth_date` in the mdoc PID. Each format follows its own rulebook, so check the names before you copy fields from one to the other.

Two more differences you will meet:

- **Key binding.** `keyBinding: true` puts the wallet's key into an SD-JWT VC (`cnf`), so the holder has to sign a key binding JWT when presenting. An mdoc always carries the device key; `keyBinding` doesn't apply to it.
- **Batches.** With `batchSize` larger than 1 in the issuance configuration and a configuration that needs key proofs, the wallet gets one credential per key it proves. EUDIPLO also rounds issuance and expiry times to the hour, so the copies of one batch can't be linked by their timestamps.

### Verifying: ask for exactly what you need

On the verifier side, you write a DCQL query in a presentation configuration. It lists the claims the wallet should reveal, and the wallet asks the user to share exactly those. Claim paths follow the format: JSON property names for SD-JWT VC, `[namespace, element]` for mdoc.

A wallet may hold the PID in either format, so a good age check accepts both. This query is based on EUDIPLO's demo `age-over-18` configuration, with `values` added and a trust list ID of your own:

```json
{
  "credentials": [
    {
      "id": "pid-sd-jwt",
      "format": "dc+sd-jwt",
      "meta": { "vct_values": ["urn:eudi:pid:de:1"] },
      "claims": [{ "path": ["age_equal_or_over", "18"], "values": [true] }],
      "trusted_authorities": [{ "type": "etsi_tl", "values": [{ "trustListId": "pid-providers" }] }]
    },
    {
      "id": "pid-mso-mdoc",
      "format": "mso_mdoc",
      "meta": { "doctype_value": "eu.europa.ec.eudi.pid.1" },
      "claims": [{ "path": ["eu.europa.ec.eudi.pid.1", "age_over_18"], "values": [true] }],
      "trusted_authorities": [{ "type": "etsi_tl", "values": [{ "trustListId": "pid-providers" }] }]
    }
  ],
  "credential_sets": [{ "options": [["pid-sd-jwt"], ["pid-mso-mdoc"]] }]
}
```

What EUDIPLO checks in the response:

- **The signature and the claims.** The format verifier checks the issuer's signature, and the credential must disclose every claim you listed. Otherwise the presentation fails. An SD-JWT VC that discloses `iss`, `exp`, `cnf`, `status` or another protected claim selectively is rejected.
- **The type.** The `vct` must be one of `vct_values`, and the `docType` must equal `doctype_value`, as exact strings. EUDIPLO does not follow SD-JWT VC type inheritance (`extends`), so list every type you accept.
- **The value.** With `values: [true]`, a wallet that reveals `false` doesn't pass, even if it ignored the constraint. The type counts too: `true` is not `"true"`.
- **Who issued it.** `trusted_authorities` is required. OpenID Federation works for SD-JWT VCs only; use a trust list for mdoc.

The claim and value checks apply to OpenID4VP. In an ISO/IEC 18013-7 request, EUDIPLO doesn't reject a missing element and doesn't check `values`, so your backend has to look at the result itself.

Two more things DCQL can do with selective disclosure:

- **No claims at all.** Leave out `claims` to check only that the user holds a valid credential of that type. The wallet then reveals no mdoc data elements, and for SD-JWT VC only the claims that are not disclosable.
- **Alternatives.** `claim_sets` lets you ask for "over 18" and accept the birth date only when the wallet has no age claim, for example `"claim_sets": [["over18"], ["birth_date"]]`.

For mdoc, `intent_to_retain: true` on a claim tells the user that you will store it after the presentation. ISO/IEC 18013-7 requests always send `false`.

## Takeaways

- A signature covers the whole credential, so hiding a claim needs a trick: the issuer signs salted digests, not the values.
- The salt stops a verifier from guessing hidden values such as a birth date.
- SD-JWT VC (IETF, JSON) and mdoc (ISO/IEC 18013-5, CBOR) use the same idea with different encodings and names.
- "Over 18" works because the issuer adds it as its own claim; reusing one credential everywhere can still link the holder, which batch issuance avoids.
- In EUDIPLO, an SD-JWT VC claim is hidden only with `disclosable: true`; mdoc elements always are.
- Ask only for what you need, and accept both formats with `credential_sets` when wallets may hold either.

## Try it yourself

- Guide: [Configure a credential](https://docs.eudiplo.dev/issuance/credential-configuration)
- Guide: [Claim sources, dates and images](https://docs.eudiplo.dev/issuance/claims)
- Guide: [DCQL](https://docs.eudiplo.dev/presentation/dcql)
- Reference: [Supported protocols](https://docs.eudiplo.dev/reference/protocols)
- Cookbook: [Verify the membership credential](https://docs.eudiplo.dev/cookbooks/first-presentation)
- Specifications: [SD-JWT (RFC 9901)](https://www.rfc-editor.org/rfc/rfc9901), [SD-JWT VC](https://datatracker.ietf.org/doc/draft-ietf-oauth-sd-jwt-vc/), [ISO/IEC 18013-5](https://www.iso.org/standard/69084.html)
