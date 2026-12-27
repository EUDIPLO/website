---
title: "Standard-compliant isn't the same as compatible: testing against real wallets"
description: Specs leave options open, profiles narrow them, and each wallet implements its own subset. Why two compliant products can still fail together, and how EUDIPLO tests for it.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, interoperability, testing]
image:
  src: wallet-compatibility.webp
  alt: "Illustration: A server connected by test wires to three different phones showing a credential; two get a green check mark and one gets a red cross."
draft: true
---

Two people both speak English. One learned it in Glasgow, the other from a 1990s textbook. They follow the same grammar, and they still spend the first ten minutes saying "sorry, what?".

Wallets and the services they talk to have the same problem. Northwind Fitness sets up a verifier that follows OpenID for Verifiable Presentations (OID4VP) to the letter. A member opens their wallet, which also follows OID4VP, scans the QR code and gets: "No matching credential". Both sides are standard-compliant. They still don't work together.

This post explains why that happens, why "just follow the spec" doesn't fix it, and how EUDIPLO tests against the standard *and* against real wallets.

## The problem: a standard is a menu, not a recipe

A protocol specification has to serve many use cases. So it offers options:

- **MUST** parts that everyone implements,
- **MAY** and **SHOULD** parts that a product can pick or leave out,
- extension points where a later document adds the details.

OID4VP, for example, lets a verifier identify itself in several ways (*client identifier prefixes*), receive the wallet's answer in different *response modes* and filter credentials by issuer with an optional `trusted_authorities` field. Each option is valid. A wallet that supports a different set of options than the verifier is still compliant. The two just don't meet.

Profiles help. The [OpenID4VC High Assurance Interoperability Profile](https://openid.net/specs/openid4vc-high-assurance-interoperability-profile-1_0.html) (HAIP) takes the menu and fixes many choices: which signature algorithm every wallet must support, that an SD-JWT VC carries its issuer's certificate chain, that signed issuer metadata must not use a self-signed certificate. The EUDI Wallet ecosystem builds on that.

But a profile only narrows the menu. Every product still implements its own subset, and it does so at a certain moment in time.

[![A funnel. At the top, the specification offers eight options, A to H. The HAIP profile narrows them to five: A, C, D, F and G. Below, two products each implement part of the profile: Wallet A supports A, C, D and F; a verifier supports A, D, F and G. The overlap is A, D and F. If the verifier needs G, the two fail, even though both are compliant.](/blog/wallet-compatibility/1-menu-and-subset.svg)](/blog/wallet-compatibility/1-menu-and-subset.svg)

## The second problem: everything moves at once

Several of the documents in this space are still drafts or were final only recently. SD-JWT VC, the Token Status List and attestation-based client authentication went into products as IETF drafts. OID4VCI and OID4VP reached 1.0, after many drafts that wallets implemented along the way.

Issuers, verifiers and wallets update at different speeds. A wallet build from spring may follow an older draft than a verifier released in autumn. Neither is wrong for its date. They are wrong for each other.

EUDIPLO's own upgrade notes show what this looks like. Two examples from the 9.x to 10.0 upgrade:

- A ready deferred credential was returned as `{"credential": "…"}` in 9.x. 10.0 returns `{"credentials": [{"credential": "…"}]}`, the format of OID4VCI 1.0, because "OpenID4VCI 1.0 wallets do not read" the old one.
- In OID4VP requests, `vp_formats_supported.mso_mdoc` used an `alg` member that OID4VP does not define. 10.0 replaced it with the members OID4VP 1.0 defines. A wallet that relied on the old `alg` member no longer finds it.

Each change moves EUDIPLO closer to the final spec. Each one also breaks a wallet that has not moved yet.

[![Two timelines, issuer and wallet. The issuer moves from EUDIPLO 9.x, which answers a deferred credential with a single "credential" field, to 10.0, which answers with a "credentials" list as OID4VCI 1.0 defines. A wallet build that still reads the old field stops working at the issuer upgrade; a newer wallet build that follows OID4VCI 1.0 works again. Between the two releases, both sides follow a version of the standard, but not the same one.](/blog/wallet-compatibility/2-version-drift.svg)](/blog/wallet-compatibility/2-version-drift.svg)

## Why the obvious answers fall short

**"Follow the spec exactly."** Necessary, but not enough. The spec allows the options that cause the mismatch, and it says nothing about which draft the other side is on.

**"Get certified and be done."** Conformance tests check one product against the spec, alone. They can't check what another product does with the options it chose. A wallet and a verifier can both pass and still pick different options.

**"Test with one wallet."** Quick, and it finds real problems. But a self-signed certificate that one wallet accepts says nothing about the next one. EUDIPLO's docs put it bluntly: one wallet accepting it "is not evidence that another wallet accepts it".

**"Add a special case for every wallet."** It works on the day you write it. A year later nobody knows which workaround is still needed, and some of them weaken security.

What works is a combination: test against the spec automatically, test against real wallets and publish what you find, and keep the few switches for lagging wallets small, documented and safe.

## Three layers: suite, wallets, switches

[![Three layers stacked. Bottom, run on every pull request: the OpenID Foundation conformance suite tests EUDIPLO's OID4VCI issuer and OID4VP verifier against the specification. Middle, run with real wallets: Wallet QA and manual tests record which wallet build worked with which feature, and publish the results. Top, set by the operator: a few documented switches for wallets that lag behind, such as VP_REMOVE_TA, which changes what is sent, not what is checked.](/blog/wallet-compatibility/3-three-layers.svg)](/blog/wallet-compatibility/3-three-layers.svg)

### Layer 1: the conformance suite on every pull request

The [OpenID Foundation conformance suite](https://openid.net/certification/about-conformance-suite/) is a test server that plays the other side of the protocol. For an issuer it acts as a wallet, for a verifier it presents credentials. Its test plans check the product against the specification, step by step.

EUDIPLO runs its OID4VCI issuer and OID4VP verifier test plans against itself in CI, on pull requests and in the merge queue. No hosted suite is needed: the tests start the suite in containers next to the backend. Contributors can run the same thing locally, with Docker and the hosts entry from the [testing guide](https://docs.eudiplo.dev/contributing/testing):

```bash
pnpm --filter @eudiplo/backend test:oidf
```

This catches regressions against the spec before a change is merged. It is the reason the compatibility page can say that a wallet that passes the same suite "should work without wallet-specific configuration".

### Layer 2: real wallets, with published results

The suite can't tell you how a particular wallet build behaves. So EUDIPLO tests with wallets too, in two ways.

**Wallet QA** is a hosted EUDIPLO instance at [conformance.eudiplo.dev](https://conformance.eudiplo.dev). A wallet developer trusts its test root in their build, runs a catalog of issuance, presentation and rejection tests, and presses **Publish results**. The verdict comes from EUDIPLO's own session evidence, not from someone's impression. The results are public, with a JSON feed, and each entry names one wallet build and the date of each test. They are explicitly not a certification. A pass that rests on the tester's answers instead of protocol evidence is marked as tester-attested.

**Manual tests** cover what Wallet QA can't: store builds of a wallet, which don't trust the Wallet QA test root. They run against an ordinary EUDIPLO with certificates the wallet already accepts. The results go into a table in the docs, per wallet: the exact version tested, the date, which features worked, and notes.

Those notes are where the real-world mismatches show up. A few, as the docs record them:

- One wallet "requires wallet attestation".
- One wallet needs the status list and the credential signed with the same certificate, and "cannot yet handle differing `trusted_authorities` in a DCQL query; such queries result in no match".
- One reference wallet's certificates "carry a malformed `issuerAltName` extension". EUDIPLO parses them with a tolerant X.509 extension parser, and the issue was reported upstream.

Notice the pattern. Each note names a version and a date. A mismatch is a fact about one build at one time, and it may be gone in the next release. That is why the docs record versions instead of saying "works with wallet X".

The feature table also separates three states that are easy to mix up: ✅ works, — not yet tested with EUDIPLO, and n/a, which means the wallet does not support the feature at all. "Not tested" is not the same as "broken".

### Layer 3: switches for wallets that lag behind

Sometimes the right fix is in the wallet, but your users need it to work today. For a few known cases EUDIPLO has a documented switch. The important rule: a switch changes what EUDIPLO *sends* or *accepts in form*. With one exception, which we get to below, it does not turn off a check.

The clearest example is `trusted_authorities`. In a DCQL query, it tells the wallet which issuers the verifier accepts, so the wallet can offer only matching credentials. EUDIPLO turns a trust list reference into the key identifiers (`aki` values) of the listed issuer certificates. Wallets that support the field filter by them. Wallets that don't handle it yet may find no match at all.

For those wallets there is one environment variable:

```bash
VP_REMOVE_TA=true
```

EUDIPLO then leaves `trusted_authorities` out of every request it sends to wallets, but "still verifies against the configured lists". The wallet sees a simpler request and offers its credentials. EUDIPLO checks the issuer on its side, as before, and rejects a credential from an issuer that isn't on the list.

[![Two rows. Top, default: EUDIPLO sends a request with trusted_authorities as aki values; a wallet that can't handle the field answers "no matching credential", and the session fails before anything is checked. Bottom, with VP_REMOVE_TA=true: EUDIPLO sends the request without trusted_authorities; the wallet offers its credentials; EUDIPLO checks the issuer against the trust list as before, accepts a credential from a listed issuer and rejects one from an unlisted issuer.](/blog/wallet-compatibility/4-remove-trusted-authorities.svg)](/blog/wallet-compatibility/4-remove-trusted-authorities.svg)

Compare that with switching trust off. `allowUntrustedIssuers` on a presentation configuration accepts any issuer with a valid signature. The docs mark it for development and interoperability tests only. `VP_REMOVE_TA` costs you the wallet-side filter, nothing more. The trust model is explained in [Trust, explained](/blog/trust-explained/).

A few other settings in the docs exist for the same reason:

| Setting | For wallets that… |
| --- | --- |
| `clientIdScheme: "x509_san_dns"` on a presentation request | only accept DNS-based client identifiers; the default is `x509_hash` |
| `ISSUER_MULTI_CONSUMPTION=true` | load the credential offer twice; by default an offer can be resolved once |
| `dPopRequired: false` in the issuance configuration (default `true`) | don't send DPoP proofs yet; the compatibility guide suggests leaving DPoP off for the first test of a new wallet |
| `signedMetadata.keyChainId` | follow HAIP and reject signed issuer metadata with a self-signed certificate |

DPoP is the exception. It ties an access token to the wallet's key, so without it, anyone who steals the token can use it until it expires. Turn it off for tests, not as a habit.

The last row isn't a workaround: a CA-issued certificate is what HAIP asks for, so keep it. Treat the others as temporary notes in your configuration, with the wallet version that needed them. When the wallet catches up, remove them.

## Testing a new wallet yourself

The compatibility page has a short procedure for a wallet that isn't listed yet. In short:

1. Run EUDIPLO on a public HTTPS URL (a phone can't reach `localhost`).
2. Start with a known-good configuration: a credential template, signing keys and certificates the wallet accepts. Which certificates that are depends on the wallet; the [wallet and registrar requirements](https://docs.eudiplo.dev/trust/wallet-registrars) list the paths.
3. Test issuance with the pre-authorized code flow, then the authorization code flow if the wallet supports it. Check that a used or expired offer is rejected.
4. Test presentation cross-device and same-device. Then request fewer claims to check selective disclosure.
5. Write down the wallet name and exact version, device and OS, what passed and failed, and every setting you had to change.

Step 5 is the one people skip, and the one that makes the result useful for the next person. A result without a version number is a rumour.

## Takeaways

- A specification offers options. Two products can both comply and still pick options that don't meet.
- Profiles like HAIP narrow the options, but each product still implements a subset, at its own version.
- Specs, wallets and services change at different speeds, so compatibility is a fact about two builds at one time.
- EUDIPLO tests against the OpenID Foundation conformance suite on every pull request, and against real wallets with published, dated results.
- For wallets that lag behind, a few documented switches help. `VP_REMOVE_TA`, for example, changes what EUDIPLO sends without turning off its checks.
- When something doesn't work, record the versions and report it. The fix often belongs in the other product.

## Try it yourself

- Reference: [Wallet compatibility](https://docs.eudiplo.dev/reference/wallet-compatibility): tested wallets, the feature matrix, and how to test a new one
- Reference: [Supported protocols](https://docs.eudiplo.dev/reference/protocols): every standard and option EUDIPLO implements
- Guide: [Wallet and registrar requirements](https://docs.eudiplo.dev/trust/wallet-registrars): which certificates a wallet accepts
- Cookbook: [Accept only trusted issuers](https://docs.eudiplo.dev/cookbooks/trusted-issuers): see `trusted_authorities` and `VP_REMOVE_TA` in action
- Results: [Wallet QA](https://conformance.eudiplo.dev/results)
