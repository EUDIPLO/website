---
title: "How a request reaches the wallet: QR codes, deep links and the Digital Credentials API"
description: A website wants data from a wallet on the same phone or on another device. How QR codes, deep links and the browser's Digital Credentials API carry the request, and how EUDIPLO creates each one.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, openid4vp, digital-credentials-api]
image:
  src: presentation-requests.webp
  alt: "Illustration: A laptop displays a QR code, a dashed arrow carries the request to a phone showing a credential and a green confirm button, and a yellow chain link sits beside the phone. Diplo watches from the left."
draft: true
---

The Riverside Theatre gives members of its friends' club a discount. Its ticket shop wants to see the membership credential in the visitor's wallet before it shows the lower price.

One visitor books on a laptop. The wallet is on their phone, on the other side of the desk. Another visitor books on the phone itself, in the same place as the wallet. In both cases the shop has to get a question to the wallet: "please show me a valid membership, and only the member number". And the answer has to come back to the right browser.

That sounds simple. It isn't, because a website cannot talk to an app directly. In this post we look at the two classic ways to bridge that gap, QR codes and deep links, at what can go wrong with them, and at why browsers are adding the **Digital Credentials API**. At the end we show how EUDIPLO creates a request for each of these paths.

## The problem: a website can't reach into an app

The wallet is an app. The shop is a website, running in a browser on a laptop or a phone. Neither can call the other: a website has no way to find "the wallet" on a device, and the wallet doesn't know which page the user has open.

So the request has to travel through something both sides understand. There are two everyday situations:

- **Cross-device:** the page runs on one device, the wallet on another. The usual bridge is a **QR code** on the screen that the phone scans.
- **Same-device:** the page and the wallet run on the same phone. The usual bridge is a **link** that the phone's operating system opens in the wallet app, and a second link that brings the user back to the page afterwards.

[![Two situations. Cross-device: the shop page on a laptop shows a QR code, the phone wallet scans it and sends its answer to the verifier; the laptop page learns the result from the shop's backend. Same-device: the shop page on the phone opens an openid4vp:// link, the operating system starts the wallet, and after the answer the wallet sends the browser back to the shop page.](/blog/presentation-requests/1-two-situations.svg)](/blog/presentation-requests/1-two-situations.svg)

The protocol behind both is **OpenID for Verifiable Presentations** (OpenID4VP). The QR code and the link carry the same thing: a short URL that starts with `openid4vp://`.

## What the link carries: a pointer, not the request

You could put the whole request into the QR code: which credential, which claims, where to send the answer. But a full request is a few kilobytes, and QR codes get hard to scan long before that. So the link only carries a pointer:

```text
openid4vp://?client_id=x509_hash%3A...&request_uri=https%3A%2F%2Feudiplo.example.com%2Fpresentations%2F<walletNonce>%2Foid4vp%2Frequest&request_uri_method=get
```

- `client_id` says who is asking.
- `request_uri` says where the wallet downloads the actual request.

The wallet follows `request_uri` and receives the **request object**: a signed JWT with the full question.

[![The openid4vp:// link holds only client_id and request_uri. The wallet downloads the request object from request_uri. Its header carries the verifier's access certificate; its body holds the DCQL query, a fresh nonce, the response_uri and a one-time encryption key. The whole object is signed.](/blog/presentation-requests/2-link-and-request.svg)](/blog/presentation-requests/2-link-and-request.svg)

The request object holds:

- the **query**: which credential and which claims (in DCQL),
- a **nonce**, a random value the wallet must sign into its answer, so an answer captured elsewhere can't be replayed here,
- the **`response_uri`**: where the wallet sends its answer,
- a **public key**, fresh for this request, so the wallet can encrypt its answer for this verifier only,
- and, in the header, the **access certificate** of the verifier, which signs the whole object.

The signature matters, because the link travels through channels nobody controls: a screen anyone can photograph, a link any app can receive. Whoever passes the link along can't change the question, the answer address or the encryption key without breaking the signature. And the wallet can show the user who is really asking, based on a certificate the ecosystem trusts. [Trust, explained](/blog/trust-explained/) covers that certificate, and the registration certificate that says what the verifier may ask for.

## Two weak spots

Signed requests protect the content of the request. They can't protect the way it is delivered. Both bridges have a gap.

### Any app can claim `openid4vp://`

On a phone, a link like `openid4vp://...` is a **custom URL scheme**. Apps tell the operating system which schemes they handle, and nobody checks who registers which scheme. A real wallet can claim `openid4vp://`. So can a fake wallet, or any other app.

[![The shop page opens an openid4vp:// link. Three installed apps have registered the scheme: the real wallet, a fake wallet that copies its look, and an unrelated app. The operating system picks one or asks the user; the shop cannot choose.](/blog/presentation-requests/3-scheme-claimed.svg)](/blog/presentation-requests/3-scheme-claimed.svg)

When several apps claim the scheme, the operating system picks one or asks the user. The website has no say. A fake wallet that looks like the real one could ask for the user's PIN, or simply show the request and never answer.

The signed request still helps: the fake app can't change where an answer goes, and it can't read an answer encrypted for the verifier. But it can still trick the person in front of the phone.

### The wallet can't see who shows the QR code

In the cross-device flow, the wallet only sees a QR code. It has no idea on which website, or on whose screen, that code is shown.

[![A fraudster starts a real request at the theatre shop and copies the QR code onto a page of their own. The victim scans it with the real wallet and approves a request that is correctly signed by the theatre. The answer goes to the theatre, and the fraudster's browser session at the theatre gets the result.](/blog/presentation-requests/4-qr-relay.svg)](/blog/presentation-requests/4-qr-relay.svg)

That opens a relay trick. A fraudster starts a real request at the theatre shop, copies the QR code onto a page of their own, maybe with a "scan to win a free ticket" banner, and waits. The victim scans it. Their wallet shows a correctly signed request from the Riverside Theatre and the victim approves. The answer goes to the theatre, but it lands in the fraudster's session.

The request was genuine. What was missing is the link between the request and the page where the user actually saw it.

For the **same-device** flow, OpenID4VP has an answer: after the presentation, the wallet sends the browser back to the shop with a one-time **`response_code`**, and the shop only accepts the result in the browser that brings that code. A fraudster who sends a victim their link never sees the code, because the code ends up in the victim's browser. A QR code shown on a laptop has no such return path.

## The idea: let the browser carry the request

The browser is the one party that knows both sides. It knows exactly which website is asking, because it loaded the page. And it can talk to the operating system's wallet support, instead of throwing a link into the void.

The **Digital Credentials API** (DC API) gives websites that channel. It is a browser API, specified at the W3C. A page calls it like this:

```javascript
const credential = await navigator.credentials.get({
    mediation: "required",
    digital: {
        requests: [{ protocol: "openid4vp-v1-signed", data: { request: requestObject } }],
    },
});
```

[![Sequence: the shop page passes the signed request to the browser; the browser hands it, together with the page's origin https://shop.example.com, to the operating system, which shows the user the wallets that can answer; the wallet compares the origin with expected_origins in the signed request and returns an encrypted answer; the page posts it unchanged to the verifier.](/blog/presentation-requests/5-dc-api.svg)](/blog/presentation-requests/5-dc-api.svg)

What changes compared to a link:

- **The browser chooses the wallet together with the operating system,** not "whoever claimed a scheme". The user picks from the wallets that can actually answer the request.
- **The wallet learns the real origin.** The browser tells the wallet which website made the call, for example `https://shop.example.com`. The website can't fake that value.
- **The request names the origin it is meant for.** The verifier puts the allowed origin into the signed request (`expected_origins`). The wallet compares both and refuses a request that a different page passes on. A copied request is useless on the fraudster's site.
- **The answer comes back to the page that asked,** encrypted for the verifier. The page passes it on unchanged; it can't read it.
- **No link to lose on the way.** The user stays on the page. If the wallet is on another device, the browser and the operating system make the connection, and the page doesn't have to build a QR code of its own.

The DC API is new, and not every browser supports the same protocols yet. Safari on iOS and macOS, for example, speaks the ISO 18013-7 protocol `org-iso-mdoc`, which carries mDOC credentials such as the mobile driving licence. So QR codes and links stay around as a fallback for a while.

## Requests in EUDIPLO

In EUDIPLO you describe *what* to ask for once, in a **presentation configuration**: the DCQL query, the trusted issuers, the request lifetime, an optional redirect. Then you create one request per verification with `POST /api/verifier/offer`. Its `response_type` decides *how* the request reaches the wallet.

[![One call, POST /api/verifier/offer, three kinds of answer. response_type uri returns uri for the same-device link and crossDeviceUri for the QR code. dc-api returns a session whose signed requestObject the page passes to navigator.credentials.get. iso-18013-7 returns device_request and encryption_info for the org-iso-mdoc protocol. The dc-api and iso-18013-7 requests need an expected_origin from the configuration's allowedOrigins.](/blog/presentation-requests/6-eudiplo-flows.svg)](/blog/presentation-requests/6-eudiplo-flows.svg)

### QR code and same-device link

A request for both classic flows only names the type and the configuration:

```json
{
    "response_type": "uri",
    "requestId": "membership-check"
}
```

The answer gives you both links, and a session ID for your backend:

```json
{
    "uri": "openid4vp://?client_id=x509_hash%3A...&request_uri=...%2Frequest&request_uri_method=get",
    "crossDeviceUri": "openid4vp://?client_id=x509_hash%3A...&request_uri=...%2Frequest%2Fno-redirect&request_uri_method=get",
    "session": "3f0c1d9e-4c1b-4f63-9a59-2f4f0b6a2c11"
}
```

- **On a laptop,** show `crossDeviceUri` as a QR code. The wallet fetches the request from a URL ending in `/request/no-redirect`, so it never opens the shop's page on the phone. Your backend learns the result by webhook, server-sent events or polling.
- **On the phone,** open `uri`. Set a `redirectUri` in the configuration or the request, for example `https://shop.example.com/verified?session={sessionId}`. After the presentation, the wallet sends the browser there, with a one-time `response_code` added.

Before you trust the result in that browser, your backend reads the session with `GET /api/session/{id}`, using the session ID it stored for this browser, and checks that `status` is `completed` and that `responseCode` equals the `response_code` from the URL. That is the same-device protection described above, and it only works if you actually do the comparison.

EUDIPLO also keeps the session ID out of everything the wallet sees. The links carry a separate random **`walletNonce`**, because a QR code can be read by anyone near the screen. Whoever has the session ID can read the result; whoever saw the QR code can't.

Every request is signed with the tenant's access key, and EUDIPLO derives the `client_id` from its certificate: `x509_hash` by default, or `x509_san_dns` if you ask for it with `clientIdScheme`. A third option, `openid_federation`, uses the tenant's OpenID Federation entity ID instead. Each request expires after the configuration's `lifeTime` (300 seconds by default) and can be answered only once.

### Digital Credentials API

For the DC API, your backend creates the request with the origin of the page that will call the wallet:

```json
{
    "response_type": "dc-api",
    "requestId": "membership-check",
    "expected_origin": "https://shop.example.com"
}
```

EUDIPLO puts that origin into `expected_origins` of the signed request object, and sets the response mode to `dc_api.jwt`, so the wallet encrypts its answer for EUDIPLO. Your backend reads the request object from `GET /api/session/{session}` (field `requestObject`), hands it to the page, and the page calls `navigator.credentials.get()` as shown above. The page then posts the wallet's answer unchanged to the `response_uri` of the request object. EUDIPLO verifies it, and your backend receives the result as in the other flows.

`response_type: "iso-18013-7"` works the same way for the `org-iso-mdoc` protocol, for browsers such as Safari. It requests mDOC credentials only, and returns the `device_request` and `encryption_info` that the page passes to the browser. One difference matters: EUDIPLO doesn't reject missing claims or check `values` constraints in this flow, so your backend has to check the returned claims itself.

### Don't let anyone pick the origin

The origin is the whole point of the DC API, so where it comes from matters.

Take `expected_origin` from your own configuration, never from the browser request your backend received. If your backend copied the `Origin` header of an incoming call, any website could get your verifier to sign requests for itself. EUDIPLO doesn't look at the `Origin` or `Host` header of the request call either (since 10.0).

To limit which origins can be named at all, set `allowedOrigins` on the presentation configuration:

```json
{
    "allowedOrigins": ["https://shop.example.com"]
}
```

With the list, EUDIPLO creates `dc-api` and `iso-18013-7` requests only for these origins and answers `400` for any other. With exactly one listed origin, a request may leave out `expected_origin` and gets that one. Classic `uri` requests don't use the list.

Set it whenever callers you don't fully control can create requests. The SDK function `verifyWithDcApi()` of `@eudiplo/sdk-core`, for example, runs entirely in the browser and needs the API client's secret there. That is fine for a demo. In production, create the request on your backend, and set `allowedOrigins` on every configuration a browser-side client may use, because anyone who copies its secret can create requests.

## Takeaways

- A website can't call a wallet app directly, so the request needs a carrier: a QR code across devices, a link on the same device, or the browser's Digital Credentials API.
- QR codes and links carry only a pointer; the wallet downloads a signed request that the verifier's access certificate vouches for.
- A custom URL scheme like `openid4vp://` can be claimed by any app, and a QR code can be copied onto any page. Signing protects the request, not the way it is delivered.
- On the same device, the one-time `response_code` ties the result to the browser the wallet returned to. Your backend has to check it.
- The DC API lets the browser deliver the request and tell the wallet the real origin, which the wallet compares with `expected_origins` in the signed request.
- In EUDIPLO, one call creates every variant: `uri` for QR code and link, `dc-api` and `iso-18013-7` for the browser, with `allowedOrigins` limiting which pages can use the browser path.

## Try it yourself

- Cookbook: [Verify the membership credential](https://docs.eudiplo.dev/cookbooks/first-presentation)
- Reference: [Create presentation requests](https://docs.eudiplo.dev/presentation/requests)
- Reference: [Receive results, including the same-device redirect](https://docs.eudiplo.dev/presentation/receive-results)
- Background: [Session binding and the `walletNonce`](https://docs.eudiplo.dev/concepts/sessions#session-binding-oid4vp-133)
- Specifications: [OpenID for Verifiable Presentations 1.0](https://openid.net/specs/openid-4-verifiable-presentations-1_0.html) and the [W3C Digital Credentials API](https://www.w3.org/TR/digital-credentials/)
