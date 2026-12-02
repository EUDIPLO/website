---
title: "Diplo found a new sandbox: EUDIPLO on Romania’s RO Wallet portal"
description: The Romanian RO Wallet Sandbox recommends EUDIPLO to organizations that want to issue attestations, and introduces Sandy, a local wallet simulator for testing.
date: 2026-12-02
tags: [ecosystem]
---

<img src="/img/blog/ro-wallet-sandbox.webp" width="1200" height="800" alt="Illustration: Diplo the diplodocus plays in a sandbox next to a phone showing the RO Wallet, with a credential and a check mark passing between them and a Romanian flag in the sand.">

Our diplodocus has found somewhere new to play.

The [Romanian RO Wallet Sandbox](https://sandbox.rowallet.gov.ro/) features EUDIPLO as an open-source solution for organizations exploring electronic attestation issuance. Its [FAQ](https://sandbox.rowallet.gov.ro/faq) explicitly recommends EUDIPLO to issuers who want to get started with the RO Wallet ecosystem.

For us, that is encouraging recognition of what EUDIPLO aims to do: make wallet integration accessible through reusable software, so every organization does not have to implement the same protocols from scratch.

## Wallet-ready public services

For public administrations working to make services wallet-ready on short timelines, EUDIPLO offers a reusable foundation for two practical tasks:

- **Accept EUDI Wallets from across all 27 EU Member States.** Under eIDAS, where Member States require electronic identification and authentication to access an online public-sector service, compliant EUDI Wallets must also be accepted. EUDIPLO provides the protocol integration layer for building that cross-border acceptance into existing services. [See Article 5f(1).](https://eur-lex.europa.eu/eli/reg/2014/910)
- **Issue credentials based on the data sources they already manage.** By connecting their existing registers and backend systems to EUDIPLO, authorities can build issuance flows that let people receive attestations in their wallets. Depending on the authority’s remit, these could cover residence, qualifications or permits. The authority determines what it is entitled to issue and how the underlying data is checked.

Using the same middleware for both tasks can reduce duplicated implementation work and help teams move faster. Authorities retain control over their infrastructure, data and business rules while reusing the wallet protocol implementation. EUDIPLO supports the technical work needed for eIDAS compliance; each deployment still needs the applicable trust, security and operational arrangements.

## Meet Sandy

The portal also introduces **Sandy**, a testing tool worth a closer look.

Sandy runs locally in your browser and simulates wallet responses, allowing organizations to explore integration scenarios without installing a mobile wallet app. It includes a generic Romanian Person Identification Data (PID) credential for testing.

On the presentation side, Sandy checks OpenID4VP requests, including required fields and the structure of Digital Credentials Query Language (DCQL) queries. The website also describes error scenarios such as expired credentials, invalid signatures, missing attributes and mismatched nonces. The supplied documentation specifies which combinations are supported.

That last part matters. Getting a successful response is a useful first step. Finding out how your service behaves when something goes wrong is where integration testing becomes particularly valuable.

Imagine an onboarding service requesting selected identity attributes from a wallet. Testing should help the team understand whether its request works, whether it processes the response correctly, and whether it handles missing or invalid information sensibly. A local simulator gives developers a practical place to work through those questions.

## Where EUDIPLO fits

EUDIPLO’s mention on the portal focuses on the other side of the interaction: **issuing attestations**.

The site points issuers towards EUDIPLO to explore that process through an existing open-source implementation. This fits our approach: organizations connect their applications through EUDIPLO’s APIs, while the middleware handles the wallet protocols. EUDIPLO supports both issuance and presentation flows and can run in an organization’s own infrastructure.

We see real value in national wallet initiatives helping developers discover reusable tools. Every integration will have its own business rules, data sources and operational requirements. Much of the underlying protocol work, however, is shared. Maintaining that work together gives organizations a common starting point and somewhere to contribute fixes when testing reveals a problem.

A sandbox also creates opportunities for useful feedback. Concrete requests, reproducible errors and documented configuration issues help maintainers improve software and documentation. We welcome those contributions to EUDIPLO as teams explore their wallet integrations.

## Getting access

To try Sandy, the portal accepts access requests from legal entities in Romania and other European countries, including relying parties and technical integrators. Applicants confirm their email address, and the Ministry of Internal Affairs team reviews the request. Approved applicants receive access to the local package and technical documentation.

Successful sandbox testing helps assess the scenarios exercised; production access and certification remain separate steps.

You can [request access to the Romanian sandbox](https://sandbox.rowallet.gov.ro/signup) or explore the [EUDIPLO cookbooks](https://docs.eudiplo.dev/cookbooks) to start working with issuance and presentation flows.

Thank you to the RO Wallet team for pointing attestation issuers towards EUDIPLO and giving developers a place to experiment.

*Diplo takes sandbox testing literally. We are still working on keeping the sand out of the API.*
