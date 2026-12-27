---
title: "Issuer, holder, verifier: the three roles of the EUDI Wallet"
description: Who creates a credential, who keeps it and who checks it. Why the employer never calls the university, why the wallet decides what to share, and how EUDIPLO plays two of the roles.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, issuance, presentation]
image:
  src: issuer-holder-verifier.webp
  alt: "Illustration: A university building passes a credential to a phone, and the phone passes it on to an office building that marks it with a green check. The direct line between the university and the office is crossed out, and Diplo looks on from the right."
draft: true
---

Sam has just finished a master's degree at Northbridge University and applies for a job at Harbor Logistics. Harbor wants proof of the degree. Today that usually means a scanned PDF, an email to the university's registrar, or a phone call. All three are slow, and one of them is easy to fake.

With the EUDI Wallet the same thing takes a few seconds: Sam scans a QR code on Harbor's job portal, the wallet asks "Share your degree with Harbor Logistics?", Sam taps "Share", and Harbor knows the degree is real.

Three parties are involved, and each has exactly one job. Almost every later question about wallets, from "who can revoke this?" to "who sees my data?", gets easier once you know which party is which. This post explains the three roles, shows that one organisation can play more than one, and shows how EUDIPLO acts as the issuer and the verifier.

## The three roles

[![Northbridge University, the issuer, signs a degree credential and sends it to Sam's wallet. Sam, the holder, keeps it and shows it to Harbor Logistics, the verifier. Harbor checks the university's signature itself, without contacting the university.](/blog/issuer-holder-verifier/1-three-roles.svg)](/blog/issuer-holder-verifier/1-three-roles.svg)

- **The issuer creates the credential.** Northbridge University knows that Sam earned the degree, so it puts the facts into a credential and signs it. The signature says "this is from us, and nobody has changed it since".
- **The holder keeps the credential.** Sam stores it in a wallet app on the phone. The credential is bound to a key that only Sam's wallet has, so a copy of the data alone is not enough to show it.
- **The verifier checks the credential.** Harbor Logistics asks for the degree, receives it from Sam's wallet and checks the university's signature, that the credential belongs to the wallet that shows it, and that it has not been revoked.

One rule follows from this, and it is the one people mix up most: **the credential travels through the holder.** The issuer and the verifier don't talk to each other during the check. Harbor never calls Northbridge, and Northbridge never learns that Sam applied to Harbor. (To see whether the degree was revoked, Harbor's software downloads a public status list. It covers many credentials at once, so the download doesn't tell Northbridge whose degree is being checked.)

## Why not do it the obvious way?

There are two obvious ways to check a degree, and both have been used for decades.

[![Two common approaches and their problems. Asking the university directly: the university learns about every job application and has to answer every request. Sending a copy: easy to forge, and it shows everything on the document. The wallet approach avoids both.](/blog/issuer-holder-verifier/2-obvious-approaches.svg)](/blog/issuer-holder-verifier/2-obvious-approaches.svg)

**Ask the university.** The employer contacts the registrar, and the registrar confirms. That works, but the university now learns where Sam applies, it has to answer every request, and nothing works when its office or system is down. Do that for every bar, bank and car rental, and the issuers of the world become a giant tracking system.

**Send a copy.** Sam emails a PDF of the diploma. Nobody has to be online, but anyone with an image editor can change a grade. And a copy is all or nothing: if the employer only needs "has a master's degree", it still gets Sam's date of birth, grades and student number.

The three-role model keeps the good part of each. Like the copy, the credential is shown without asking the issuer. Like the phone call, the verifier gets an answer it can trust, because the issuer's signature is checked by software rather than by eye.

## One organisation, more than one role

A role is something an organisation does in one exchange, not a property of the organisation. The same company can be an issuer in the morning and a verifier in the afternoon.

[![Harbor Logistics plays two roles. As a verifier it checks Sam's degree from Northbridge University. After hiring Sam, it acts as an issuer and gives Sam an employee badge credential. A sports club issues membership cards and checks them at the door, so it is issuer and verifier of the same credential.](/blog/issuer-holder-verifier/3-two-roles.svg)](/blog/issuer-holder-verifier/3-two-roles.svg)

- After checking Sam's degree, Harbor hires Sam and **issues** an employee badge credential to the same wallet. Harbor was a verifier for the degree and is an issuer for the badge.
- A sports club issues membership cards and **checks the same cards** at the door. It is issuer and verifier of one credential.
- An issuer can also check a credential **before** it issues one: a bank might ask for the national identity credential (the PID) before it issues an account credential.

The holder is different. Holding is the wallet's job, and an issuer or verifier never keeps the user's credentials. That is also why "trust" is never just one question: the [trust overview](/blog/trust-explained/) sorts out who has to prove what to whom in each direction.

## The holder decides what to share

The verifier asks; the holder answers. The wallet shows the user who is asking and for what, and the user decides.

[![Harbor's request asks for the degree title and the university. Sam's wallet shows the request and who sent it. Sam shares exactly those two claims. Date of birth, grades and student number stay in the wallet. Sam could also decline, and Harbor would receive an error instead of data.](/blog/issuer-holder-verifier/4-holder-decides.svg)](/blog/issuer-holder-verifier/4-holder-decides.svg)

- **The request names claims, not whole documents.** Harbor asks for the degree and the university, not for everything the credential contains. Credential formats such as SD-JWT VC and mdoc let the wallet reveal single claims and keep the rest hidden.
- **The user can say no.** If Sam declines, the wallet sends an error instead of data, and Harbor learns nothing about the credential.
- **The verifier can't ask for anything it likes.** Wallets check who is asking before they show the request, and in the EUDI Wallet ecosystem a verifier registers which data it may request. The [trust overview](/blog/trust-explained/) explains how.

So the holder is not a passive container. It is the party that gives consent, and the only one that sees every exchange.

## How EUDIPLO plays the roles

EUDIPLO is a self-hosted service for the two organisational roles: it is an **issuer** and a **verifier**. It is not a wallet. It issues credentials to wallets and verifies them from wallets, and it stores no user credentials. The personal data of an exchange, such as the presented claims, is cleared after a period you set.

[![Your backend calls EUDIPLO's management API. POST /api/issuer/offer creates an issuance session; the wallet redeems the offer and receives a signed credential. POST /api/verifier/offer creates a presentation session; the wallet sends a presentation and EUDIPLO verifies it. Both sessions report their result to your backend by webhook. The credential lives only in the wallet.](/blog/issuer-holder-verifier/5-eudiplo-sessions.svg)](/blog/issuer-holder-verifier/5-eudiplo-sessions.svg)

Your backend talks to EUDIPLO's management API, and wallets talk to its protocol endpoints: OpenID4VCI for issuance, OpenID4VP for presentation. Every flow is a **session**, EUDIPLO's record of one issuance or one presentation, from the offer or request to the result.

### As an issuer: an issuance session

A **credential configuration** describes one credential type: its format, claims and signing key. To issue one, your backend creates an offer. This is the example from the [credential offers guide](https://docs.eudiplo.dev/issuance/credential-offers), for a membership credential:

```bash
curl -X POST "$EUDIPLO_URL/api/issuer/offer" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "response_type": "uri",
    "flow": "pre_authorized_code",
    "credentialConfigurationIds": ["membership"],
    "credentialClaims": {
      "membership": { "type": "inline", "claims": { "name": "Max", "member_id": "M-001" } }
    },
    "offerLifetimeSeconds": 600
  }'
```

EUDIPLO answers with a `uri`, which you show as a QR code or link, and a `session` ID. The wallet redeems the offer, EUDIPLO signs the credential with the configuration's key, and the session moves from `active` to `fetched`. When the wallet reports that it accepted the credential, the session becomes `completed`.

The claims don't have to be in the offer. EUDIPLO can also fetch them from your systems when the wallet asks for the credential, and it can require the user to log in first.

### As a verifier: a presentation session

A **presentation configuration** describes what you ask for and which issuers you accept. This one, from the [verification guide](https://docs.eudiplo.dev/presentation/configure-verification), asks for two claims of the membership credential and accepts only issuers on the trust list `membership-issuers`:

```json
{
    "id": "membership-check",
    "description": "Verify a membership name and ID",
    "dcql_query": {
        "credentials": [
            {
                "id": "membership",
                "format": "dc+sd-jwt",
                "meta": { "vct_values": ["urn:example:membership:1"] },
                "claims": [{ "path": ["name"] }, { "path": ["member_id"] }],
                "trusted_authorities": [{ "type": "etsi_tl", "values": [{ "trustListId": "membership-issuers" }] }]
            }
        ]
    },
    "lifeTime": 300,
    "webhookEndpointId": "membership-results",
    "redirectUri": "https://shop.example.com/verified?session={sessionId}"
}
```

`claims` is the verifier's half of "the holder decides what to share": the wallet is asked for `name` and `member_id`, nothing else. Leave `claims` out, and the wallet only proves it holds a valid membership credential, without revealing its data. Every credential query also has to name its trusted issuers; a configuration without them is rejected.

For each verification, your backend starts a request:

```bash
curl -s -X POST "$EUDIPLO_URL/api/verifier/offer" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{ "response_type": "uri", "requestId": "membership-check" }'
```

The answer has a `uri` for a wallet on the same device, a `crossDeviceUri` for a QR code on another screen, and the `session` ID. EUDIPLO signs the request, so the wallet can see who is asking. When the presentation arrives, EUDIPLO checks the issuer's signature and trust, that the presentation is bound to this request, the revocation status, and that the requested claims were disclosed. Then the session is `completed`, or `failed` with a reason, and your webhook gets the result. If the user declines, the session is `failed` with the wallet's error.

### Both roles in one place

Because EUDIPLO plays both organisational roles, one tenant can issue a credential and verify it later, like the sports club. The [cookbooks](https://docs.eudiplo.dev/cookbooks/) do exactly that: chapter 2 issues the membership credential, chapter 3 verifies it.

EUDIPLO can also combine the roles in one flow. With its OpenID4VP-based authorization server, the user presents one credential to receive another, just like the bank that checks the PID before it issues an account credential.

What a verified claim *means* stays with you. EUDIPLO tells your backend "this membership is valid and the name is Max"; whether Max gets in is your decision.

## Takeaways

- The **issuer** creates and signs a credential, the **holder** keeps it in a wallet, the **verifier** checks it.
- The credential travels through the holder. The verifier checks the signature itself and doesn't ask the issuer about the user, so the issuer doesn't learn where the credential is used.
- A role belongs to an exchange, not to an organisation. One organisation can issue a credential and verify the same or another one.
- The holder decides what to share: the verifier names the claims it needs, and the user can share them or decline.
- EUDIPLO is the issuer and the verifier, never the wallet. Each issuance and each presentation is a session that your backend starts and EUDIPLO reports back on.

## Try it yourself

- Cookbooks: [Your first credential](https://docs.eudiplo.dev/cookbooks/first-credential) and [Your first presentation](https://docs.eudiplo.dev/cookbooks/first-presentation) issue a credential and verify it in the same tenant
- Cookbook: [Integrate EUDIPLO into your backend](https://docs.eudiplo.dev/cookbooks/integrate-backend) creates offers and requests from your own code
- Concepts: [Issuance under the hood](https://docs.eudiplo.dev/concepts/issuance), [Presentation under the hood](https://docs.eudiplo.dev/concepts/presentation) and [Sessions](https://docs.eudiplo.dev/concepts/sessions)
