---
title: "Signing in with the German PID: a stable sub without a personal number"
description: The German PID has no identifier, so a broker like Keycloak saw a new user at every wallet sign-in. EUDIPLO 11.2 builds a stable, pairwise sub from several claims.
date: 2026-12-13
tags: [deep-dive, eudi-wallet, openid-connect, pid]
image:
  src: german-pid-stable-sub.webp
  alt: "Illustration: Two identical ID cards send dashed arrows to the same login window, which shows the Keycloak logo and one user with a green check. Diplo watches from the left."
draft: false
---

In [Sign in with your wallet](/blog/sign-in-with-wallet/) we put a wallet check behind an ordinary OpenID Connect login: Keycloak sends the user to EUDIPLO, the user presents a credential, and Keycloak receives an ID token with the verified claims. The rowing club in that post had it easy. Its membership card carries a member number, and the member number became the user's `sub`.

Then we tried the same with the **German PID**, the national identity credential in the EUDI Wallet. The sign-in worked on the first attempt. The second attempt worked too, and Keycloak created a second user for the same person. The third attempt created a third.

This post explains why that happens, what a `sub` built from identity data can and cannot be, and how EUDIPLO 11.2 builds a stable `sub` from several claims. Everything shown here runs on our demo instance; the screenshots are from it.

> **Updated on 14 December 2026.** After feedback from readers who run identity systems, we added the section [Identity is not an identifier](#identity-is-not-an-identifier), weighed the broker-side alternative more fairly, corrected the claim that `sub` contains no personal data, and described the key behind `sub` and its rotation honestly. **Updated on 18 December 2026:** EUDIPLO 11.2 shipped with a subject key of its own for every OIDC client, independent of `MASTER_SECRET`; the sections on the key and its rotation now say so.

## The problem: a PID without a personal number

An identity broker such as Keycloak recognises a returning user by one value: the `sub` claim of the ID token. OpenID Connect defines `sub` as an identifier for the user that is unique at the provider and never reassigned ([OpenID Connect Core 1.0, Section 2](https://openid.net/specs/openid-connect-core-1_0.html#IDToken)). Keycloak stores the pair "identity provider + `sub`" with the account. Same `sub` next time: same account. Different `sub`: a new account, or a question to the user whether to link it.

EUDIPLO keeps no user accounts. Without further configuration, `sub` is the ID of the presentation session, which is new for every sign-in. With a member card, the client's `subject` setting turns a claim like `member_id` into a stable `sub`. But that needs a claim that identifies the person.

The German PID doesn't have one. It carries names, birthdate, place of birth, address, nationality and age statements, but no personal number. Germany doesn't put one into the PID, and no single claim tells two people apart.

[![Left: the claims of a German PID (given_name ERIKA, family_name MUSTERMANN, birthdate 1964-08-12, place_of_birth with locality BERLIN, address, nationalities, age statements), with a note that there is no personal number and no single claim tells two people apart. Right: the Keycloak user list after three sign-ins, with three users eudiplo.5847df4f…, eudiplo.9c21a0d3… and eudiplo.e04b7716…, all named ERIKA MUSTERMANN: one person, three accounts, because the broker matches users by sub only.](/blog/german-pid-stable-sub/1-no-identifier.svg)](/blog/german-pid-stable-sub/1-no-identifier.svg)

## Identity is not an identifier

It helps to separate two things that are easy to mix up. A person's **identity** is what describes them: names, birthdate, place of birth, address. It depends on context; the same person can appear under a birth name, a married name or a pseudonym. An **identifier** is what a system assigns to recognise that person, and it means something only inside that system: a customer number, an account ID, a personal number. Even a central identifier does not remove this; it only makes the system it belongs to larger.

The German PID carries identity, not an identifier, and that is deliberate. Data minimisation, unlinkability across services and the German reluctance towards a universal personal number all point the same way. Recognising a returning user is the job of an authentication system, and in OpenID Connect that is exactly what `sub` is: an identifier local to one provider.

So whatever we build from PID claims is not an identifier. It is a **matching key** derived from identity attributes: it changes when the attributes change, and two people with the same attributes share it. Postal services and banks have long matched people by name, birthdate and address, with the same weaknesses; that is why they send PINs by letter. Keep this in mind for the rest of the post, and in particular for [the limits](#the-limits-honestly).

## Three obvious answers, and why they fall short

**A. Pick one claim anyway.** `birthdate` or `family_name` is stable for most people, but millions share it. Everyone born on 12 August 1964 would land in the same account. That is not an identifier, it is a collision waiting to happen.

**B. Let Keycloak match users.** This is the standard architecture, and for many services the better one: the system that owns the accounts decides who a returning user is. EUDIPLO keeps `sub` new for every sign-in and hands over the verified claims; Keycloak's first-login flow links a new sign-in to an existing account, ideally with a confirmation by the user or an administrator, and the account keeps an identifier Keycloak assigned itself. Its costs: automatic linking by name and birthdate has the same weaknesses as any matching key (Keycloak itself flags the authenticator that links without confirmation as a risk), and every application that uses EUDIPLO without a broker would have to rebuild it.

**C. Wait for a PID with an identifier.** Some Member States put a personal number into their PID. Germany doesn't, and a sign-in that only works for some citizens is not an option for a German service.

For setups where a match by attributes is good enough, we wanted a shortcut: a `sub` that is the same every time this person signs in, doesn't show the claims it came from, and is issued by the party that actually verified the credential, the OpenID Provider. It does not replace option B where accounts matter.

## The idea: hash several claims together

EUDIPLO already had the right mechanism for one claim. Since 11.2, an OIDC client's `subject` can also name **several** claims that only together identify a person. EUDIPLO puts their values, in the given order, into one HMAC together with the tenant, the client and the issuer:

[![How EUDIPLO builds sub. Inputs: the tenant (playground), the OIDC client (Keycloak), the issuer the PID matched (x509 and the thumbprint of the trust list certificate, not the iss claim), and the values of subject.claims in order: given_name ERIKA, family_name MUSTERMANN, birthdate 1964-08-12, place_of_birth.locality BERLIN. The subject key of this OIDC client. All go into HMAC-SHA-256 and base64url, which gives sub, for example Vqn2zhK6…JzVtMc. The result: the same sub at every sign-in of this person, a different sub at every other client, no name or birthdate in sub, and no way to compute it without the key.](/blog/german-pid-stable-sub/2-sub-from-claims.svg)](/blog/german-pid-stable-sub/2-sub-from-claims.svg)

Each input has a job:

- **The values** make `sub` the same for the same person. All of them must be present; if one is missing or empty, the sign-in fails with `access_denied` instead of producing a different `sub`.
- **The client** makes `sub` pairwise ([OpenID Connect Core 1.0, Section 8.1](https://openid.net/specs/openid-connect-core-1_0.html#PairwiseAlg)): Keycloak and another application get different values for the same person, so they can't match their users through `sub`.
- **The issuer** is the trust-list certificate the PID matched, not the `iss` text inside the credential. Two PID providers that issue the same name and birthdate never produce the same `sub`.
- **The key** means nobody without it can compute a person's `sub` from their name and birthdate, and `sub` shows neither. Anyone who has the key and knows a person's claims can, though: name and birthdate are easy to guess. So `sub` is a pseudonym and, under the GDPR, still personal data, and the key needs the same care as the database. Since 11.2 every OIDC client has a key of its own: 32 random bytes, stored encrypted and never returned by the API. It doesn't depend on `MASTER_SECRET`, so changing that secret leaves every `sub` as it is. A client that already had a `subject` before 11.2 keeps the key it used until then as its own, so its users keep their `sub`. See [the limits](#the-limits-honestly) for what rotating the key means.

A client that keeps a single `claim` gets exactly the `sub` it had before 11.2, so existing Keycloak links don't break.

## What it looks like in EUDIPLO

### Ask for the claims

The sign-in uses a dedicated presentation configuration, `keycloak-pid`. It asks for the SD-JWT PID only: `subject` and `claimsFrom` name one credential query, and a sign-in with another format would have no `sub` to compute. `trusted_authorities` names the trust lists of the PID providers we accept.

```json
{
  "id": "keycloak-pid",
  "dcql_query": {
    "credentials": [
      {
        "id": "pid",
        "format": "dc+sd-jwt",
        "meta": { "vct_values": ["urn:eudi:pid:de:1"] },
        "claims": [
          { "path": ["given_name"] },
          { "path": ["family_name"] },
          { "path": ["birthdate"] },
          { "path": ["place_of_birth"] }
        ],
        "trusted_authorities": [
          {
            "type": "etsi_tl",
            "values": [
              {
                "url": "https://bmi.usercontent.opencode.de/eudi-wallet/test-trust-lists/pid-provider.jwt",
                "verifierX509Der": "MIICDDCCAbGgAwIBAgIUNY57…"
              },
              { "trustListId": "580831bc-ef11-43f4-a3be-a2b6bf1b29a3" }
            ]
          }
        ]
      }
    ]
  }
}
```

The first trust list is the German test list of PID providers, read from its URL and checked against the certificate of its signer (`verifierX509Der`, shortened here). The second is a list the tenant manages itself, for the PID our playground issues. `place_of_birth` is an object; requesting it discloses `place_of_birth.locality` too.

### Tell the client which claims identify the user

The OIDC client for Keycloak uses the profile `basic`, because Keycloak's identity provider can't push its request first, and the scope `pid` for the configuration above:

```bash
curl -X PATCH "$EUDIPLO/api/verifier/oidc-clients/$CLIENT_ID" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "profile": "basic",
    "scopes": [{ "scope": "pid", "presentationConfigId": "keycloak-pid" }],
    "subject": {
      "credentialId": "pid",
      "claims": ["given_name", "family_name", "birthdate", "place_of_birth.locality"]
    },
    "claimsFrom": "pid"
  }'
```

In the Web Client, the same lives on the client's page. The **Claims** field takes the paths separated by commas, and the show page lists them:

[![The ID Token card of the OIDC client Keycloak in EUDIPLO's Web Client. Subject (sub): stable per user, a hash of given_name, family_name, birthdate and place_of_birth.locality from pid. Top-level claims: claims of pid also at the top level.](/blog/german-pid-stable-sub/web-client-subject.webp)](/blog/german-pid-stable-sub/web-client-subject.webp)

EUDIPLO checks the list when the client is saved. A claim that a scope's configuration doesn't request would make every sign-in fail, so it is refused right away:

```text
400 Credential query 'pid' of presentation config 'keycloak-pid'
    does not request the subject claim 'birth_family_name'
```

### What Keycloak receives

With `claimsFrom: "pid"`, the PID's claims also sit at the top level of the ID token, where Keycloak's mappers read them:

```json
{
  "iss": "https://eudiplo.eudi-wallet.dev/verifiers/playground/oidc",
  "sub": "Vqn2zhK6FSNVxkzrPXnWP3QWuDWb-W4KHLAx-JzVtMc",
  "aud": "<client_id>",
  "acr": "urn:eudiplo:acr:oidc:cross-device",
  "given_name": "ERIKA",
  "family_name": "MUSTERMANN",
  "birthdate": "1964-08-12",
  "place_of_birth": { "locality": "BERLIN" },
  "credentials": [{ "id": "pid", "values": [{ "given_name": "ERIKA", "family_name": "MUSTERMANN" }] }]
}
```

## What it looks like in Keycloak

[![The demo setup. Keycloak, realm eudiplo: identity provider eudiplo with scopes openid pid, PKCE S256, JWKS validation, no user info and sync mode Force; mappers for the username from the alias and sub, firstName from given_name, lastName from family_name; a user profile where users can view but not edit their names, and email is optional. EUDIPLO, tenant playground: OIDC client Keycloak with profile basic, scope pid for keycloak-pid, subject.claims with four PID claims, claimsFrom pid; presentation config keycloak-pid for the SD-JWT VC urn:eudi:pid:de:1 with given_name, family_name, birthdate and place_of_birth; two trust lists of PID providers. The wallet holds the German PID. Keycloak sends the sign-in to EUDIPLO, EUDIPLO sends the request to the wallet, the wallet returns the PID, and EUDIPLO returns the ID token to Keycloak.](/blog/german-pid-stable-sub/4-setup.svg)](/blog/german-pid-stable-sub/4-setup.svg)

In the realm, EUDIPLO is an **OpenID Connect v1.0** identity provider. Most settings come from the discovery document; these are the ones that matter:

| Setting | Value | Why |
| --- | --- | --- |
| Scopes | `openid pid` | EUDIPLO wants `openid` plus exactly one client scope; an empty field sends only `openid`, which is refused with `invalid_scope` |
| Use PKCE | on, method `S256` | Keycloak preselects `plain`, which EUDIPLO refuses. The switch can only be changed after the provider has been saved once |
| Validate signatures, Use JWKS URL | on | The ID token is signed with ES256, not RS256 |
| Disable user info | on | Everything is in the ID token; EUDIPLO has no userinfo endpoint |
| Sync mode | Force | The names are taken from the PID at every sign-in |

Three mappers fill the account: a **Username Template Importer** with `${ALIAS}.${CLAIM.sub}`, and **Attribute Importers** from `given_name` to `firstName` and from `family_name` to `lastName`. The username is built from `sub`, so no name or birthdate ends up in it.

### Names from the PID, not from the user

If the name comes from a verified credential, the user shouldn't be able to overwrite it. In **Realm settings → User profile**, `firstName` and `lastName` are visible to users but editable only by admins:

[![The Permission section of the firstName attribute in Keycloak's user profile: Who can edit? User unchecked, Admin checked. Who can view? User and Admin checked.](/blog/german-pid-stable-sub/keycloak-name-permission.webp)](/blog/german-pid-stable-sub/keycloak-name-permission.webp)

The identity provider mappers still write them; the permission only applies to the user. The PID has no email address, so `email` is optional in the same profile. Otherwise Keycloak shows a "Review profile" form at the first sign-in and asks for one.

### What the user sees

On the Keycloak login page, a new button:

[![The Keycloak login page of the realm, with username and password fields and below them a button: Sign in with EUDI Wallet (PID).](/blog/german-pid-stable-sub/keycloak-login.webp)](/blog/german-pid-stable-sub/keycloak-login.webp)

It leads to EUDIPLO's sign-in page, with a QR code for a wallet on another device and a button for a wallet on the same device:

[![EUDIPLO's page "Sign in with your wallet": scan the code with the wallet on your phone, or open the wallet on this device. A QR code, a button "Open wallet on this device" and the text "Waiting for your wallet…".](/blog/german-pid-stable-sub/eudiplo-sign-in.webp)](/blog/german-pid-stable-sub/eudiplo-sign-in.webp)

The wallet asks to share name, birthdate and place of birth. After that, the browser is back in the application, signed in, with no profile form.

### What the admin sees

After several sign-ins with the same PID, the realm has exactly one wallet user:

[![The Keycloak user list, filtered to eudiplo.: a single user eudiplo.vqn2zhk6fsnvxkzrpxnwp3qwudwb-w4khlax-jzvtmc with last name MUSTERMANN and first name ERIKA, and no email.](/blog/german-pid-stable-sub/keycloak-users.webp)](/blog/german-pid-stable-sub/keycloak-users.webp)

Its identity provider link holds the `sub` from EUDIPLO. Keycloak lowercases usernames, so the link is where the exact value is:

[![The linked identity providers of that user: provider Eudiplo, user ID Vqn2zhK6FSNVxkzrPXnWP3QWuDWb-W4KHLAx-JzVtMc, username vqn2zhk6fsnvxkzrpxnwp3qwudwb-….](/blog/german-pid-stable-sub/keycloak-idp-link.webp)](/blog/german-pid-stable-sub/keycloak-idp-link.webp)

## The limits, honestly

A combination of claims is weaker than a real identifier. Before you rely on it, be clear about when `sub` stays the same and when it doesn't:

[![When sub stays the same and when it does not. Erika signs in again with the same PID: same sub, same account. Erika gets a renewed PID from the same PID provider: same sub, same account. Erika signs in to another OIDC client of EUDIPLO: another sub, by design (pairwise). Erika's name changes, for example after marriage: another sub, a new account. Two people with the same name, birthdate and place of birth: the same sub, one shared account. A real identifier, where a credential has one, has neither of the last two problems.](/blog/german-pid-stable-sub/3-what-changes-sub.svg)](/blog/german-pid-stable-sub/3-what-changes-sub.svg)

- **A name change is a new person.** After a marriage, the PID carries a new family name and `sub` changes. Use `birth_family_name` instead of `family_name` where your users' PIDs carry it; then add it to the query and to `subject.claims`, because a claim the query doesn't request is refused.
- **Identical people share an account.** Two people with the same given name, family name, birthdate and place of birth are rare, but not impossible. Where a sign-in grants anything that matters, add a second factor or a check of your own.
- **The issuer is part of `sub`.** A PID from another provider, or a provider whose certificate in the trust list is replaced, gives a new `sub`. EUDIPLO counts all issuers under a listed CA as one.
- **Rotating the key means new accounts.** Each OIDC client has [its own subject key](https://github.com/EUDIPLO/eudiplo/pull/1890), and **Rotate subject key** in the Web Client (or `POST /api/verifier/oidc-clients/{id}/subject-key`) replaces it. Rotation gives every user of that client a new `sub`, and Keycloak a new account for each of them; other clients are not affected. A value derived from attributes can only change all at once, so rotate when the key may be exposed, not on a schedule.
- **`sub` is still personal data.** It is a pseudonym, not anonymous. Treat it, and the key behind it, accordingly.
- **The order matters.** Changing the list, its order, or switching between `claim` and `claims` changes every `sub` of the client, so pick the claims before users sign in.

For a login to a demo, a club or a service where the user can recover a lost account, these limits are acceptable. For a bank account, they are not: use a credential with a real identifier, or let the system that owns the accounts link them with a confirmation, as in option B.

## Takeaways

- Identity brokers recognise users by `sub`. Without a stable `sub`, every wallet sign-in is a new account.
- The German PID has no personal number, so no single claim can be the `sub`.
- The PID carries identity, not an identifier, on purpose. A `sub` derived from its claims is a matching key, not an identifier.
- Since EUDIPLO 11.2, `subject.claims` hashes several claims together with tenant, client and issuer into a pairwise `sub` that doesn't show those claims, but is still personal data.
- EUDIPLO refuses a client whose claims the presentation configuration doesn't request, before any user tries to sign in.
- In Keycloak, set the scopes to `openid pid`, PKCE to `S256` after the first save, and make the names read-only for users.
- A name change, two people with identical data and the key's rotation are the limits; where accounts matter, use a real identifier or let your identity broker link accounts.

## Try it yourself

- Cookbook: [Sign in with the German PID](https://docs.eudiplo.dev/cookbooks/sign-in-with-wallet#variant-sign-in-with-the-german-pid)
- Reference: [Stable subject and top-level claims](https://docs.eudiplo.dev/presentation/openid-connect#stable-subject-and-top-level-claims)
- Background: [Sign in with your wallet: no new login code for existing apps](/blog/sign-in-with-wallet/)
- The change: [EUDIPLO pull request #1887](https://github.com/EUDIPLO/eudiplo/pull/1887)
- Specification: [OpenID Connect Core 1.0, pairwise identifiers](https://openid.net/specs/openid-connect-core-1_0.html#PairwiseAlg)
