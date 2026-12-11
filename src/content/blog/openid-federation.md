---
title: "Trust without one central list: OpenID Federation"
description: Why one list can't hold every university and town hall, how OpenID Federation lets each level vouch for the one below it, and how EUDIPLO publishes and checks federation trust.
date: 2026-12-10
tags: [trust, deep-dive, eudi-wallet, openid-federation]
image:
  src: openid-federation.webp
  alt: "Illustration: A tree with an anchor at the top, two organisation buildings below it and four smaller units at the bottom. A dashed gold path leads from one checked unit up through its organisation to the anchor, while Diplo watches."
draft: true
---

A student shows a certificate of enrolment from their wallet to get a discount on a train pass. The certificate was issued by the examinations office of the Faculty of Engineering of the University of Example. The rail company's system checks the signature. It is valid. But is that examinations office really part of a real university?

One way to answer that is a **trust list**: a signed list, kept by one operator, of every organisation that may issue such credentials. That works well for a few dozen PID providers. It gets hard when the issuers are every university, every municipality and every company in a country, each with its own faculties, departments and subsidiaries.

This post explains **OpenID Federation**, a way to build trust without one central list: who vouches for whom, what gets published where, and how a verifier puts it together. At the end we show how EUDIPLO takes part in a federation and checks credentials through one. If you want the bigger picture first, [Trust, explained](/blog/trust-explained/) sorts out who trusts whom in the EUDI Wallet ecosystem.

## The problem: one list, thousands of entries

Picture the operator of a national list of education issuers. Every university has faculties. Every faculty has offices that issue something: enrolment certificates, transcripts, diplomas, library cards. Each of them has its own keys and replaces them now and then.

If all of that goes through one list, the operator has to:

- **know every office.** It has to check that the "Examinations Office, Faculty of Engineering" really belongs to the University of Example. The university knows that much better.
- **process every change.** A new faculty, a renamed office, a rotated key: each one is a request to the operator, and each one waits for the next version of the list.
- **publish everything to everyone.** A verifier that only cares about one university still downloads a list with every school in the country.

[![Left: one list operator with a long queue of universities, faculties, town halls and departments, each waiting to be added, changed or removed. Right: a trust anchor vouches for a few organisations, each of which vouches for its own units. Every level checks only the level directly below it.](/blog/openid-federation/1-one-list-vs-tree.svg)](/blog/openid-federation/1-one-list-vs-tree.svg)

### Why not just make more lists?

You could split the list: one per university, say. But then a verifier has to know about hundreds of lists and decide for each one whether to trust its operator. That's the original problem again, one level up.

You could also let each university run a certificate authority and put only the universities' root certificates on the national list. That helps with keys. But a certificate says little about *what* an office is: which credentials it issues, where its endpoints are, which algorithms it supports, whether the university allows it to issue diplomas at all. That information lives somewhere else and has to be trusted separately.

What we want is this: each organisation vouches for its own units, a higher level vouches for the organisations, and a verifier can follow those statements up to a party it already trusts. That is what OpenID Federation does.

## The idea: everyone describes themselves, and the level above confirms it

[OpenID Federation 1.0](https://openid.net/specs/openid-federation-1_0.html) builds trust out of small signed documents, called **entity statements**. Every participant is an **entity**, identified by an HTTPS URL, its **entity ID**. There are two kinds of statements.

### Entity configuration: "this is me"

Every entity publishes a statement about itself at a fixed address:

```
https://exams.eng.uni.example.org/.well-known/openid-federation
```

This **entity configuration** is a signed JWT. It contains:

- `iss` and `sub`, both the entity's own ID, because the entity says this about itself.
- `jwks`, the entity's **federation keys**. They sign the entity's statements, not its credentials.
- `metadata`, what the entity is and how to talk to it, per role: for example `openid_credential_issuer` for an issuer of credentials, with the keys it signs credentials with.
- `authority_hints`, the entity IDs of its **superiors**: the organisations that can vouch for it.
- optionally `trust_marks`, more on those below.

An entity configuration on its own proves nothing. Anyone can put up a web server, sign a document with a fresh key and write "University of Example" into it.

### Subordinate statement: "I know them, and these are their keys"

That's why the superior speaks too. A superior publishes a **subordinate statement** about each entity directly below it, at its **fetch endpoint**. Here `iss` is the superior and `sub` is the subordinate. The important part is `jwks`: the superior says *which federation keys belong to that subordinate*.

[![Two signed documents side by side. The entity configuration of the examinations office, at its own .well-known URL, signed with its own key: iss and sub are the office, with jwks, metadata and authority_hints pointing to the faculty. The subordinate statement from the Faculty of Engineering about the office: iss is the faculty, sub is the office, jwks lists the office's key, plus an optional metadata policy. The key in both must match.](/blog/openid-federation/2-two-statements.svg)](/blog/openid-federation/2-two-statements.svg)

Now a forger has a problem. They can publish an entity configuration claiming any `authority_hints` they like, but the superior's fetch endpoint won't return a statement about them. And if it did, it would list the real office's key, not theirs.

### Trust anchors and intermediates

At the top of a federation is a **trust anchor**: an entity that verifiers trust directly, because they got its keys through a channel they trust. A trust anchor has no superior.

Between the trust anchor and the **leaf entities** (the ones that actually issue or verify credentials) there can be any number of **intermediates**: a university below a national education federation, a faculty below the university, an office below the faculty. Each one only has to know its own subordinates.

[![A federation tree. At the top, the Example Education Federation as trust anchor. Below it, two intermediates: the University of Example and the Example Municipal Association. Below the university, the Faculty of Engineering as another intermediate, and below it the examinations office as leaf. Below the municipal association, the town of Sampleton's citizens' office and the Sampleton library as leaves. Each line down is a subordinate statement; authority_hints point up.](/blog/openid-federation/3-federation-tree.svg)](/blog/openid-federation/3-federation-tree.svg)

The work is spread the way the organisations already are. The University of Example adds a new faculty without asking the national federation. The faculty replaces an office's key without asking the university. The trust anchor only deals with its direct members.

### Metadata policies: rules that flow down

A superior can do more than confirm keys. In a subordinate statement it can add a **metadata policy**: rules about the metadata of the entities below it. Policies use a small set of operators. For example, `value` fixes a value, `default` fills one in if missing, `one_of` and `subset_of` restrict the allowed values, and `essential` makes a field mandatory.

A national federation could say: every member must publish a `policy_uri`. A university could restrict which signing algorithms its offices may announce. The policies of every level in the chain are combined and applied to the leaf's own metadata. The result is the **resolved metadata**, and that is what the verifier uses. A leaf can't escape the rules of its superiors, because the verifier applies them, not the leaf.

### Trust marks: badges from a third party

A place in the tree says who your superior is. Sometimes a verifier wants to know something else: is this university accredited, has this issuer passed a security audit? For that there are **trust marks**: signed JWTs that a **trust mark issuer** gives to an entity, saying it meets certain criteria. The entity lists them in its entity configuration, and a verifier that cares can check them. Trust marks add information; they don't replace the chain.

## Resolving a trust chain

When a verifier sees a credential from `https://exams.eng.uni.example.org`, it builds and checks a **trust chain**:

[![Resolving the trust chain, bottom up. 1: fetch the office's entity configuration from its .well-known URL and read authority_hints. 2: fetch the faculty's subordinate statement about the office and check that it lists the key the office signed with. 3: repeat with the university about the faculty. 4: the trust anchor's statement about the university is checked against the anchor's keys, which the verifier pinned in advance. 5: apply the metadata policies from top to bottom and use the resolved metadata, including the key the credential must be signed with. On the side, examples of what is rejected: an expired statement, a superior that doesn't list the entity, a trust anchor host that serves other keys.](/blog/openid-federation/4-resolve-chain.svg)](/blog/openid-federation/4-resolve-chain.svg)

1. **Start at the leaf.** Fetch its entity configuration from `/.well-known/openid-federation` and read `authority_hints`.
2. **Ask each superior about the entity below it.** Fetch the subordinate statement from the superior's fetch endpoint. The entity's own configuration must be signed with a key the superior lists for it.
3. **Climb until you reach a trust anchor you know.** Each subordinate statement must be signed with a key the statement above it lists, and the last one with the trust anchor's keys.
4. **Check the trust anchor against your own copy of its keys.** If you took the keys from the anchor's website alone, whoever controls that website or its DNS could swap in a different anchor.
5. **Check time and constraints, then apply the policies.** Every statement has an expiry (`exp`). Superiors can also limit how deep the tree below them may go. The policies of the chain are applied to the leaf's metadata, and the result tells you the keys the leaf really uses for credentials.

Only then do the usual checks start: the credential's signature with a key from the resolved metadata, its status, its expiry.

## Trust lists or federation?

Both answer the same question: is this key really the issuer's, and may it issue this? They organise the answer differently.

| | Trust list | OpenID Federation |
| --- | --- | --- |
| Who decides | One operator for the whole list | Each superior for its direct subordinates |
| What is published | One signed document with every entry | A self-signed configuration per entity, plus statements from each superior |
| How a verifier gets it | Download one list | Follow a chain of statements, a few requests per entity, then cache |
| Keeping it current | Next-update date and sequence numbers | An expiry on every statement |
| Rules on what members may do | Service types in the list | Entity types, metadata policies, trust marks |
| Typical keys | X.509 certificates | JSON Web Keys in metadata |

Neither is better in general. A trust list is simple and fits small, centrally governed groups, such as PID providers in a Member State. A federation fits large groups that are already organised in levels, such as education, local government or industry associations. Many ecosystems will use both.

## OpenID Federation in EUDIPLO

EUDIPLO uses federation in two directions. As a verifier, and for the authorization servers it works with, it **checks** entities through trust anchors you register. As an issuer, a tenant can **take part** in a federation as a leaf entity and publish its own entity configuration.

### Register the trust anchor first

A trust anchor is only trusted once you have registered it with its federation keys, once per tenant. Get the keys out of band, for example from the federation operator's published key set, not just from the anchor's `.well-known` URL:

```http
POST /api/federation-trust-anchor
```

```json
{
  "id": "example-federation",
  "entityId": "https://ta.example.org",
  "description": "Example federation",
  "jwks": {
    "keys": [{ "kty": "EC", "crv": "P-256", "kid": "ta-2026", "x": "...", "y": "..." }]
  }
}
```

In the Web Client this is **Cryptographic Assets → Federation Trust Anchors**. Entity IDs are compared exactly, so `https://ta.example.org/` with a trailing slash is a different trust anchor. When the anchor rolls over its key, add the new key before the anchor signs with it and remove the old one afterwards.

A configuration that names an entity ID you haven't registered is rejected with `400`, and a registered anchor can't be deleted while a configuration still names it.

### Verify credentials through a trust anchor

In a presentation, the trust anchor goes into the DCQL query's `trusted_authorities`, next to where a trust list would go:

```json
{
  "trusted_authorities": [
    { "type": "openid_federation", "values": ["https://ta.example.org"] }
  ]
}
```

For each presented SD-JWT VC, EUDIPLO then:

- takes the credential's `iss` as the entity ID and resolves its chain to one of the listed trust anchors, with all the checks above;
- looks up the signing key by the credential's `kid` header in `jwks` of the resolved `openid_credential_issuer` metadata. An `x5c` header is not used, and a credential without `kid` is rejected;
- checks that the status list is signed with a key from the same entity's metadata. Otherwise a trusted issuer plus someone else's status list could make a credential look unrevoked.

A few things to know:

- **If a query has both an `etsi_tl` and an `openid_federation` entry, the trust list decides.** A credential is checked one way, not both.
- **mDOCs can't be verified through federation**, because they name no issuer entity. Use a trust list for them.
- **Resolutions are cached**, by default for 300 seconds and never beyond the chain's expiry. If the federation can't be reached, the last good resolution is used for at most 15 minutes. A chain that fails validation is never replaced by an older one.
- **Fetching is bounded**: at most 8 superiors, 32 requests and 5 seconds per request for one resolution, and every request goes through EUDIPLO's outbound URL policy.
- **Trust marks are not verified** and don't decide trust, and chains with `naming_constraints` are rejected.

Instead of resolving chains itself, EUDIPLO can hand this to an external trust engine (`FEDERATION_RESOLVER=http`). It still checks that the answer ends at the trust anchor's configuration signed with one of your registered keys.

The same trust anchors also protect issuance: with a `federation` block in the issuance configuration, an external authorization server must be a federation entity whose chain leads to one of them before EUDIPLO talks to it.

### Publish your own entity configuration

To be trusted by federation verifiers, a tenant becomes a leaf entity:

1. **Create a federation key** (key chain usage type `federation`). It only signs the entity configuration; credentials and status lists keep their own keys.
2. **Get registered by your superior.** Your trust anchor or an intermediate needs your entity ID and the public federation key for the subordinate statement about you. Register the trust anchor in EUDIPLO too.
3. **Describe your entity** in the `federation` block of the issuance configuration:

```json
{
  "federation": {
    "entityId": "https://eudiplo.example.com/issuers/membership-demo",
    "trustAnchors": [
      {
        "entityId": "https://ta.example.org",
        "entityConfigurationUri": "https://ta.example.org/.well-known/openid-federation"
      }
    ],
    "entityTypes": ["openid_credential_issuer", "openid_credential_verifier"],
    "authorityHints": ["https://ta.example.org"],
    "entityMetadata": { "organization_name": "Example Membership" },
    "includeTrustChain": false
  }
}
```

EUDIPLO then serves the signed entity configuration at:

```http
GET /issuers/{tenantId}/.well-known/openid-federation
```

Set `entityId` to `{PUBLIC_URL}/issuers/{tenantId}`, so a federation finds it at `{entityId}/.well-known/openid-federation`. EUDIPLO builds the metadata from what it serves anyway: the credential issuer metadata with the public keys of your attestation and status list key chains, and with `openid_credential_verifier` the keys your presentation requests are signed with. It signs the configuration again within a minute when a key is created or rotated. Trust marks issued to you go into `trustMarks` and are published as given.

[![EUDIPLO in a federation, two roles. As issuer: the tenant publishes its entity configuration at /issuers/{tenantId}/.well-known/openid-federation, the trust anchor publishes a subordinate statement about it, and credentials are SD-JWT VCs with iss set to the entity ID and a kid header instead of x5c. A federation verifier resolves the chain and finds the kid in the metadata. As verifier: a wallet presents an SD-JWT VC, EUDIPLO resolves the issuer's chain to a registered trust anchor named in trusted_authorities, takes the key by kid from the resolved metadata and checks the status list against the same metadata.](/blog/openid-federation/5-eudiplo-roles.svg)](/blog/openid-federation/5-eudiplo-roles.svg)

Two more options use your federation identity:

- **Credentials signed for federation.** Set a credential configuration's `sdJwtTrustFormat` to `federation`. EUDIPLO sets `iss` to your entity ID and a `kid` header instead of `x5c`. With `includeTrustChain`, the credential also carries your trust chain in a header, so a verifier has it at hand.
- **Presentation requests with a federation client identifier.** With `openid_credential_verifier` in `entityTypes`, a request can use `"clientIdScheme": "openid_federation"`. The wallet then sees `openid_federation:<entityId>` and takes your verifier metadata from your trust chain. Note that wallets then encrypt responses to the tenant's long-lived encryption key published there, instead of a key that exists only for one session.

EUDIPLO is always a leaf. It doesn't act as a trust anchor or intermediate and issues no subordinate statements.

## Takeaways

- One central list means one operator who has to know and process every unit of every organisation. That doesn't scale to thousands of issuers with their own sub-units.
- In OpenID Federation every entity publishes a signed **entity configuration**, and its superior confirms its keys in a **subordinate statement**. Naming a superior in `authority_hints` proves nothing on its own.
- **Trust anchors** sit at the top, **intermediates** in between. Each level only vouches for the level directly below it.
- **Metadata policies** let superiors set rules for everyone below them; **trust marks** add third-party badges.
- A verifier **resolves the chain** up to a trust anchor whose keys it pinned out of band, and uses the resolved metadata to verify the credential.
- In EUDIPLO you register trust anchors with their keys, name them in `trusted_authorities`, and can publish your own entity configuration as a leaf. Federation works for SD-JWT VCs; mDOCs use trust lists.

## Try it yourself

- Reference: [OpenID Federation in EUDIPLO](https://docs.eudiplo.dev/trust/federation), from registering trust anchors to publishing your entity configuration
- Reference: [DCQL queries](https://docs.eudiplo.dev/presentation/dcql), including `trusted_authorities`
- Overview: [Trust](https://docs.eudiplo.dev/trust/), who proves what to whom, and [Trust Lists](https://docs.eudiplo.dev/trust/trust-lists) for the other model
- Specification: [OpenID Federation 1.0](https://openid.net/specs/openid-federation-1_0.html), with trust chain resolution in [Section 10](https://openid.net/specs/openid-federation-1_0.html#section-10)
