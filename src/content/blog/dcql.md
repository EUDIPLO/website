---
title: "Ask for exactly what you need: DCQL"
description: A bar needs "over 18", not your whole ID. How a verifier asks a wallet for exactly the data it needs with the Digital Credentials Query Language, and how EUDIPLO checks the answer.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, dcql, privacy]
image:
  src: dcql.webp
  alt: "Illustration: An ID card with many fields feeds a funnel that holds most of them back. A single green check mark comes out and travels to a beer glass, while Diplo watches."
draft: true
---

It's Friday night at The Night Owl, a small bar. The bouncer asks for your ID. You hand over the card, and in two seconds he has seen your full name, your date of birth, your address, your ID number and your photo. All he wanted to know was one thing: are you over 18?

A plastic card can't do better. It shows everything or nothing. A digital credential in the EU Digital Identity (EUDI) Wallet can: it can answer *only* the question that was asked. But someone has to ask the question precisely. That is the job of the **Digital Credentials Query Language**, or DCQL (say "dackle").

In this post we look at why asking well matters, why the obvious ways of asking fall short, and how DCQL describes a request: credential types, specific claims, optional parts, alternatives and value constraints. At the end we show how EUDIPLO uses DCQL and checks the wallet's answer against it.

## The problem: the wallet only knows what you ask for

When a **verifier** (the bar, a shop, a car rental) wants data from a wallet, it sends a request. The wallet looks at the request, finds matching credentials, shows the user what will be shared and asks for consent. Then it sends a presentation back.

The wallet can't guess what the verifier really needs. If the request says "the whole ID", the user sees "the whole ID" on the consent screen. Most users tap "share" anyway, because they want the beer.

[![Left: a plastic ID card shows name, date of birth, address, ID number and photo to the bar. Right: the bar asks a wallet one question, "age over 18?", and receives only "true".](/blog/dcql/1-whole-id-vs-one-answer.svg)](/blog/dcql/1-whole-id-vs-one-answer.svg)

Asking for too much hurts everyone:

- **The user** shares data they didn't need to share.
- **The verifier** now stores personal data it has to protect, and the GDPR asks it to collect only what it needs for its purpose (data minimisation).
- **The ecosystem** notices. In the EUDI Wallet, a verifier registers which data it asks for, and wallets can check the request against that registration. More on that in [Trust, explained](/blog/trust-explained/).

So the request has to say exactly what is needed. That needs a language that every wallet and every verifier understand.

## Three obvious answers, and why they fall short

[![Three naive approaches: ask for the whole credential, ask for the birth date and compute the age yourself, or invent your own request format.](/blog/dcql/2-naive-approaches.svg)](/blog/dcql/2-naive-approaches.svg)

**A. Ask for the whole credential.** Simple to build: "send me your PID". But the user shares everything, and the verifier ends up holding a full identity record for every guest. That is the plastic card again, just slower.

**B. Ask for the birth date and do the maths.** Better, but still too much. A birth date is personal data that identifies people well, and the bar only needs a yes or no. Many credentials already carry a ready answer for this, such as an "age over 18" claim that is just `true` or `false`.

**C. Invent your own request format.** Each verifier could describe its wishes in its own JSON. But then every wallet would need to understand every verifier's format, and nobody could check whether a request asks for more than it says.

What we want is one shared language in which a verifier can say: *this type of credential, these claims, these values, from these issuers, and these alternatives are fine too.*

## The idea: a query, not a wish list

DCQL is part of [OpenID for Verifiable Presentations (OpenID4VP) 1.0](https://openid.net/specs/openid-4-verifiable-presentations-1_0.html#name-digital-credentials-query-l), the protocol wallets and verifiers use in the EUDI ecosystem. A DCQL query is a small JSON object. Its core is a list of **credential queries**, and each one answers four questions:

[![Anatomy of a DCQL credential query: id names the query, format and meta say which credential type, claims say which data, values constrain the accepted answers, and trusted_authorities say which issuers are accepted.](/blog/dcql/3-anatomy.svg)](/blog/dcql/3-anatomy.svg)

- **Which kind of credential?** `format` names the credential format, such as `dc+sd-jwt` for SD-JWT VC or `mso_mdoc` for ISO mdoc (the format of the mobile driving licence). `meta` names the type: `vct_values` for SD-JWT VC, `doctype_value` for mdoc.
- **Which data?** `claims` lists the claims by their **path** inside the credential. Leave `claims` out, and the verifier only learns that the user holds a valid credential of this type.
- **Which answers are acceptable?** `values` lists the values a claim must have.
- **From whom?** `trusted_authorities` names the issuers the verifier accepts.

Here is the bar's question, against a PID (person identification data) in SD-JWT VC format:

```json
{
  "credentials": [
    {
      "id": "pid",
      "format": "dc+sd-jwt",
      "meta": { "vct_values": ["urn:eudi:pid:1"] },
      "claims": [{ "path": ["age_equal_or_over", "18"], "values": [true] }]
    }
  ]
}
```

Read it out loud: "a PID, and from it only the claim `age_equal_or_over` → `18`, and only if it is `true`." The wallet discloses this single claim. Name, address and birth date stay on the phone, because SD-JWT VC and mdoc both let the holder reveal claims one by one (selective disclosure).

The `values` constraint does two things. The wallet only offers credentials that match, so a user who is 17 isn't asked to share anything. And the verifier gets a clear "yes" instead of a value it still has to interpret.

## Alternatives and optional parts

Real life is messier than one credential. Some guests have their PID in the wallet, others only a mobile driving licence. Both can say "over 18". DCQL handles this with two lists of alternatives.

**Alternative credentials: `credential_sets`.** Each entry is one requirement with a list of `options`. Any one option satisfies it. An entry with `"required": false` is optional: the wallet may present it, but doesn't have to.

[![credential_sets as a decision: requirement 1 needs either the PID or the driving licence, each answering only "over 18". Requirement 2, the loyalty card, is optional. The wallet picks one option per requirement.](/blog/dcql/4-alternatives.svg)](/blog/dcql/4-alternatives.svg)

The bar now accepts a PID *or* a driving licence, and offers to stamp a loyalty card if the guest has one:

```json
{
  "credentials": [
    {
      "id": "pid",
      "format": "dc+sd-jwt",
      "meta": { "vct_values": ["urn:eudi:pid:1"] },
      "claims": [{ "path": ["age_equal_or_over", "18"], "values": [true] }]
    },
    {
      "id": "mdl",
      "format": "mso_mdoc",
      "meta": { "doctype_value": "org.iso.18013.5.1.mDL" },
      "claims": [{ "path": ["org.iso.18013.5.1", "age_over_18"], "values": [true] }]
    },
    {
      "id": "loyalty",
      "format": "dc+sd-jwt",
      "meta": { "vct_values": ["urn:example:night-owl-loyalty:1"] },
      "claims": [{ "path": ["member_id"] }]
    }
  ],
  "credential_sets": [
    { "options": [["pid"], ["mdl"]] },
    { "options": [["loyalty"]], "required": false }
  ]
}
```

Notice the paths: an SD-JWT VC path is a list of property names, an mdoc path is `[namespace, element]`.

**Alternative claims: `claim_sets`.** The same idea, one level down, inside a single credential. Give each claim an `id`, then list combinations of claims that would be enough. The wallet discloses one combination, and the verifier lists its preferred one first. For example: "`age_over_18` if your PID has it, otherwise `birth_date`":

```json
{
  "id": "pid",
  "format": "mso_mdoc",
  "meta": { "doctype_value": "eu.europa.ec.eudi.pid.1" },
  "claims": [
    { "id": "over18", "path": ["eu.europa.ec.eudi.pid.1", "age_over_18"] },
    { "id": "birth_date", "path": ["eu.europa.ec.eudi.pid.1", "birth_date"] }
  ],
  "claim_sets": [["over18"], ["birth_date"]]
}
```

Use alternatives on purpose. Each extra option widens what a wallet *may* send, so the fallback should be one you'd be happy to receive.

## DCQL in EUDIPLO

In EUDIPLO, a verification starts from a **presentation configuration**: a reusable definition with an ID, the DCQL query (`dcql_query`), the request lifetime and where the results go. You create it once, then start a request from it for every guest at the door.

[![Flow: the presentation configuration with its DCQL query is checked when it is saved. EUDIPLO puts the query into a signed request. The wallet matches its credentials and asks the user. The wallet's response is checked by EUDIPLO against the same query: type, claims, values and issuer. Your backend gets the result.](/blog/dcql/5-flow.svg)](/blog/dcql/5-flow.svg)

### Write the query

You can build the query in the Web Client: under **Credential Verification → Verification Configs**, the guided setup can import credential types and claims from an issuer's metadata or from your own credential configurations, so the paths match what is actually issued. For rules the visual builder doesn't cover, such as claim sets, **Edit DCQL JSON** opens the raw query.

Or send it to the API with `POST /api/verifier/config`:

```json
{
  "id": "night-owl-age-check",
  "description": "Over 18 at the door",
  "dcql_query": {
    "credentials": [
      {
        "id": "pid",
        "format": "dc+sd-jwt",
        "meta": { "vct_values": ["urn:eudi:pid:1"] },
        "claims": [{ "path": ["age_equal_or_over", "18"], "values": [true] }],
        "trusted_authorities": [
          { "type": "etsi_tl", "values": [{ "trustListId": "pid-providers" }] }
        ]
      }
    ]
  },
  "lifeTime": 300
}
```

Each guest at the door then gets a fresh request with `POST /api/verifier/offer`, which only names the configuration:

```json
{ "response_type": "uri", "requestId": "night-owl-age-check" }
```

The answer contains a link for the wallet on the same phone and one for a QR code. EUDIPLO signs the request, including the DCQL query, with the verifier's access certificate.

### Say whose answers you trust

In EUDIPLO, every credential query needs `trusted_authorities`: a trust list (`etsi_tl`) or an OpenID Federation trust anchor that names the issuers you accept. A configuration without it is rejected with `400`. That's deliberate. A perfectly signed "over 18" from an issuer nobody vouches for is worth nothing at the door. [Trust, explained](/blog/trust-explained/) covers where these lists come from. For development and interoperability tests, `"allowUntrustedIssuers": true` turns the requirement off; don't ship that.

### Don't trust the wallet to follow the query

The query tells the wallet what to send. It doesn't force it. A buggy or malicious wallet could send another credential, leave out a claim or ignore a value constraint. So EUDIPLO checks the response against the same query:

- **Type.** The presented credential's `vct` must be one of `vct_values`, or its doctype must equal `doctype_value`. Otherwise the presentation fails with `credential_type_mismatch`.
- **Claims.** Without `claim_sets`, every listed claim must be disclosed. With them, at least one set must be complete.
- **Values.** A disclosed value must equal one of the listed `values`, in type and value. `true` doesn't match `"true"`, and a mismatch fails with `claim_value_mismatch`. So a yes/no age check only completes with a "yes".
- **Combinations.** The response must satisfy one option of every required credential set. Your backend sees which queries were answered by the `id` of each entry in the result.
- **Issuer, signature and status.** The issuer must be in the trusted authorities, and signature, revocation status and holder binding are checked as usual.

One exception: these checks are for OpenID4VP requests. With the ISO 18013-7 protocol, which Safari uses for mdoc credentials, EUDIPLO checks the type, issuer, signature and status, but not missing claims or `values`. There, your backend has to look at the returned claims itself: a "no" completes too.

### Ask without asking for data

Sometimes the right amount of data is none at all. Leave out `claims`, and EUDIPLO only checks that the user holds a valid credential of that type, for example a valid membership. For SD-JWT VC, the wallet then sends only what the credential always discloses; for mdoc, no data elements.

### Keep the query and the registration in sync

If your ecosystem uses registration certificates, the certificate lists exactly which credentials and claims you registered. EUDIPLO checks that your DCQL query asks for nothing beyond that list, when you save the configuration and on every request. Asking for less is fine. Add a claim to the query, and you need a new certificate. That is data minimisation with teeth.

## Takeaways

- A wallet can share single claims, but only if the verifier asks for single claims.
- Asking for the whole credential or a birth date shares more than a yes/no question needs.
- DCQL is the shared query language of OpenID4VP: credential type, claim paths, accepted values and trusted issuers.
- `credential_sets` and `claim_sets` express alternatives and optional parts; list the option you prefer first.
- In EUDIPLO, the query lives in a presentation configuration, every credential query names its trusted issuers, and the response is checked against the same query.

## Try it yourself

- Reference: [DCQL in EUDIPLO](https://docs.eudiplo.dev/presentation/dcql), with every option shown here
- Guide: [Configure verification](https://docs.eudiplo.dev/presentation/configure-verification), in the Web Client or via the API
- Cookbook: [Your first presentation](https://docs.eudiplo.dev/cookbooks/first-presentation)
- Cookbook: [Accept only trusted issuers](https://docs.eudiplo.dev/cookbooks/trusted-issuers)
- Specification: [OpenID4VP 1.0, Digital Credentials Query Language](https://openid.net/specs/openid-4-verifiable-presentations-1_0.html#name-digital-credentials-query-l)
