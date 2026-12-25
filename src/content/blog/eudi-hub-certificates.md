---
title: "From test keys to real certificates: EUDIPLO and the EUDI Hub"
description: Why wallets reject self-signed verifiers, what the German EUDI Hub hands out, and how EUDIPLO gets access and registration certificates without the private key leaving it.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, trust, eudi-hub]
image:
  src: eudi-hub-certificates.webp
  alt: "Illustration: A small club building keeps its key inside. An envelope travels to a large domed building, and a certificate with a seal travels back to the club. Diplo watches from the left."
draft: true
---

The Lindenhof Tennis Club wants members to show their membership card from a wallet at the gate. The developer sets up EUDIPLO on a laptop, creates a key with a self-signed certificate, and scans the QR code with a development wallet. It works on the first try.

Then the club tries a wallet of the German ecosystem. The wallet refuses the request before the member sees a single question. Nothing changed in the code. What changed is the wallet: this one doesn't believe the club is who it says it is.

This post explains why, what the German **EUDI Hub** provides, the steps an organisation goes through to get there, and how EUDIPLO handles the key, the certificate signing request and the certificates that come back.

## The problem: a self-signed certificate vouches for itself

When EUDIPLO asks a wallet for data, it signs the request with an **access certificate**. The certificate tells the wallet who is asking.

A self-signed certificate is one the club made for itself. It says "I am the Lindenhof Tennis Club", and the only one confirming that is the club. Anyone can make a certificate like that in a few seconds, with any name in it. A fake shop could make one that says "Lindenhof Tennis Club" just as easily.

[![The same EUDIPLO request, signed with a self-signed access certificate, goes to two wallets. A development wallet shows the request. A wallet of the German ecosystem refuses it, because no registrar it trusts issued the certificate.](/blog/eudi-hub-certificates/1-self-signed.svg)](/blog/eudi-hub-certificates/1-self-signed.svg)

A development wallet may accept that, because it is built for testing. A wallet that real people use can't. It has to protect its user from strangers who ask for an ID card and give a false name.

### Why the obvious fixes don't work

- **"Use the HTTPS certificate of our website."** That certificate proves the server belongs to a domain. It is a different certificate with a different job: it lets the phone reach EUDIPLO securely, nothing more. It says nothing about whether the club is a registered organisation, or what it may ask for.
- **"Let the user decide."** A user can't check a certificate. "Lindenhof Tennis Club" on the screen looks the same whether the club or an impostor sent it.
- **"Ask the wallet makers to add us."** Every wallet would need its own list of every shop, club and authority. Nobody could keep that up to date.

The ecosystem solves this the way it solves most trust questions: a **registrar** checks the organisation once and issues certificates that wallets know how to check. If you want the wider picture of who trusts whom, read [Trust, explained](/blog/trust-explained/). Here we stay with one direction: the verifier proving itself to the wallet, and the issuer describing itself to the wallet.

## Two certificates, two questions

A wallet asks a verifier two separate questions, and each has its own certificate.

[![The access certificate answers "who are you?": an X.509 certificate that signs every request and names the organisation. The registration certificate answers "what may you ask for, and why?": a JWT that lists the credentials and claims the organisation registered and the purpose. Both name the same organisation identifier.](/blog/eudi-hub-certificates/2-two-certificates.svg)](/blog/eudi-hub-certificates/2-two-certificates.svg)

- The **access certificate** answers *"who are you?"*. It is an X.509 certificate. EUDIPLO signs every presentation request with its key, and the certificate travels with the request.
- The **registration certificate** answers *"what may you ask for, and why?"*. It is a JWT that lists the credentials and claims the organisation registered, together with the purpose. EUDIPLO adds it to the request as `verifier_info`. An issuer can have one too: it lists the credential types the issuer provides, and EUDIPLO publishes it in the credential issuer metadata as `issuer_info`.

The two belong together. The registration certificate names the same organisation as the access certificate, through its official identifier. A wallet compares the two, and so does EUDIPLO before it sends anything. Wallets present neither of them: these are certificates services show to wallets, not the other way round.

## What the EUDI Hub provides

The German EUDI Hub is, in the words of the EUDIPLO docs, the registrar of the German wallet ecosystem. Organisations register there and get access and registration certificates for their relying parties. It offers two environments:

- **Sandbox**, for testing with wallets of the German ecosystem.
- **Live**, which needs an organisation that the EUDI Hub has promoted to live.

The EUDI Hub is also the registrar EUDIPLO integrates with: EUDIPLO can request all three certificates from it directly. Certificates from other registrars or ecosystems are imported instead.

## The steps an organisation goes through

[![Five steps. In the EUDI Hub portal: register and verify the organisation. In EUDIPLO: create an access key chain with a self-signed certificate. Then, each with a fresh token from the portal: request the access certificate, request the verifier registration certificate, request the issuer registration certificate. Finally test with a wallet of the ecosystem. Sandbox first, Live later.](/blog/eudi-hub-certificates/3-steps.svg)](/blog/eudi-hub-certificates/3-steps.svg)

1. **Register and verify the organisation** in the [EUDI Hub portal](https://portal.eudi-hub.gov.de/). This happens in the portal, not in EUDIPLO. You need a portal user who is assigned to the organisation and may issue certificates, plus the organisation's official identifier, such as its EUID or Handelsregisternummer.
2. **Create an access key in EUDIPLO.** A standalone access key chain with a self-signed certificate is the starting point. The key is what matters; the certificate gets replaced in the next step.
3. **Request the access certificate** from the EUDI Hub for that key.
4. **Request a registration certificate for each verifier configuration** that needs one, and **one for the issuer**.
5. **Test with a wallet of the ecosystem.** A green health check only proves the wallet can reach you over HTTPS. Whether it accepts your certificates, only a real request shows.

Start in the sandbox. Move to Live once the organisation is promoted there.

## How it works in EUDIPLO

### The portal token

The EUDI Hub API only accepts access tokens issued to its own portal. It has no accounts for other software. So EUDIPLO works with the token of your portal session:

1. Sign in to the portal and open the browser's developer tools on the **Network** tab.
2. Open a portal page that loads data, such as **Access certificates**, and select a request to `api.eudi-hub.gov.de`.
3. Copy the value of its `Authorization` header.

The token is valid for a few minutes. EUDIPLO sends it with your request only and doesn't store it, which also means there is no EUDI Hub configuration to save. Treat the token like a password: until it expires, it acts as your portal user. Copy a fresh one before each request.

### The access certificate: the key never leaves

The interesting part is what *doesn't* happen. EUDIPLO doesn't download a key from the EUDI Hub, and it doesn't upload one either. It sends a **certificate signing request** (CSR): a small document with the public key and the organisation's name, signed with the private key. That signature proves the requester holds the key, without revealing it.

[![EUDIPLO keeps the private key of the access key chain. It sends a CSR with the public key to the EUDI Hub, which returns a certificate without its issuing CA. EUDIPLO fetches that CA from the address in the certificate (Authority Information Access) and stores certificate and CA as the key chain's active certificate. The key itself stays the same.](/blog/eudi-hub-certificates/4-csr.svg)](/blog/eudi-hub-certificates/4-csr.svg)

In the Web Client, open the access key chain under **Cryptographic Assets → Keys** and choose **Request from EUDI Hub** on its **Active Certificate** card. Paste the token, load and pick the organisation, choose **Sandbox**, and enter a support URI. Via the API it looks like this, with EUDIPLO's own token in the header and the portal token in the body:

```bash
curl -X POST "$EUDIPLO_URL/api/eudi-hub/access-certificate" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  --data '{
    "token": "<portal token>",
    "organizationId": "<organization id>",
    "keyId": "<access key chain id>",
    "environment": "sandbox",
    "supportUri": "https://lindenhof-tennis.example/support"
  }'
```

`POST /api/eudi-hub/organizations` with just the token lists the organisations of the portal user, if you don't have the ID at hand.

EUDIPLO then:

- sends a CSR for the key chain's **active key**, so the private key stays in EUDIPLO and its key store;
- downloads the issued certificate and stores it as the key chain's **active certificate**;
- fetches the CA that issued it. The EUDI Hub hands out the certificate without that CA, but wallets need it in the request's `x5c` to reach the root they trust. EUDIPLO follows the address the certificate names (Authority Information Access) and stores the CA after the certificate.

If you restrict outgoing connections with `OUTBOUND_URL_ALLOWED_HOSTS`, list `api.eudi-hub.gov.de` and the host of that CA. Without the second one, the certificate is stored without its CA, and the log says so.

One thing to know: rotating a standalone key chain gives it a new key with a new **self-signed** certificate. So don't turn on automatic rotation for a key chain whose certificate comes from the EUDI Hub; the Web Client asks before it requests a certificate for one that rotates.

The same CSR approach works with any CA, not just the EUDI Hub. `GET /api/key-chain/{id}/csr` returns a CSR for a standalone key chain, and `PUT /api/key-chain/{id}` with `activeCertificate` stores the chain your CA issued. EUDIPLO refuses a certificate that doesn't hold the key chain's public key, and a chain in which a certificate didn't issue the one before it.

### The registration certificate: built from your DCQL query

For a verifier, the registration certificate has to cover what the verifier actually asks for. EUDIPLO doesn't make you type that in a second time. It reads the DCQL query of the presentation configuration and turns it into a *credential request* at the EUDI Hub: for each credential, the format, its `vct` or `docType`, and the claim paths. If the organisation already has a credential request with the same content in that environment, EUDIPLO reuses it.

[![The DCQL query of the presentation configuration becomes a credential request at the EUDI Hub. The EUDI Hub issues the registration certificate. Before EUDIPLO stores it, it checks three things: it names the same organisation as the access certificate, it covers the query, and it hasn't expired. A certificate that fails is revoked at the EUDI Hub again.](/blog/eudi-hub-certificates/5-registration.svg)](/blog/eudi-hub-certificates/5-registration.svg)

In the Web Client: the presentation configuration's **Security** tab, **Request from EUDI Hub**. The EUDI Hub needs a few things about the organisation, plus a service description and the purpose, both in German and English. EUDIPLO fills empty fields with what the EUDI Hub already knows about the organisation. Via the API:

```bash
curl -X POST "$EUDIPLO_URL/api/eudi-hub/registration-certificate/presentation" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  --data '{
    "token": "<portal token>",
    "organizationId": "<organization id>",
    "environment": "sandbox",
    "presentationConfigId": "membership-check",
    "identifier": { "type": "http://data.europa.eu/eudi/id/EUID", "value": "<official identifier>" },
    "serviceDescription": [
      { "lang": "de", "content": "Prüfung von Vereinsmitgliedschaften" },
      { "lang": "en", "content": "Club membership checks" }
    ],
    "purpose": [
      { "lang": "de", "content": "Prüfung Ihrer Vereinsmitgliedschaft" },
      { "lang": "en", "content": "Check your club membership" }
    ],
    "privacyPolicy": "https://lindenhof-tennis.example/privacy",
    "supportUri": "https://lindenhof-tennis.example/support",
    "infoUri": "https://lindenhof-tennis.example"
  }'
```

The certificate lands in the configuration's `registration_cert`, together with the purpose and privacy policy it was requested with:

```json
{
    "registration_cert": {
        "jwt": "eyJ...",
        "purpose": [
            { "lang": "de", "content": "Prüfung Ihrer Vereinsmitgliedschaft" },
            { "lang": "en", "content": "Check your club membership" }
        ],
        "privacy_policy": "https://lindenhof-tennis.example/privacy"
    }
}
```

Because the purpose and privacy policy stay there, asking for a new certificate later needs only the token and the organisation's fields.

Storing the certificate runs the same checks EUDIPLO runs before every request:

- **Same organisation.** The certificate must name the relying party of the access certificate that signs the requests. So request the access certificate first, and make sure the configuration uses that key chain.
- **No overasking.** The certificate must cover every credential and claim in the DCQL query. Asking for more than registered fails; asking for fewer claims is fine. If the query needs more later, remove the certificate's `jwt` when you save the new query, then request a new certificate.
- **Not expired.**

If EUDIPLO can't store a certificate the EUDI Hub issued, it revokes it at the EUDI Hub again, so no stray certificates are left behind.

Some queries can't be registered at all. EUDIPLO refuses them with `400` before it contacts the EUDI Hub: a credential query with several `vct_values`, a format other than `dc+sd-jwt` or `mso_mdoc`, or a claim path with an array index or wildcard.

### The issuer's registration certificate

For an issuer, there is no query to read. EUDIPLO registers the `vct` of every SD-JWT VC credential configuration and the `docType` of every mDOC configuration as a *credential issuance*, requests one certificate for all of them, and checks that it lists every type. In the Web Client that is **Issuer Settings → Registration Certificate → Request from EUDI Hub**; via the API, `POST /api/eudi-hub/registration-certificate/issuer` with the same fields minus the presentation configuration, purpose and privacy policy. EUDIPLO stores the certificate in `registrationCertificate`, turns it on, and publishes it in the credential issuer metadata.

### What EUDIPLO doesn't do for you

- **Create or verify the organisation.** That happens in the portal.
- **Renew certificates.** Without a fresh portal token, EUDIPLO can't reach the EUDI Hub. Request new certificates before the old ones expire, when the DCQL query asks for more than the certificate covers, and after you add a credential type.
- **Revoke replaced certificates.** When a new registration certificate replaces an old one, the old one isn't revoked. Do that in the portal.

The EUDI Hub operations are also marked as drafts in its API description, so details may still change.

## Takeaways

- A self-signed certificate only vouches for itself. Development wallets may accept it; wallets of the German ecosystem accept a verifier only with an access certificate from the EUDI Hub.
- A verifier needs two certificates: an **access certificate** that says who it is, and a **registration certificate** that says what it may ask for and why. An issuer can publish a registration certificate too.
- The organisation registers once in the EUDI Hub portal, then requests certificates, in the sandbox first.
- EUDIPLO requests the access certificate with a CSR, so the private key never leaves it, and adds the issuing CA wallets need.
- It builds the verifier's registration certificate from the DCQL query and checks that it matches the access certificate and covers the query before storing it.
- Certificates aren't renewed automatically. Plan for it.

## Try it yourself

- Cookbook: [Certificates from the EUDI Hub](https://docs.eudiplo.dev/cookbooks/eudi-hub-certificates) walks through all three requests for the cookbook's club
- Reference: [EUDI Hub](https://docs.eudiplo.dev/trust/eudi-hub), with every field, the API calls and the errors
- Reference: [Registration Certificates](https://docs.eudiplo.dev/trust/registration-certificates) and [Request a certificate with a CSR](https://docs.eudiplo.dev/trust/keys-and-certificates#request-a-certificate-with-a-csr)
- Guide: [Wallet and registrar requirements](https://docs.eudiplo.dev/trust/wallet-registrars), which wallets need which certificates
