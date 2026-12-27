---
title: "Where the data in a credential comes from: claims and attribute providers"
description: The issuer service signs credentials, but the data lives in your CRM, HR system or registry. How EUDIPLO gets it there, and why asking your backend at the last moment is often best.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, issuance, attribute-provider]
image:
  src: attribute-providers.webp
  alt: "Illustration: A database sends a dashed arrow to a credential card and fills its last empty field, while Diplo watches from the right."
draft: true
---

Picture a climbing club, let's call it Lakeside Climbing, that wants to give its members a digital membership card in their EUDI Wallet. The card should show the member's name, member number and plan. The club already has all of that. It lives in the member database that the front desk uses every day.

Then the club sets up an issuer service such as EUDIPLO. The issuer can sign credentials, publish metadata and talk to wallets. What it doesn't have is a single member. So before the first card goes out, someone has to answer a question that sounds boring and turns out to matter a lot: **where do the values in the credential come from?**

This post looks at that question for readers who haven't thought about it yet. We go through the obvious answers, why they fall short, and how EUDIPLO lets you fetch the data from your own backend at the moment the wallet asks for it.

## The problem: the issuer signs, but it doesn't own the data

A credential is a set of **claims**: name, member number, plan, date of birth, and so on. The issuer signs those claims and hands them to the wallet. After that, they can't change. Whatever was in the claims at signing time is what every verifier will see for the life of the credential.

The data itself lives somewhere else:

- members and plans in a CRM or club software,
- employees and departments in an HR system,
- diplomas in a university's student register,
- vehicle or company data in a public registry.

These systems are the **source of truth**. They have their own access rules, their own update processes and their own people who keep them right. The issuer service is a newcomer that needs a few fields from them, once per credential, at the right moment.

[![On the left, three systems hold the data: a CRM with members and plans, an HR system with employees, and a public registry. In the middle, the issuer service can sign credentials but holds no member data. On the right, a wallet waits for a credential whose name, member number and plan are still empty. The question: who fills in the blanks, and when?](/blog/attribute-providers/1-the-problem.svg)](/blog/attribute-providers/1-the-problem.svg)

## Three obvious answers, and why they fall short

**A. Put the values into the issuer's configuration.** Every credential configuration can have default values. That's perfect for a demo, or for a credential that is the same for everyone ("visitor pass, valid for this event"). It doesn't work for a membership card: every member has a different name.

**B. Copy the data into the issuer.** Sync the member database into the issuer service every night, and let it read from its copy. Now you run a second database of personal data, with its own backups, access rights and deletion duties. And the copy is always a little behind: a member who changed their plan this afternoon gets yesterday's plan on their card.

**C. Send the values along when you create the offer.** Your backend knows the member, so it creates the credential offer and puts the claims right into it. This works well, and EUDIPLO supports it. But the values are fixed at the moment the offer is created, not at the moment the credential is signed. In between, the offer sits in an email or on a screen, sometimes for hours, and the values sit in the issuer's session, waiting. If the source changes in the meantime, the credential carries the old data.

What we want is the data from the source of truth, as it is when the credential is signed, without keeping a copy around.

## The idea: ask your backend at the last moment

Instead of pushing data to the issuer early, let the issuer **pull** it late. When a wallet actually requests the credential, the issuer calls an endpoint in your backend, says "the person behind this session wants a membership card", and gets the claims back. It validates them, signs them and hands them to the wallet. In EUDIPLO, that endpoint is called an **attribute provider**.

[![A timeline with three moments. When the configuration is saved, static defaults are fixed: the same values for everyone. When the offer is created, inline offer claims are fixed: the values of that moment, stored until the wallet comes. When the wallet requests the credential, an attribute provider is asked: the values of right now, straight from the source.](/blog/attribute-providers/2-three-moments.svg)](/blog/attribute-providers/2-three-moments.svg)

Fetching late has three advantages:

- **Fresh data.** The values are read from the source of truth seconds before signing. A plan changed this afternoon is on the card this evening.
- **Less data lying around.** The offer carries no claim values, so none of them wait in the issuer while the offer sits in an inbox. There is no copy to sync, back up or delete.
- **Data that depends on who shows up.** With the pre-authorized flow, your backend has to know the person before it creates the offer. With a login or a wallet presentation in front of the issuance, you only learn who it is during the flow. A provider gets told who authenticated and can look them up then.

There is a price. Your endpoint is now in the path of every credential request. If it's down or slow, the wallet doesn't get its credential. We'll come back to that.

## How it works in EUDIPLO

### Three claim sources, one wins

In the simple case, EUDIPLO knows three sources of claim values, and for each credential in an offer it uses **exactly one**, the first that applies:

1. **Offer claims** (`credentialClaims` in the offer request): values given inline, a reference to an attribute provider, or a one-off webhook.
2. **The configuration's attribute provider** (`attributeProviderId` of the credential configuration).
3. **Static defaults** (`defaultValue` of each field in the configuration).

[![A decision path for each credential in an offer. Does the offer set credentialClaims for it? If yes, use them: inline values, an attribute provider or a webhook. If not, does the credential configuration have an attributeProviderId? If yes, call that provider. If not, use the static defaultValue of each field. Two rules below: sources are never merged, and a provider that answers without claims fails the request instead of falling back to the defaults.](/blog/attribute-providers/3-priority.svg)](/blog/attribute-providers/3-priority.svg)

Two rules here surprise people:

- **Sources are not merged.** If a provider answers, its claims replace all static defaults. So the provider returns every claim of the credential, including fixed ones such as the issuing country.
- **No silent fallback.** A provider that answers without claims for the credential fails the request. EUDIPLO doesn't quietly issue the defaults instead, which is the behaviour you want when the defaults are placeholder values.

If one credential needs data from several systems, there is another way: [claim source rules](https://docs.eudiplo.dev/issuance/authentic-sources) (`claimSources`) replace `attributeProviderId` and name the permitted sources claim by claim. They have their own rules for missing values. This post sticks to the simple case, one source for the whole credential.

Whatever the source, EUDIPLO validates the claims against the `fields` of the credential configuration right before signing. A missing mandatory claim, a wrong type or a claim that isn't defined stops the issuance, and the wallet gets an error that names the path but never the value.

### Inline claims: when your backend already knows

If your backend has the values in hand when it creates the offer, give them inline:

```bash
curl -X POST "$EUDIPLO_URL/api/issuer/offer" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "response_type": "uri",
    "flow": "pre_authorized_code",
    "credentialConfigurationIds": ["membership"],
    "credentialClaims": {
      "membership": { "type": "inline", "claims": { "name": "Max", "member_id": "M-001", "plan": "premium" } }
    },
    "offerLifetimeSeconds": 600
  }'
```

Inline claims are checked against the configuration when the offer is created; invalid ones answer `409` right away. EUDIPLO keeps them encrypted in the session (`credentialPayload`) until the session's claim retention period ends, 24 hours by default. A short `offerLifetimeSeconds` keeps the gap between "values fixed" and "credential signed" small.

### An attribute provider: when EUDIPLO should ask

An attribute provider is an HTTPS endpoint in your backend. EUDIPLO calls it with `POST` when the wallet requests the credential, once per credential request.

[![A sequence between your backend, EUDIPLO and the wallet. 1: your backend creates an offer with no claims in it and gets back the offer URI and a session ID. 2: it shows the offer to the user as a QR code or link. 3: the wallet redeems the offer and requests the credential. 4: EUDIPLO posts the session, the credential configuration ID and the identity to your endpoint. 5: your backend looks up the source of truth and answers with the claims and the session. 6: EUDIPLO validates the claims against the fields and signs. 7: the wallet receives the credential.](/blog/attribute-providers/4-provider-flow.svg)](/blog/attribute-providers/4-provider-flow.svg)

**1. Implement the endpoint.** The request tells you which session it is, which credential the wallet wants, and who is behind the wallet's access token:

```json
{
    "session": "a6318799-dff4-4b60-9d1d-58703611bd23",
    "reference": "order-4711",
    "credential_configuration_id": "membership",
    "identity": {
        "iss": "https://keycloak.example.com/realms/eudiplo",
        "sub": "f3b1c2d4-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
        "token_claims": { "preferred_username": "max" }
    }
}
```

What `identity` contains depends on the flow. With the pre-authorized code flow, `sub` is the session ID, so `reference`, your own ID that you set on the offer, is the easiest way to find the member. Keep it opaque, like an order or case number: EUDIPLO stores the reference in plain text. With an external authorization server or a login through your own OpenID provider, `iss` and `sub` name the user who logged in. If the wallet presented a credential first, for example its PID, the request also carries the verified presented claims in `credentials`, so you can build the new credential from them.

Answer with the claims under the credential configuration ID, and echo the session:

```json
{
    "session": "a6318799-dff4-4b60-9d1d-58703611bd23",
    "membership": { "name": "Max", "member_id": "M-001", "plan": "premium" }
}
```

A small Express handler does the job:

```ts
app.post("/claims", (req, res) => {
    const { session, credential_configuration_id, identity } = req.body;
    const member = members.findBySubject(identity.iss, identity.sub);
    if (!member) return res.status(404).end(); // fails the credential request
    res.json({
        session,
        [credential_configuration_id]: { name: member.name, member_id: member.id, plan: member.plan },
    });
});
```

Returning `session` is what ties the answer to the request. EUDIPLO refuses an answer that names another session, so a response meant for one person's issuance can't end up in someone else's.

**2. Register it.** An attribute provider is a resource of your tenant, with a URL and authentication:

```bash
curl -X POST "$EUDIPLO_URL/api/issuer/attribute-providers" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "id": "member-db",
    "name": "Member database",
    "url": "https://backend.example.com/claims",
    "auth": {
      "type": "apiKey",
      "config": { "headerName": "x-api-key", "value": "change-me" }
    }
  }'
```

`auth` is required: either `{ "type": "none" }` or an API key that EUDIPLO sends in the header you name. Instead of a literal key, `value` can point to a secret of the tenant. Check the key in your endpoint.

**3. Use it.** Reference the provider in the credential configuration, and every issuance of that type asks it:

```json
{
    "id": "membership",
    "attributeProviderId": "member-db"
}
```

The offer then needs no claims at all. If a single offer should ask a different source, for example a staging database, override it with `credentialClaims`:

```json
{
    "credentialClaims": {
        "membership": { "type": "attributeProvider", "attributeProviderId": "member-db-staging" }
    }
}
```

An offer can also name a one-off `webhook` with the same contract, for a URL you don't want to register as a provider.

### Fresh by design

Back at Lakeside Climbing: the front desk creates an offer in the morning and emails the member a link. At lunch, the member upgrades to the premium plan. In the evening, they open the link.

[![Two timelines for the same member. Offer created at 09:00, plan upgraded from basic to premium in the CRM at 13:00, wallet requests the credential at 19:00. Top, inline offer claims: the values were fixed at 09:00, so the credential says basic, out of date before it is issued. Bottom, attribute provider: EUDIPLO asks the CRM at 19:00, so the credential says premium, as the CRM says now.](/blog/attribute-providers/5-freshness.svg)](/blog/attribute-providers/5-freshness.svg)

With inline claims, the card says "basic", because that's what the backend knew at 9:00. With an attribute provider, EUDIPLO asks at 19:00 and the card says "premium". Nobody had to remember to cancel and recreate the offer.

The same goes for things you'd rather *not* issue. If the member was suspended in the afternoon, your endpoint can simply refuse: any error status fails the credential request.

### Living with a backend in the critical path

Fetching late means your endpoint has to be there when the wallet is. A few rules from the [API reference](https://docs.eudiplo.dev/reference/attribute-provider-api) are worth knowing before you go live:

- **No retries.** Any error status or network error fails the credential request, and the wallet gets `invalid_credential_request`. EUDIPLO doesn't try again.
- **Answer quickly.** The wallet waits while EUDIPLO waits for you. A request ends after 60 seconds.
- **Or answer "later".** If a person has to check something first, answer `{ "deferred": true }`. The wallet gets a transaction ID and collects the credential once you complete the transaction.
- **HTTPS and public addresses only**, unless the operator allows HTTP or private networks.
- **The claims still get checked.** A provider that returns a claim the configuration doesn't define, or forgets a mandatory one, fails the request with `credential_request_denied`.

### When the wallet presented a PID first

If the issuance starts with a PID presentation, you might want to make sure the record your provider returns belongs to the person who presented it. With `subjectBinding` in the credential configuration, EUDIPLO compares chosen claims of the presented PID with the claims your provider returns, for example family name, given name and birth date, with normalisations for case, accents, whitespace and date formats. On a mismatch, EUDIPLO can refuse the credential or defer it for a human to review. It never tells the wallet which claim differed.

## Takeaways

- A credential's claims are fixed when it is signed, so *when* the issuer gets the data decides how current the credential is.
- The data belongs in your CRM, HR system or registry. Copying it into the issuer means a second, slightly stale database of personal data.
- Unless you set rules per claim, EUDIPLO uses exactly one source per credential: offer claims, then the configuration's attribute provider, then static defaults. Sources are never merged, and a failed provider never falls back to the defaults.
- Inline offer claims are simple when your backend already knows the values, but they are fixed when the offer is created and wait in the session until it is used.
- An attribute provider is asked when the wallet requests the credential, so the data is fresh and the offer carries none of it.
- Your endpoint is now in the path of every issuance: answer fast, or defer.

## Try it yourself

- Concept: [Claim sources](https://docs.eudiplo.dev/issuance/claims)
- How-to: [Attribute providers](https://docs.eudiplo.dev/issuance/attribute-provider)
- Reference: [Attribute provider API](https://docs.eudiplo.dev/reference/attribute-provider-api)
- Reference: [Credential offers](https://docs.eudiplo.dev/issuance/credential-offers)
- Cookbook: [Issue after login](https://docs.eudiplo.dev/cookbooks/issue-after-login)
- Example provider: [EUDIPLO/examples](https://github.com/EUDIPLO/examples/tree/main/webhook)
