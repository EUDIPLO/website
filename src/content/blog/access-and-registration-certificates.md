---
title: "Protecting users from greedy verifiers: access and registration certificates"
description: How a wallet learns who is asking for data and whether they may ask for it, what a registration certificate lists, and how EUDIPLO gets, checks and attaches one.
date: 2026-12-10
tags: [trust, deep-dive, eudi-wallet]
image:
  src: access-and-registration-certificates.webp
  alt: "Illustration: A shop with a photo badge holds up a sealed permit to a phone. The phone accepts one requested item with a green check and refuses three others with red crosses."
draft: true
---

You want to buy a bottle of wine online. At checkout, the shop asks your EUDI Wallet to prove that you are over 18. Your phone shows a screen: a shop wants data from your identity document. You tap "Share".

Now picture a second shop. It looks just as nice, and it shows the same kind of screen. But this one asks for your full name, your birth date, your address and your nationality. It wants to know whether you are 18. It asks for everything else because data is worth money.

Both requests come from a website you have never heard of. How does the wallet know **who** is asking? And how does it know whether they are **allowed** to ask for this much? In this post we look at why both questions are hard, why the obvious answers fall short, and how **access certificates** and **registration certificates** answer them. At the end we show how EUDIPLO gets a registration certificate, checks it and sends it with every request.

Our post [Trust, explained](/blog/trust-explained/) sorts all the trust pieces of the ecosystem by who proves what to whom, and calls these two certificates the badge and the permit. This post takes the permit apart.

## The problem: anyone can ask for anything

In the EUDI Wallet ecosystem, a service that asks a wallet for data is called a **relying party**, or a **verifier**. It sends the wallet a request that lists the credentials and claims it wants, for example "the birth date from the national identity credential (PID)".

Nothing about the request itself stops a verifier from asking for too much. Writing "address" into a query is as easy as writing "birth date". A website that only needs an age check can ask for a full identity record, and the wallet would happily put that request on the screen.

[![Two shops ask the same wallet. The wine shop asks only for the birth date. The greedy shop asks for name, birth date, address and nationality. On the phone both requests look alike, and the wallet cannot tell which one is legitimate.](/blog/access-and-registration-certificates/1-greedy-request.svg)](/blog/access-and-registration-certificates/1-greedy-request.svg)

The wallet has to answer two different questions before it shows the request to the user:

1. **Who is asking?** Is this really "Vino Example Ltd", or someone pretending to be them?
2. **May they ask for this?** Is an online wine shop supposed to receive an address and a nationality at all?

The EU rules for the wallet add a third point. A relying party has to say **why** it wants the data, the purpose in the sense of the GDPR, and the user should see it before deciding.

## Three obvious answers, and why they fall short

**A. Trust the website's HTTPS certificate.** The lock icon in the browser proves that a server belongs to a domain. It says nothing about the company behind the domain, and nothing about what that company may ask for. A greedy shop can get a perfectly valid HTTPS certificate in a minute.

**B. Let the user decide.** The wallet could simply show every request and leave the judgement to the user. But most people tap "Share" when they are in the middle of a checkout. They can't know whether a wine shop is allowed to keep their address, and they shouldn't have to. Privacy that depends on everyone reading every screen carefully is not privacy.

**C. Ask a central registry during every request.** The wallet could look up the relying party online each time. That can work, but now every request depends on that registry being reachable, and the registry sees where people use their wallets. We want the answer to travel *with* the request, signed so it can't be faked.

## The idea: register first, then show your papers

The EUDI Wallet ecosystem answers both questions with two documents that the relying party gets **before** it ever talks to a wallet.

[![The relying party registers at the registrar of its Member State: who it is, which credentials and claims it wants, and why. It gets back an access certificate (who it is) and a registration certificate (what it may ask for and why). It sends both with every request, and the wallet checks them before it shows the request to the user.](/blog/access-and-registration-certificates/2-registration.svg)](/blog/access-and-registration-certificates/2-registration.svg)

1. **Register.** The relying party goes to a **registrar**, a body appointed in its Member State. It proves who it is, and it states what it wants to request and why. In Germany, the registrar is the [EUDI Hub](https://portal.eudi-hub.gov.de/).
2. **Get the access certificate.** This is an X.509 certificate issued to the relying party. It answers "who is asking?". The relying party signs every request with the key that belongs to it, so the wallet knows the request really comes from that organisation.
3. **Get a registration certificate.** This is a signed JWT from the registrar. It answers "what may they ask for, and why?".
4. **Send both with every request.** The wallet checks the signatures, checks that both certificates belong to the same relying party, and compares the request with what was registered.

The two certificates are separate on purpose. A relying party has one identity, but it can have many use cases: an age check at checkout and a full identity check when a customer opens an account. Each use case gets its own registration certificate, while the access certificate stays the same.

ETSI describes the registration certificate, and the identifier that links it to the access certificate, in **TS 119 475**. The policy for access certificates is in **TS 119 411-8**.

## What a registration certificate lists

A registration certificate is small. In a simplified view, it contains:

[![Anatomy of a registration certificate: the relying party identifier in sub, the authorised credentials with their format, type and claim paths, the purpose in several languages, and a validity period with nbf and exp, all signed by the registrar.](/blog/access-and-registration-certificates/3-registration-certificate.svg)](/blog/access-and-registration-certificates/3-registration-certificate.svg)

- **Who it belongs to.** The `sub` names the relying party with an official identifier, for example a legal entity identifier (`LEIXG-…`) or a VAT number (`VATDE-…`). The same identifier is in the access certificate, as `organizationIdentifier` for a company or `serialNumber` for a natural person. That is how the wallet links the two.
- **What it may request.** Under `credentials`, the certificate lists each credential the relying party registered: its format (for example SD-JWT VC or mDOC), its type, and the exact claim paths, such as `birthdate` of the PID.
- **Why.** The purpose of the request, in more than one language, so the wallet can show it in the user's language. Next to it, the relying party gives the registrar a link to its privacy policy.
- **How long.** `nbf` and `exp`, like any JWT. A registration certificate runs out and has to be replaced.

When a relying party acts on behalf of another one, for example a payment provider that checks age for many small shops, the certificate also names the **intermediary**. The intermediary then signs the requests with its own access certificate.

## How the wallet protects the user

With both certificates in hand, the wallet can do much more than show a raw list of claims.

[![The wallet compares the request with the registration certificate. The wine shop asks for birth date, which the certificate covers, so the wallet shows the registered purpose. The greedy shop asks for name, birth date, address and nationality, but is registered only for birth date, so the wallet warns the user or refuses the request.](/blog/access-and-registration-certificates/4-overasking.svg)](/blog/access-and-registration-certificates/4-overasking.svg)

- It shows the **verified name** of the relying party from the access certificate, not a name the website typed into the request.
- It shows the **registered purpose**, so the user sees why the data is asked for.
- It compares the request with the registered credentials and claims. When a relying party asks for **more** than it registered, the wallet can warn the user or refuse the request. This is called **overasking**.

A greedy shop now has two options, and both are bad for it. It can register for a full identity record, and then it has to explain to the registrar, and to every user who reads the purpose, why a wine shop needs that. Or it can register for the birth date and ask for more anyway, and then the user sees a warning.

How exactly a wallet presents the warning is up to the wallet. The point is that it *can* warn, because the permit travels with the request and is signed by someone the wallet trusts.

## Registration certificates in EUDIPLO

EUDIPLO is the relying party's side of this exchange. It holds the access key, it builds and signs every request, and it attaches the registration certificate. Here is what that looks like.

### One certificate per presentation configuration

In EUDIPLO, a use case is a **presentation configuration**: the DCQL query that says which credentials and claims to request, plus settings such as the request lifetime. The registration certificate belongs to that configuration, in `registration_cert`:

```json
{
    "registration_cert": {
        "jwt": "eyJ...",
        "purpose": [
            { "lang": "de", "content": "Prüfung Ihrer Vereinsmitgliedschaft" },
            { "lang": "en", "content": "Check your club membership" }
        ],
        "privacy_policy": "https://verifier.example/privacy"
    }
}
```

`jwt` is the certificate itself. EUDIPLO adds it to every signed request as `verifier_info: [{ "format": "registration_cert", "data": "<JWT>" }]`. `purpose` and `privacy_policy` are what EUDIPLO sends to the registrar when it requests a certificate, and it keeps them so the next request can reuse them.

A certificate you got from another registrar goes into `registration_cert.jwt` the same way.

### Requesting a certificate from the EUDI Hub

EUDIPLO talks to the German registrar, the EUDI Hub, directly. First you register and verify your organisation in the [EUDI Hub portal](https://portal.eudi-hub.gov.de/); EUDIPLO doesn't do that part. Then:

1. Get an **access certificate** from the EUDI Hub for one of EUDIPLO's access key chains. EUDIPLO sends a certificate signing request, so the private key never leaves EUDIPLO.
2. Make sure the presentation configuration signs with that key chain.
3. Open the presentation configuration in the Web Client, go to the **Security** tab and select **Request from EUDI Hub**.

The EUDI Hub API only accepts access tokens of its own portal. So you sign in to the portal, copy a short-lived token from your browser, and paste it into EUDIPLO. EUDIPLO sends it with this one request and does not store it.

The same request through the API:

```bash
curl -X POST "$EUDIPLO_URL/api/eudi-hub/registration-certificate/presentation" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  --data '{
    "token": "<portal token>",
    "organizationId": "<organization id>",
    "environment": "sandbox",
    "presentationConfigId": "<presentation configuration id>",
    "identifier": { "type": "http://data.europa.eu/eudi/id/EUID", "value": "DE/HRB123456B" },
    "serviceDescription": [
      { "lang": "de", "content": "Altersprüfung im Online-Shop" },
      { "lang": "en", "content": "Age verification in the online shop" }
    ],
    "purpose": [
      { "lang": "de", "content": "Prüfung, ob Sie volljährig sind" },
      { "lang": "en", "content": "Checks that you are of age" }
    ],
    "privacyPolicy": "https://verifier.example/privacy",
    "supportUri": "https://verifier.example/support",
    "infoUri": "https://verifier.example"
  }'
```

You don't write down the credentials and claims by hand. EUDIPLO turns the configuration's DCQL query into the EUDI Hub's *credential request*: for each credential, its format, its type and its claim paths. So the certificate registers exactly what the configuration asks for. The EUDI Hub needs the purpose in German and English.

EUDIPLO refuses a query the EUDI Hub can't register before it calls the EUDI Hub, for example a credential query with several types or a claim path with a wildcard.

### What EUDIPLO checks before a wallet sees anything

A wallet checks the registration certificate. EUDIPLO checks it first, so a broken setup fails on your side and not on your user's phone.

[![EUDIPLO checks the registration certificate when it is stored and before every request: the time with nbf and exp, the access certificate match between sub and the signing access certificate, and that the authorised credentials cover the DCQL query. Asking for more than registered fails; asking for fewer claims is fine. A failed check is refused with 400 and the request is not sent.](/blog/access-and-registration-certificates/5-eudiplo-checks.svg)](/blog/access-and-registration-certificates/5-eudiplo-checks.svg)

- **Time.** `exp` and `nbf`, with 60 seconds of tolerance.
- **Same relying party.** The certificate's `sub` must equal the relying party identifier of the access certificate that signs the request. With an intermediary, `intermediary.sub` is compared instead.
- **No overasking.** Each credential query in the DCQL query must match one authorised credential in format and metadata, and that credential must list every claim path the query asks for. Asking for fewer claims than registered is fine. Asking for even one more is not, so when the query grows, the certificate has to grow with it.

These checks run when you create a configuration, when you change its certificate, its query or its access key chain, during `eudiplo config plan`, and again before every presentation request. A failed check is refused with `400` and the reason, for example "Registration certificate does not authorize the requested DCQL credentials", followed by the IDs of the credential queries it doesn't cover.

For development and interoperability tests, a configuration can set `"allowOverasking": true`. EUDIPLO then attaches the certificate even when it doesn't cover the query, and the Web Client shows a warning while it's on. Wallets will then see a request for more than you registered, and they may refuse it. It's off by default and meant for tests only.

### Renewing: request a new one, on time

A registration certificate runs out, and EUDIPLO **does not renew it by itself**. It would need a fresh portal token to reach the EUDI Hub, and it never keeps one.

[![The life of a registration certificate in EUDIPLO: request it with a portal token, EUDIPLO checks and stores it and attaches it to every request. When the DCQL query asks for more than the certificate covers, the access key chain belongs to another relying party, or the certificate nears its expiry date, request a new one. EUDIPLO reuses the stored purpose and privacy policy. The old certificate is not revoked: revoke it in the portal.](/blog/access-and-registration-certificates/6-lifecycle.svg)](/blog/access-and-registration-certificates/6-lifecycle.svg)

Request a new certificate:

- before the old one expires,
- when the DCQL query needs a credential or claim the certificate doesn't cover,
- when you switch the configuration to an access key chain of another relying party.

In the last two cases, EUDIPLO refuses to save the change while the old certificate is still attached. Remove its `jwt` in the same save, then request the new one.

Because EUDIPLO kept the purpose and privacy policy of the first request, a renewal needs only the token and the organisation's fields. And when a matching credential request already exists at the EUDI Hub for that organisation, EUDIPLO reuses it instead of creating a new one.

One thing to remember: a certificate that a new one replaces is **not** revoked. If you want the old one gone, revoke it in the EUDI Hub portal.

### Issuers have a registration certificate too

The same idea works in the other direction. An issuer can publish a registration certificate in its credential issuer metadata, as `issuer_info`. It lists the credential types the issuer is registered to provide. In EUDIPLO this is `registrationCertificate` in the issuance configuration, and **Request from EUDI Hub** in **Issuer Settings** registers every credential type the issuer offers. Wallets never present registration certificates; only services do.

## Takeaways

- Anyone can write a request for a full identity record. A wallet needs outside proof of who is asking and what they may ask for.
- The **access certificate** says who the relying party is. The **registration certificate**, signed by a registrar, says which credentials and claims it may request, and why.
- Both name the same relying party identifier, so the wallet can link them.
- With both, a wallet shows a verified name and the registered purpose, and can warn about or refuse a request that asks for more than was registered.
- EUDIPLO requests registration certificates from the EUDI Hub straight from the presentation configuration, checks them on save and before every request, and attaches them as `verifier_info`.
- EUDIPLO doesn't renew certificates. Request a new one before it expires, when the query asks for more than it covers, and when the access key chain belongs to another relying party.

## Try it yourself

- Cookbook: [Certificates from the EUDI Hub](https://docs.eudiplo.dev/cookbooks/eudi-hub-certificates)
- Reference: [Registration certificates](https://docs.eudiplo.dev/trust/registration-certificates)
- Guide: [EUDI Hub](https://docs.eudiplo.dev/trust/eudi-hub)
- Which wallet needs which certificate: [Wallet and registrar requirements](https://docs.eudiplo.dev/trust/wallet-registrars)
- Background: [Trust, explained](/blog/trust-explained/)
