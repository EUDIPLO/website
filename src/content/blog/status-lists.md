---
title: "How do you take back a credential that lives on someone's phone?"
description: "Status lists explained from scratch: why a signed credential can't be recalled, why the obvious fixes fail, and how EUDIPLO revokes and suspends credentials."
date: 2026-12-10
tags: [status-list, revocation, deep-dive, eudi-wallet]
image:
  src: status-lists.webp
  alt: "Illustration: A board of tiles stands for a status list, with two tiles marked revoked with a red cross and one paused in orange. A credential on a phone points to its own tile, which shows a green check, while Diplo watches."
draft: true
---

Picture a plastic membership card from your sports club. When you cancel your membership, the card stays in your wallet. Nothing on the card changes. A partner gym that only looks at the card sees a valid member.

Digital credentials in the EU Digital Identity (EUDI) Wallet have the same problem. In this post we look at why the problem exists, why the obvious fixes don't work, and how a small idea called a **status list** solves it. At the end we show how EUDIPLO does the work for you.

## The problem: a signed credential does not change

A digital credential, such as a membership, a diploma or a driving licence, is a set of data that the **issuer** signs and gives to the holder's wallet. Later the holder shows it to a **verifier**. The verifier checks the signature and knows that the data really comes from the issuer and has not been changed.

The verifier does **not** have to call the issuer to do that check. That is the whole point: credentials work offline, scale to millions of checks and don't tell the issuer where you use them.

But it has a cost. Once issued, the credential is fixed. Its signature stays valid even when the real world changes:

- a membership or subscription ends,
- an employee leaves the company,
- a driving licence is suspended,
- the phone is stolen, or the wallet app turns out to be insecure,
- the data was wrong, or the credential was obtained by fraud,
- the issuer's signing key leaks.

[![The issuer knows the membership has ended, but the credential on the phone still has a valid signature](/blog/status-lists/01-the-problem.svg)](/blog/status-lists/01-the-problem.svg)

An expiry date helps a little, but it only says when a credential runs out at the latest. The issuer needs a way to say **"this credential is no longer valid, starting now"**, and the verifier needs a way to find out.

## Three obvious answers, and why they fall short

[![Three naive approaches: ask the issuer every time, publish revoked IDs, or issue short-lived credentials](/blog/status-lists/02-naive-approaches.svg)](/blog/status-lists/02-naive-approaches.svg)

**A. Ask the issuer during every check.** The verifier sends "is credential X still valid?" to the issuer. It works, but now the issuer learns *who* is using their credential, *where* and *when*. A sports club would know which bar you went to on Friday night. That is exactly the kind of tracking digital identity in the EU is meant to prevent. On top of that, every check fails when the issuer's server is down.

**B. Publish a list of revoked credentials.** This is how classic certificate revocation lists (CRLs) work. The verifier downloads the list and looks up the credential. That is much better for privacy, but each entry is a long identifier, so the list keeps growing. And a plain list of IDs only knows "revoked", with no way to pause a credential.

**C. Make credentials expire after a day.** If you can't revoke, just re-issue constantly. Now every wallet has to fetch a fresh credential every day, and a user who is offline on the wrong day has no valid credential at all. The issuer has to sign millions of credentials daily.

What we want is the privacy of B, a size much smaller than B, and no constant re-issuing as in C.

## The idea: one bit per credential

A **status list** is a long row of bits, published by the issuer. Each credential gets its own position in that row, and it carries two things with it:

- `uri`: where the list can be downloaded,
- `idx`: its position in the list.

To check a credential, the verifier downloads the list and looks at the bit at that position. `0` means valid, `1` means revoked.

[![A status list is a row of bits; Alice's credential points to position 6, which is 1 (revoked); Bob's points to position 9, which is 0 (valid)](/blog/status-lists/03-bitstring.svg)](/blog/status-lists/03-bitstring.svg)

This is standardised by the IETF as the [Token Status List](https://datatracker.ietf.org/doc/draft-ietf-oauth-status-list/). It is used for revocation across the EUDI Wallet ecosystem, for SD-JWT VC credentials as well as ISO mdoc credentials (for example the mobile driving licence).

Inside a credential the reference looks like this:

```json
"status": {
  "status_list": {
    "idx": 4711,
    "uri": "https://issuer.example.com/status-list/3f1c"
  }
}
```

A list is tiny. 100,000 credentials at one bit each are 12.5 KB, and because almost all bits are `0`, the list compresses down to a few kilobytes or less. The issuer signs the whole list, so nobody can fake it on the way. The signed list is called a **status list token**, either a JWT or, for mdoc, a CWT.

## How a check works, step by step

[![Sequence: issuer issues credential with uri and idx, publishes signed list; wallet presents; verifier fetches the list and reads the bit](/blog/status-lists/04-flow.svg)](/blog/status-lists/04-flow.svg)

1. The issuer issues the credential with `uri` and `idx` inside. Both are covered by the signature, so the holder cannot point to a different position.
2. The issuer publishes the signed list at the `uri`. After a status changes, a new version of the list is signed, right away or when the old one expires.
3. The holder presents the credential to a verifier, as usual.
4. The verifier downloads the list from `uri`.
5. It gets back the signed status list token.
6. It checks the token's signature and reads the bit at `idx`.

The wallet is not involved in steps 4 to 6, and the verifier never tells the issuer *which* credential it is checking.

## Why this is good for privacy: hiding in the crowd

Every verifier downloads the **same** file, whether it checks Alice, Bob or anyone else on that list. The issuer only sees "someone downloaded list 3f1c". This is called *herd privacy*: the bigger the list, the bigger the crowd you hide in.

[![Many verifiers download the same list; the issuer's log only shows list downloads, not which credential was checked; positions are assigned randomly](/blog/status-lists/05-herd-privacy.svg)](/blog/status-lists/05-herd-privacy.svg)

Two details make the crowd work:

- **Random positions.** If positions were handed out in order (1, 2, 3, …), a position would reveal when a credential was issued, and neighbouring positions would likely belong to people who signed up together. EUDIPLO assigns positions in random order.
- **Big enough lists.** A list with ten entries hides nobody. EUDIPLO's lists hold 10,000 entries by default and can go up to a million.

There is one honest limitation. The pair `uri` + `idx` is unique to a credential. If you show the **same** credential to two verifiers, they could compare notes and see that it was the same credential. Wallets avoid this with *batch issuance*: they receive several copies of a credential, each with its own position, and use a different copy for each verifier. Revoking the credential then revokes the whole batch.

## Revoked or just paused? More bits per entry

Sometimes you don't want to end a credential for good. A driving licence may be suspended for three months, or an employee goes on a long leave. With **two bits per entry**, a status list can say more than "valid" or "revoked":

[![With 1 bit: 0 valid, 1 revoked. With 2 bits: 0 valid, 1 revoked, 2 suspended](/blog/status-lists/06-bits-per-entry.svg)](/blog/status-lists/06-bits-per-entry.svg)

| Value | Meaning |
| --- | --- |
| `0` | valid |
| `1` | revoked, final |
| `2` | suspended, can be lifted again |

The trade-off is that the list doubles in size, so the number of bits is decided when a list is created. If you think you will ever need suspension, choose two bits *before* you issue.

## How fresh is the answer?

A status list token has a lifetime (`ttl`). Verifiers may cache it until it expires, and that saves a download for every single check. It also means a revocation does not reach every verifier at the same second.

[![Timeline: with the default, a revocation at 10:20 becomes visible with the next list at 11:00; with immediateUpdate, fresh downloads see it right away, but cached copies can last until 11:00](/blog/status-lists/07-timeline.svg)](/blog/status-lists/07-timeline.svg)

- By default, EUDIPLO signs a new list when the old one expires (after one hour by default). A revocation becomes visible within that hour.
- With `immediateUpdate`, EUDIPLO signs a new list after every change. A verifier that downloads the list sees the revocation at once; a verifier that cached the previous list sees it when that copy expires.

So the lifetime is a dial: shorter means faster revocation, longer means fewer downloads and less load. A one-hour delay is fine for a gym membership, but not for a stolen identity document.

## Status lists in EUDIPLO

EUDIPLO handles both sides of a status list: it publishes them as an issuer and checks them as a verifier.

### As an issuer

**Turn it on per credential type.** Set `statusManagement: true` on a credential configuration. From then on, every credential of that type gets a position in a status list. EUDIPLO creates, fills, signs and serves the lists; you never deal with bits or positions.

**Revoke the way your business thinks.** You rarely know a list position, but you know a person, an order or an incident. EUDIPLO lets you change the status:

- per issuance session: "revoke what we issued in this session",
- per reference, your own ID such as a customer or order number: `POST /api/session/revoke-by-reference` with `{ "reference": "order-4711", "status": 1, "reason": "subject_request" }`,
- in bulk, after an incident: "revoke everything signed with this key" or "everything of this type issued last week", as a background job.

**Know why it happened.** Every change records who requested it and, if you give them, a reason (for example `subject_request`, `fraud` or `security_compromise`) and a comment. None of this is published in the list; it goes into the audit log, so you can answer "why was this credential revoked?" a year later.

**Let EUDIPLO revoke for you.** Some revocations follow rules, and EUDIPLO can apply them automatically:

- keep only one active credential per person, and revoke the old one when a new one is issued,
- revoke credentials when the wallet they were issued to is revoked by its provider,
- revoke credentials when the disclosure policy built into them changes.

**Keep lists online when you are not.** If verifiers can't download your list, they can't check your credentials. EUDIPLO can push every signed list to S3-compatible object storage. Set a public URL for it, and lists created from then on are fetched from there. Verifiers keep getting them while EUDIPLO itself is under load, or down, until the last pushed copy expires.

**Point in time.** EUDIPLO records every published list with its hash. If a verifier asks "was this credential valid when I checked it on Tuesday?", you can find out which revocations the list they held contained.

### As a verifier

When EUDIPLO verifies a presented credential, it follows the status reference, downloads and checks the list and rejects revoked or suspended credentials. With `statusCheckMode` you decide what happens if a list cannot be downloaded:

- `strict` (default): the check fails. Safe, but you depend on the issuer's availability.
- `best_effort`: the credential is accepted if the list can't be reached, but rejected when it is reachable and says revoked.
- `disabled`: no status check.

EUDIPLO also checks the status of **wallet attestations**. Wallet providers use status lists to revoke wallet installations that are compromised, so an issuer running EUDIPLO doesn't hand out credentials to a wallet that should no longer be trusted.

## Takeaways

- A signed credential can't change after it is issued, so revocation needs a separate channel.
- Asking the issuer each time breaks privacy; very short-lived credentials break usability.
- A status list gives each credential one position in a signed, compressed row of bits, which every verifier downloads in full.
- Random positions and large lists keep the issuer from learning which credential was checked.
- Two bits per entry add "suspended"; the list's lifetime decides how fast a change reaches verifiers.
- In EUDIPLO it is one setting to turn on, and you revoke by session, by your own reference or in bulk.

## Try it yourself

- Cookbook: [Issue a revocable credential](https://docs.eudiplo.dev/cookbooks/revocable-credentials)
- Reference: [Revoke and suspend credentials](https://docs.eudiplo.dev/issuance/revocation)
- Specification: [IETF Token Status List](https://datatracker.ietf.org/doc/draft-ietf-oauth-status-list/)
