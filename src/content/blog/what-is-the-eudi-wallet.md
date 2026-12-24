---
title: "What is the EU Digital Identity Wallet, and why should a business care?"
description: "Businesses check IDs by hand, accept scans and ask for too much data. What the EUDI Wallet and eIDAS 2 change, who must accept the wallet by when, and where EUDIPLO fits."
date: 2026-12-10
tags: [eudi-wallet, eidas, deep-dive]
image:
  src: what-is-the-eudi-wallet.webp
  alt: "Illustration: A phone holding a stack of digital credentials sends a green check mark to a small shop, while a paper photo of an ID card above the shop is crossed out in red. Diplo watches from the left."
draft: true
---

Someone wants to rent a car from Quickwheel, a fictional car-sharing service. The app asks for a photo of their ID card, front and back. Then a photo of their driving licence. Then a selfie video, turning the head left and right. Two days later an employee has looked at the pictures, and the account is ready.

Quickwheel now has a copy of an ID card in its storage, with a photo, an address, a card number and a signature. It needed to know three things: the person is who they say, they are old enough, and they may drive.

This post explains the problem behind this, why the usual fixes don't solve it, and what the **EU Digital Identity Wallet** (EUDI Wallet) changes. We also look at the law behind it, eIDAS 2, at a high level: who has to accept the wallet, and roughly when. At the end we show where EUDIPLO fits.

## The problem: proof by picture

Most businesses check documents the same way they did with paper, just with a camera in between:

- **Scans and photos.** A customer uploads a picture of an ID card, a diploma or a licence. Someone, or some software, looks at it and decides whether it seems real.
- **PDFs.** A university sends a degree certificate as a PDF. A PDF is easy to edit, and the employer can't check it without calling the university.
- **Their own KYC.** Every bank, mobile operator and rental company runs its own "know your customer" process, often by buying video identification from a third party. The same person gets identified again and again, by every company, and pays for it with their time.
- **Too much data.** To check that someone is over 18, a shop gets their full name, address, birth date, photo and ID number. It needed one yes or no.

[![A customer sends a photo of their ID card, a PDF diploma and a selfie video to a business. The business checks them by hand, which takes days, can't detect a good forgery, and leaves it with copies of documents full of data it never needed](/blog/what-is-the-eudi-wallet/1-proof-by-picture.svg)](/blog/what-is-the-eudi-wallet/1-proof-by-picture.svg)

This costs everyone. The customer waits and gives away more than needed. The business pays for checks, stores sensitive copies it has to protect under the GDPR, and still can't be sure: a picture of a document is not the document, and editing pictures gets easier every year.

## Three obvious answers, and why they fall short

**A. Better checks of the picture.** Software that reads the document, looks for signs of editing and compares the face with a selfie. It catches more fakes, but it still guesses from pixels. And the business still receives, and often stores, the whole document.

**B. Buy identification as a service.** A specialised provider does the video call or the document check and returns a result. That moves the work, not the problem: one more company sees the data, every check costs money, and a customer who opens accounts at three banks goes through it three times.

**C. Log in with a national eID or a bank ID.** Many countries have one, and it is a real improvement: the data comes from a trusted source, not from a picture. But each country has its own system, a business abroad often can't use it, and it usually answers only "who is this person?". It says nothing about a diploma, a driving licence or a professional qualification.

What we want is data that is **checked at the source**, that works **across the EU**, covers **more than identity**, and shares **only what is needed**.

## The idea: verified data on the phone

The EUDI Wallet is an app on the user's phone that holds **credentials**: sets of data signed by whoever is responsible for them.

- A national authority issues the **person identification data** (PID): name, birth date, nationality, and answers such as "over 18".
- A university issues a **diploma**.
- A licensing authority issues a **driving licence**.
- A company, a club or an insurer can issue its own credentials, such as an employee badge or a membership card.

When a business needs data, it sends the wallet a request. The wallet shows the user who is asking, what they are asking for and why. The user agrees or declines. Only then does the wallet send the data.

[![Three issuers, a national authority, a university and a licensing authority, put signed credentials into the wallet on the user's phone. The business asks for specific data, the user agrees, and the wallet sends only that data. The business checks the signature and the issuer](/blog/what-is-the-eudi-wallet/2-verified-data.svg)](/blog/what-is-the-eudi-wallet/2-verified-data.svg)

Three properties make this different from a scan:

- **The data is signed by its source.** The business checks the issuer's signature instead of looking at a picture. A changed birth date breaks the signature. Who counts as a trusted issuer is decided by trust lists; our post [Trust, explained](/blog/trust-explained/) covers how that works.
- **The user shares only what is asked for.** This is called *selective disclosure*. To check age, the business asks for "over 18" and gets `true`. No name, no birth date, no address.
- **The user decides.** Nothing leaves the wallet without the user's consent, and the wallet shows who is asking.

[![Left: a scan of an ID card shares name, birth date, address, photo, card number and signature to answer one question. Right: the wallet answers "over 18: yes", signed by the issuer, and nothing else](/blog/what-is-the-eudi-wallet/3-ask-less.svg)](/blog/what-is-the-eudi-wallet/3-ask-less.svg)

For Quickwheel, sign-up becomes one request: "PID: confirm age over 18, name; driving licence: categories". The user taps "share", and the account is ready in seconds. Quickwheel stores what it needs for the rental contract, not a copy of an ID card.

## eIDAS 2: the law behind the wallet

The EUDI Wallet is not a product of one company. It is defined in EU law: [Regulation (EU) 2024/1183](https://eur-lex.europa.eu/eli/reg/2024/1183/oj/eng), often called **eIDAS 2**. It amends the eIDAS regulation of 2014 and entered into force in May 2024.

A few points matter for businesses. Here they are in plain words; the linked text is the authority.

**Every Member State must offer a wallet.** Each country has to provide at least one wallet "within 24 months" after the Commission's implementing acts enter into force (Article 5a(1)). The first of those acts, such as [Implementing Regulation (EU) 2024/2979](https://eur-lex.europa.eu/eli/reg_impl/2024/2979/oj/eng) on the wallet's core functions, were published on 4 December 2024 and entered into force 20 days later. That puts the deadline at 24 December 2026. A deadline in the law is not the same as an app in every app store, so check what your country offers.

**Using it is voluntary for people.** Nobody can be forced to use a wallet, and services have to stay accessible without one (Article 5a(15)).

**The public sector must accept it.** Where a Member State requires electronic identification for an online public service, it has to accept the wallet too (Article 5f(1)).

**Many private businesses must accept it, if the user asks.** Private relying parties that are required by law or by contract to use *strong user authentication* for online identification must accept the wallet when the user asks for it, "no later than 36 months" after the implementing acts enter into force, so by 24 December 2027 (Article 5f(2)). The regulation names areas such as transport, energy, banking, financial services, social security, health, drinking water, postal services, digital infrastructure, education and telecommunications. Micro and small enterprises are exempt from this obligation.

**Very large online platforms must accept it for login**, again on the user's request (Article 5f(3)).

**Everyone else may use it.** Any business can choose to ask for wallet data, for example to check age, a diploma or a membership.

**Relying parties must register.** A business that wants to rely on the wallet registers in the Member State where it is established and states what it intends to use the wallet for, including which data it will request. It may not ask users for other data than that (Article 5b).

[![Timeline: eIDAS 2 enters into force in May 2024; the first implementing acts enter into force in December 2024; the deadline for Member States to offer a wallet is at the end of 2026; regulated private businesses must accept it on request by the end of 2027](/blog/what-is-the-eudi-wallet/4-timeline.svg)](/blog/what-is-the-eudi-wallet/4-timeline.svg)

The EU deadlines are the same everywhere, but what you can use in each country, and from when, also depends on national law and on when its wallet launches. Check with your country's wallet programme before you plan around a date.

## What changes for a business

| Today | With the wallet |
| --- | --- |
| Look at a picture of a document | Check a signature from the issuer |
| Receive the whole document | Receive only the fields you asked for |
| Store copies of ID cards | Store the data you need, nothing more |
| Every company identifies the customer again | The customer reuses credentials they already hold |
| Different systems per country | One set of protocols across the EU |
| Identity only | Identity, diplomas, licences, memberships and more |

Some things are new, too:

- **You speak new protocols.** Wallets talk [OpenID for Verifiable Presentations](https://openid.net/specs/openid-4-verifiable-presentations-1_0.html) (OID4VP) to verifiers and [OpenID for Verifiable Credential Issuance](https://openid.net/specs/openid-4-verifiable-credential-issuance-1_0.html) (OID4VCI) to issuers, with credentials in the SD-JWT VC or mdoc format.
- **You need certificates.** A wallet only answers a business it can identify. You get an *access certificate* that says who you are and, where your Member State issues them, a *registration certificate* that says which data you registered to ask for. See [Trust, explained](/blog/trust-explained/).
- **You check trust.** A valid signature is not enough; you check that the issuer is on a trust list for that kind of credential, and that the credential has not been revoked.
- **You can become an issuer.** If your organisation vouches for something, such as a membership, an employment or a qualification, you can put it into your customers' wallets yourself.

## Where EUDIPLO fits

EUDIPLO is open-source middleware between your backend and the wallets. Your application calls a JSON management API to request or issue a credential. EUDIPLO speaks the wallet protocols, does the cryptographic checks and reports the result back through a webhook, server-sent events or polling. You run it yourself, as one container.

[![Your backend sends JSON to EUDIPLO and receives results by webhook. EUDIPLO talks OID4VP and OID4VCI to the wallet. EUDIPLO checks signatures, trust lists, status and the requested claims; what a verified claim means for your business stays in your backend](/blog/what-is-the-eudi-wallet/5-where-eudiplo-fits.svg)](/blog/what-is-the-eudi-wallet/5-where-eudiplo-fits.svg)

EUDIPLO is not a wallet and stores no user credentials. The personal data of an exchange, such as the presented claims, is cleared after a period you set. It is not your login system either, and it does not decide what a verified claim means for your business: that stays in your backend.

### An age check, end to end

Say Vinoteca Nord, a fictional online wine shop, wants to check that a buyer is over 18. In EUDIPLO that is a **presentation configuration**: what to ask for, which issuers to trust and where the result goes. It is created once with `POST /api/verifier/config`:

```json
{
    "id": "age-check",
    "description": "Check that the buyer is at least 18",
    "dcql_query": {
        "credentials": [
            {
                "id": "pid",
                "format": "dc+sd-jwt",
                "meta": { "vct_values": ["urn:eudi:pid:1"] },
                "claims": [{ "path": ["age_equal_or_over", "18"], "values": [true] }],
                "trusted_authorities": [
                    {
                        "type": "etsi_tl",
                        "values": [{ "url": "https://trust.example.org/lists/pid.jwt", "verifierX509Der": "MIIB..." }]
                    }
                ]
            }
        ]
    },
    "lifeTime": 300,
    "webhookEndpointId": "shop-results"
}
```

- `claims` asks for one field, the "18 or over" answer, and nothing else. With `values: [true]`, EUDIPLO only accepts the presentation if the answer is `true`, even if a wallet ignores the constraint.
- `trusted_authorities` names the trust list of PID providers. A PID signed by anyone not on that list is rejected.
- `webhookEndpointId` points to a webhook endpoint the shop created once; EUDIPLO sends the result there.

For every buyer, the shop's backend then starts a request:

```bash
curl -X POST "$EUDIPLO_URL/api/verifier/offer" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  --data '{ "response_type": "uri", "requestId": "age-check" }'
```

The answer holds a `uri` to open on the phone, a `crossDeviceUri` to show as a QR code on a computer, and a `session` ID. The buyer scans the code, the wallet shows "Vinoteca Nord wants to know: over 18", and the buyer agrees. EUDIPLO checks the signature, the issuer against the trust list, the credential's revocation status and the requested value, then calls the shop's webhook with the result. Each request can be answered only once.

If the shop has a registration certificate, EUDIPLO also checks that the query asks for nothing beyond what the certificate covers, before the request reaches a wallet. That is the "no other data than registered" rule from Article 5b, enforced in configuration instead of in a review.

### Issuing your own credentials

The same instance can issue. A credential configuration describes the type, its claims and its signing key; a credential offer puts it into a user's wallet. A sports club can issue membership cards, a training provider certificates, an employer staff badges. EUDIPLO signs them as SD-JWT VC or mdoc, can make them revocable with status lists, and publishes the issuer metadata wallets expect.

## Takeaways

- Today, businesses check pictures of documents, run their own KYC and collect far more data than they need.
- The EUDI Wallet holds credentials signed by their source, such as the PID, diplomas and licences, and shares only the fields a business asks for, with the user's consent.
- eIDAS 2 set the end of 2026 as the deadline for every Member State to offer a wallet, and the end of 2027 for many regulated private businesses to accept it on request. Any other business may use it.
- Relying parties register what they want to ask for, and may not ask for more.
- For a business this means new protocols, certificates and trust checks, and much less data to store.
- EUDIPLO handles the protocols and checks behind a JSON API, for verification and for issuance, and you run it yourself.

## Try it yourself

- [What is EUDIPLO?](https://docs.eudiplo.dev/) gives the short overview.
- [Concepts](https://docs.eudiplo.dev/concepts/) explains how EUDIPLO is built and what it does and doesn't do.
- [Issue and verify](https://docs.eudiplo.dev/cookbooks/foundation) installs EUDIPLO, puts a credential into a wallet on your phone and verifies it.
- [DCQL](https://docs.eudiplo.dev/presentation/dcql) shows how to ask for exactly the data you need.
- [Supported protocols](https://docs.eudiplo.dev/reference/protocols) lists every standard EUDIPLO implements.
- The law: [Regulation (EU) 2024/1183](https://eur-lex.europa.eu/eli/reg/2024/1183/oj/eng) on EUR-Lex.
