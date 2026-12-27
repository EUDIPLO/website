---
title: "Show one credential to get another: interactive authorization"
description: Before it issues a membership card, an issuer can ask the wallet for an ID it already holds and fill the card from it. Why that beats scans and logins, and how EUDIPLO sets it up.
date: 2026-12-10
tags: [deep-dive, eudi-wallet, issuance]
image:
  src: interactive-authorization.webp
  alt: "Illustration: A phone shows an ID card to a club building, which approves it with a green check and sends back a new membership card. The phone now holds both cards, and Diplo watches from the left."
draft: true
---

You want to join the Harbourside Rowing Club. At the front desk, the old routine goes like this: "Can I see your ID, please?" You hand it over, someone reads your name and date of birth, types them into the club system, and a few days later a membership card arrives.

Now the club wants to give out its membership card as a digital credential, straight into your EU Digital Identity (EUDI) Wallet. There is no front desk any more. So how does the club find out who is asking, and whether the details it puts on the card are true?

The answer in this post is short: **it asks the wallet to show your ID first.** Your wallet already holds a PID (the digital identity document of the EUDI Wallet). The club asks for it during the issuance, checks it, and fills your new card from it. This step is called **interactive authorization**. At the end we show how EUDIPLO sets it up.

## The problem: the issuer has to know who it issues to

Issuing a credential means signing data and handing it to a wallet. Whoever later checks the card trusts that data because the club signed it. So the club must be sure of two things before it signs:

- **Who is this?** The name and date of birth on the card must belong to the person who receives it.
- **Are they allowed to get it?** A junior membership is for people under 18, a staff card for employees, a student discount for students.

A credential offer on its own answers neither question. It is a link or a QR code. Whoever scans it gets the credential, unless the issuer puts a check in between.

## Three obvious answers, and why they fall short

[![Three ways to learn who is asking: upload a scan of the ID card, which can be edited and has to be checked by hand; log in to a club account, which only proves that someone knows a password and holds data the user typed in; or come to the desk, which brings back the visit the digital card was meant to save.](/blog/interactive-authorization/1-the-problem.svg)](/blog/interactive-authorization/1-the-problem.svg)

**A. Upload a scan of your ID card.** It is the digital version of the front desk, and it is worse. A photo of a document can be edited in a minute. Someone at the club has to look at every upload, read the data and type it in. And the club now stores a full copy of your ID, including everything on it the club never needed, such as the document number or your place of birth.

**B. Log in to a club account.** If you already have an account, the club knows *an* account is asking. But an account proves that someone knows a password, not who they are. The name and date of birth in the account are what the user typed in when they signed up. Signing them into a credential gives them a stamp they never earned.

**C. Come to the desk once.** This one works, because a person checks a real document. But the point of a digital card was to save that visit.

What we want is the reliability of the desk check, without the visit, without copies of documents and without retyping.

## The idea: show one credential to get another

The wallet already holds credentials that someone else checked carefully: a PID from a national authority, maybe a diploma or a student card. The new issuer can simply ask for one of them.

[![The wallet already holds a PID. The club asks to see the PID, the wallet presents given name, family name and date of birth, and the club checks it and issues a membership card filled from it.](/blog/interactive-authorization/2-the-idea.svg)](/blog/interactive-authorization/2-the-idea.svg)

This is a normal presentation, the same thing that happens when you show your PID to a shop or a bank. Only this time the "verifier" is the issuer, and it asks *before* it hands out the new credential.

Getting a credential with OpenID for Verifiable Credential Issuance (OID4VCI) has two parts. First the wallet gets **authorized**: it receives an access token. Then it uses the token to fetch the credential. The check belongs in the first part. If the presentation fails, there is no token, and there is no credential.

**Interactive authorization** is a draft extension of OID4VCI for exactly this. The wallet calls the issuer's *interactive authorization endpoint*. Instead of handing out a code right away, the issuer can answer "first, do this": present a credential, or finish a step on a web page. The wallet does the step and comes back. When all steps are done, it gets its authorization code and continues as usual.

What the issuer gains compared to the obvious answers:

- **Data that was already checked.** The PID is signed by its issuer. EUDIPLO verifies the signature and checks that issuer against a trust list, so a PID someone made up on their laptop is refused. If you want to know who vouches for whom, [Trust, explained](/blog/trust-explained/) has the full map.
- **Only what it needs.** The issuer asks for given name, family name and date of birth. The wallet shows those and nothing else on the PID.
- **Nothing to retype.** The verified values go straight into the new credential.
- **The same person.** The PID is bound to a key in the wallet, and the wallet proves it holds that key when it presents. A copied PID doesn't work in someone else's wallet.

## How a full issuance runs

[![Sequence between the wallet, EUDIPLO and the club's backend. The club creates an authorization code offer. The wallet calls the interactive authorization endpoint, and EUDIPLO asks for a PID presentation. The wallet presents it and EUDIPLO verifies it. EUDIPLO returns an authorization code, the wallet exchanges it for an access token and requests the credential. EUDIPLO sends the verified PID claims to the club's attribute provider, gets the card's claims back, checks that they match the PID, and signs the membership card.](/blog/interactive-authorization/3-flow.svg)](/blog/interactive-authorization/3-flow.svg)

1. The club's backend creates a credential offer for the authorization code flow. The website shows it as a QR code.
2. The wallet scans it and calls EUDIPLO's interactive authorization endpoint.
3. EUDIPLO answers: "present a PID first", with a presentation request.
4. The wallet asks the user, then presents the PID.
5. EUDIPLO verifies it like any presentation: the signature, whether the PID's issuer is trusted, and whether the requested claims are there. If anything fails, the authorization ends with `access_denied`.
6. After the last step, EUDIPLO returns an authorization code. The wallet exchanges it for an access token.
7. The wallet requests the membership card.
8. EUDIPLO asks the club's backend for the card's data and passes along the verified PID claims.
9. The backend decides, for example looks up the membership or picks the junior rate, and returns the card's claims.
10. EUDIPLO checks them and signs the card.

## Interactive authorization in EUDIPLO

Interactive authorization runs on EUDIPLO's **built-in authorization server**. The endpoint is `POST /issuers/{tenant}/authorize/interactive`, and EUDIPLO advertises it in the server metadata as `interactive_authorization_endpoint`. You need a wallet that supports it.

> The feature is marked **experimental** in EUDIPLO, because the extension it implements is still a draft. Its behaviour may change in minor releases.

Setting it up takes four pieces: what to ask for, when to ask, what to do with the answer, and an offer.

### 1. Say which credential to ask for

The issuer asks with a normal **presentation configuration**, the same kind you use as a verifier. Its `dcql_query` names the credential and the claims ([DCQL](https://docs.eudiplo.dev/presentation/dcql)):

```json
{
    "id": "pid",
    "description": "PID for new members",
    "dcql_query": {
        "credentials": [
            {
                "id": "pid",
                "format": "dc+sd-jwt",
                "meta": { "vct_values": ["urn:eudi:pid:1"] },
                "claims": [
                    { "path": ["given_name"] },
                    { "path": ["family_name"] },
                    { "path": ["birthdate"] }
                ],
                "trusted_authorities": [{ "type": "etsi_tl", "values": [{ "trustListId": "pid-providers" }] }]
            }
        ]
    }
}
```

`trusted_authorities` is required: it says which PID issuers you accept. Without it, EUDIPLO rejects the configuration. Create it with `POST /api/verifier/config`.

A few DCQL options are useful here:

- `values` accepts only certain claim values. With `{ "path": ["age_equal_or_over", "18"], "values": [true] }` the presentation only succeeds for adults, and EUDIPLO checks the value again itself, because a wallet may ignore the constraint.
- `credential_sets` offers alternatives, for example a PID as SD-JWT VC *or* as mDOC.
- Leaving out `claims` only checks that the user holds a valid credential of that type, without reading any of its data. That fits "you must be a member of the national rowing federation" well.

### 2. Attach the step to the credential configuration

Add `iaeActions` to the credential configuration of the membership card. The wallet completes the actions in order:

```json
{
    "id": "membership",
    "attributeProviderId": "member-db",
    "iaeActions": [
        {
            "type": "openid4vp_presentation",
            "label": "Show your ID",
            "presentationConfigId": "pid"
        }
    ]
}
```

These are the two common kinds of action:

| Action | What the user does |
| --- | --- |
| `openid4vp_presentation` | Presents credentials matching the presentation configuration in `presentationConfigId`. |
| `redirect_to_web` | Finishes something on your web page, such as choosing a membership plan or accepting the club rules. |

For a web step, EUDIPLO does not send the URL to the wallet; you send the user to the page yourself. When they are done, your backend tells EUDIPLO with `POST /issuers/{tenant}/authorize/interactive/complete-web-auth/{auth_session}`, using a management token with the `issuance:offer` role.

If the wallet asks for several credentials of an offer, EUDIPLO runs the actions of all of them, one after the other. A step that asks for the same presentation configuration twice runs only once, so the user shows their PID once, not once per card.

One warning: `iaeActions` on their own are not a lock. They only run at the interactive authorization endpoint. A wallet that gets its token another way, for example with a pre-authorized offer, never sees them. If the card must not go out without the presentation, create an [issuance policy](https://docs.eudiplo.dev/issuance/issuance-policies) with `"requiredPresentationConfigId": "pid"` and reference it with `policyId` in the credential configuration. EUDIPLO then refuses the credential request unless the wallet completed that step.

### 3. Fill the new credential from the presented one

EUDIPLO stores the verified claims on the issuance session. When the wallet requests the card, EUDIPLO calls your **attribute provider**, the endpoint in your backend that returns a credential's claims. The request carries the presented claims in `credentials`, one entry per query ID of the DCQL query:

```json
{
    "session": "a6318799-dff4-4b60-9d1d-58703611bd23",
    "credential_configuration_id": "membership",
    "credentials": [
        {
            "id": "pid",
            "values": [{ "given_name": "Erika", "family_name": "Example", "birthdate": "2010-04-02" }]
        }
    ]
}
```

(The request also contains `identity`, which describes the access token. For interactive authorization its `sub` is the session ID, not a person, so the PID is where the person comes from.)

Your endpoint answers with the card's claims under the configuration ID, and with the `session` it received:

```ts
app.post("/claims", (req, res) => {
    const { session, credential_configuration_id, credentials } = req.body;
    const pid = credentials.find((c) => c.id === "pid").values[0];
    // Finds the member record, or creates one from the PID for a new member.
    const member = members.findOrCreate(pid);
    res.json({
        session,
        [credential_configuration_id]: {
            given_name: member.given_name,
            family_name: member.family_name,
            birth_date: member.birth_date,
            member_id: member.id,
            rate: isUnder18(member.birth_date) ? "junior" : "adult",
        },
    });
});
```

EUDIPLO validates the answer against the configuration's `fields` before it signs. Any error status fails the credential request, so a person who should not get a card simply doesn't. To decide later, for example after someone at the club has looked at the application, answer `{ "deferred": true }` and complete the issuance when you are ready ([Deferred issuance](https://docs.eudiplo.dev/issuance/deferred-issuance)).

### 4. Make sure the card belongs to the person who showed the ID

Your backend builds the card's claims, partly from its own member records. What if it makes a mistake, say it looks up the wrong member and returns someone else's name? EUDIPLO can catch that. With `subjectBinding` on the credential configuration, it compares the claims your provider returns with the presented PID before it signs:

[![Claims of the presented PID on the left, claims from the club's backend on the right. Family name EXAMPLE and Example match after lower-casing; given name Erika and Erika match; date of birth 2010-04-02 and 02.04.2010 match as dates. EUDIPLO then decides: all match, issue; a value differs, defer for review or reject; a claim is missing, reject.](/blog/interactive-authorization/4-subject-binding.svg)](/blog/interactive-authorization/4-subject-binding.svg)

```json
{
    "id": "membership",
    "attributeProviderId": "member-db",
    "subjectBinding": {
        "credentialQueryId": "pid",
        "fields": [
            { "presented": ["family_name"], "source": ["family_name"], "normalize": ["case", "diacritics", "whitespace"] },
            { "presented": ["given_name"], "source": ["given_name"], "normalize": ["case", "whitespace"] },
            { "presented": ["birthdate"], "source": ["birth_date"], "normalize": ["date"] }
        ],
        "onMismatch": "defer",
        "onIncomplete": "reject"
    }
}
```

- `presented` is the path in the PID, `source` the path in your provider's answer. The normalisations let `MÜLLER` match `Müller`, and `2010-04-02` match `02.04.2010`.
- The outcome is `match`, `mismatch` or `incomplete`. For each one you choose `issue`, `defer` or `reject`; the defaults are `issue`, `reject` and `reject`.
- On a rejection, the wallet only learns that the binding failed, not which claim differed. Otherwise a holder could probe which details of another person equal their own. The session and the event register name the differing paths for you.

The check is only as strong as the PID query behind it. A query that accepts credentials from untrusted issuers would let someone present a PID they signed themselves.

### 5. Create the offer

Create an offer for the authorization code flow:

```bash
curl -X POST "$EUDIPLO_URL/api/issuer/offer" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "response_type": "uri",
    "flow": "authorization_code",
    "credentialConfigurationIds": ["membership"]
  }'
```

The offer carries an `issuer_state`, a random value the wallet passes to the interactive authorization endpoint. It must belong to an authorization code offer that has not expired or finished; otherwise EUDIPLO answers `invalid_request`. The offer goes to the first enabled authorization server; if that isn't the built-in one, name the built-in server in `authorization_server`.

### What the wallet sees

The wallet starts with its `client_id`, the interaction types it supports, the offer's `issuer_state` and a PKCE challenge (`S256` only). EUDIPLO answers with the first step and an `auth_session`, valid for 10 minutes:

```json
{ "status": "require_interaction", "type": "openid4vp_presentation", "auth_session": "…", "openid4vp_request": { "request": "client_id=…&request_uri=…" } }
```

The wallet resolves the presentation request, asks the user, and sends the encrypted presentation back with the `auth_session`. After the last step, EUDIPLO answers `{"status": "ok", "code": "…"}`. The code is valid for 60 seconds, and the wallet redeems it at `POST /issuers/{tenant}/authorize/token`. From there on it is a normal issuance.

### No interactive authorization in the wallet?

The extension is new, and not every wallet supports it yet. EUDIPLO has a second way to issue after a presentation: an authorization server of type `oid4vp`.

```json
{ "type": "oid4vp", "id": "pid-login", "presentationConfigId": "pid", "requireDPoP": true }
```

Add it to `authorizationServers` in the issuance configuration and name it in the offer with `"authorization_server": "pid-login"`. Here the wallet uses the regular authorization code flow. The authorize step opens a page with an **Open wallet** link to the presentation request; after a successful presentation, EUDIPLO redirects with an authorization code. Your attribute provider receives the presented claims in `credentials` in the same way, and `subjectBinding` works the same too. The difference: it goes through a browser page instead of the wallet's own steps, and it has only the presentation, no web steps. An issuance policy with `requiredPresentationConfigId` doesn't count this presentation, so don't combine the two.

## Takeaways

- An issuer must know who it issues to before it signs; an offer link alone doesn't tell it.
- Scans can be edited and need manual checks, logins only prove a password, and desk visits defeat the purpose.
- With interactive authorization, the issuer asks the wallet to present a credential it already holds, such as a PID, before it hands out the authorization code.
- The presented claims are verified, limited to what was asked for, and fill the new credential without retyping.
- In EUDIPLO: a presentation configuration, `iaeActions` on the credential configuration, an attribute provider that reads `credentials`, and an authorization code offer.
- `subjectBinding` checks that the issued claims belong to the person who presented. The feature is experimental; the `oid4vp` authorization server covers wallets without it.

## Try it yourself

- [Interactive authorization](https://docs.eudiplo.dev/issuance/interactive-authorization) has every step, field and error code
- [Authorization servers](https://docs.eudiplo.dev/issuance/authorization-servers) compares the built-in, `oid4vp`, `chained` and `external` servers
- [Attribute providers](https://docs.eudiplo.dev/issuance/attribute-provider) shows the endpoint and the subject binding check in detail
- [DCQL](https://docs.eudiplo.dev/presentation/dcql) explains how to ask for exactly the claims you need

Questions, or a wallet that does interactive authorization and wants to test against EUDIPLO? Come by on [Discord](https://discord.gg/5Q4bgBQABa). We'll only ask to see your ID if you want a membership card.
