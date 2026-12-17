# Service providers

Companies that offer services around EUDIPLO and contribute back to the project are listed at [eudiplo.dev/providers](https://eudiplo.dev/providers/). There are no targets: any contribution counts, such as code, documentation, maintenance of dependencies, testing, security work, talks and webinars, or help for other users. What a provider commits to is a short public report every half-year.

The overview shows providers in random order, shuffled on every visit, so no position is a ranking. Prices and customers are not published. LF Decentralized Trust membership is a separate path and not required.

## Get listed

Open a pull request with:

1. `src/content/providers/<your-company>.md`, your profile (template below). The file name becomes the URL `/providers/<your-company>/`.
2. Your logo in `public/providers/`, as SVG (preferred), PNG or WebP. Add a second file for the dark theme if your logo is dark; without it, the logo is shown on a white plate there.

```markdown
---
name: Example GmbH
summary: One to three sentences about your EUDIPLO services, at most 240 characters. Shown on the card.
website: https://example.com/
offer: https://example.com/eudiplo   # optional: your own page about EUDIPLO
contact: eudiplo@example.com         # optional: email address or URL of a contact page
logo: example.svg
logoDark: example-dark.svg           # optional
services: [support, integration]     # verification, issuance, support, integration, development, hosting, training, consulting, security
languages: [en, de]                  # ISO 639-1 codes
location: Germany
since: 2026-12-09                    # the day you are listed
---

A few paragraphs about what you offer around EUDIPLO. Markdown.
```

## Report every half-year

Reports cover fixed half-years: H1 is January to June, H2 is July to December. A report is due three months after its half-year ends: by 30 September for H1 and by 31 March for H2. Your first report is for the half-year in which you were listed. A few bullet points are enough.

Add `src/content/provider-reports/<your-company>/<year>-h<1|2>.md`:

```markdown
---
provider: example-gmbh          # file name of your profile, without .md
period: 2027-H1
published: 2027-07-20
contributed:
  - type: code                  # code, docs, dependencies, testing, security, events, community, other
    text: Support for the Token Status List in the presentation flow
    href: https://github.com/EUDIPLO/eudiplo/pull/123   # optional
  - type: events
    text: Webinar "Age verification with EUDIPLO"
planned:
  - type: docs
    text: Cookbook for running EUDIPLO with an HSM
---

Optional notes in Markdown.
```

The site shows the status of each provider: new, report published, report due, or report overdue. A missing report stays visible as "No report published" on your page.

Reports are never removed. If you stop offering services, add `until: <date>` to your profile: you move to "Former service providers", and your page and reports stay online.

Every change goes through a pull request, so the history of each profile and report is public. Questions: [Discord](https://discord.gg/5Q4bgBQABa).
