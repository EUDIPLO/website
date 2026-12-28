# eudiplo.com

[![Build and Deploy](https://github.com/EUDIPLO/website/actions/workflows/deploy.yml/badge.svg)](https://github.com/EUDIPLO/website/actions/workflows/deploy.yml)
[![Scorecard](https://github.com/EUDIPLO/website/actions/workflows/scorecard.yml/badge.svg)](https://github.com/EUDIPLO/website/actions/workflows/scorecard.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/EUDIPLO/website/badge)](https://scorecard.dev/viewer/?uri=github.com/EUDIPLO/website)

Source of [eudiplo.com](https://eudiplo.com), the website and blog of [EUDIPLO](https://github.com/EUDIPLO/eudiplo). The documentation at [docs.eudiplo.com](https://docs.eudiplo.com) lives in the EUDIPLO repository under `apps/docs`.

The site is built with [Astro](https://astro.build) as static HTML. Fonts are self-hosted (`public/fonts/`, no requests to Google), and no page loads anything from another origin. It moved out of `apps/website` in the EUDIPLO repository; its history came along.

## Layout

| Path | Content |
| --- | --- |
| `src/layouts/Base.astro` | Head, header, navigation and footer of every page. The navigation is the `NAV` list in `src/site.ts`. |
| `src/pages/` | One file per page: home, `use-cases/`, `providers/`, `self-hosting`, `about`, `blog/` (list, post, tag pages, RSS feed) and `404`. |
| `src/home/body.html`, `src/scripts/home.js` | The home page. Its markup is plain HTML that is inserted as is, because the code samples contain braces. |
| `src/content/blog/*.md`, `src/posts.ts` | Blog posts; the published ones and the related posts of each. |
| `src/content/use-cases/*.md` | One use case per file; the front matter fills the cards, the body the detail page. |
| `src/content/providers/*.md`, `src/content/provider-reports/<provider>/*.md`, `src/providers.ts` | Service providers and their half-year reports; the status (new, due, overdue) is worked out at build time. How providers get listed: [PROVIDERS.md](PROVIDERS.md). |
| `src/og.ts`, `src/pages/og/` | Link preview images for blog posts, rendered with the site's fonts by satori and resvg. |
| `src/styles/site.css`, `src/styles/pages.css` | Design tokens and home page sections; subpages and blog. |
| `scripts/announce-posts.mjs` | Announces new posts on Discord after a production deploy. |
| `public/` | Files copied as they are: fonts, images, icons, `robots.txt`. |
| `Dockerfile`, `docker/nginx.conf` | The container image: nginx serving `dist/`, with the response headers and redirects of the site. |
| `deploy/website.container` | The Podman Quadlet unit that runs the image on the server. |

### Write a blog post

Guest authors: [CONTRIBUTING.md](CONTRIBUTING.md#write-for-the-blog) has the rules and the steps; the `/blog` page links to it.

Add `src/content/blog/<slug>.md`; the file name becomes the URL `/blog/<slug>/`.

```markdown
---
title: What 10.1 changes
description: One or two sentences, at most 200 characters. Shown in the list, the feed and link previews.
date: 2026-12-01
tags: [release]
---

Text in Markdown.
```

Optional fields: `author` (default "The EUDIPLO maintainers"), `authorUrl` and `affiliation` (for guest authors: a link on their name and their organization after it), `updated` (date) and `draft: true`, which shows the post in `npm run dev`, in pull request builds and in the preview image only, never in production. `src/content.config.ts` holds the schema; a post that does not match it fails the build. The list, the tag pages, the three newest posts on the home page, the "Read next" list below other posts (by shared tags, then date), the RSS feed (`/blog/rss.xml`, with the full text) and the sitemap pick up the post on their own. When a production deploy publishes a post, it is announced on Discord (see [Deployment](#deployment)).

Every post also gets a link preview image (1200 × 630) at `/og/blog/<slug>.png`, drawn at build time from its title, description, date and first two tags (`src/og.ts`). Keep the title under about 90 characters so it fits on three lines; the description is cut after two lines.

## What is published

`npm run build` runs `astro build`, which writes the pages and `public/` to `dist/`, and then `scripts/build.mjs`, which adds the files that come from an EUDIPLO checkout:

| Path on eudiplo.com | Source |
| --- | --- |
| Pages, `/blog/rss.xml`, `/sitemap-index.xml`, images, fonts, `404.html` | this repository |
| `/.well-known/security.txt` | `security.txt` here; the build adds `Expires` (build date + 360 days) and fails if a `Contact` is missing from `SECURITY.md` of the same EUDIPLO commit as the schemas, so the contacts follow `main` and not the latest release |
| `/install.sh` | `apps/cli/install.sh` in EUDIPLO: in production always from the latest release, in preview from the deployed commit |
| `/schemas/v*/…`, `/schemas/index.json` | `schemas/v*/` in EUDIPLO; the build checks every `$id` and cross-schema `$ref` |

The schema URLs are the `$schema` ids of EUDIPLO configuration files, so they must stay stable. They keep the site's former domain, `https://eudiplo.dev/schemas/…`: EUDIPLO accepts no other host, so that domain has to keep serving them. Pages on eudiplo.dev redirect to eudiplo.com (`docker/nginx.conf`); only `/schemas/`, `/install.sh` and `security.txt` are answered there directly. `docker/nginx.conf` serves them cross-origin with the JSON Schema content type, and `404.html` keeps unknown versions from falling back to the home page. No page or file in `public/` may use `/install.sh`, `/.well-known/` or `/schemas/`; the build fails if one does.

## Local build

```bash
npm ci
git clone --depth 1 https://github.com/EUDIPLO/eudiplo.git eudiplo
npm run serve
```

`npm run dev` starts Astro's development server with live reload for work on pages and posts; it does not need the EUDIPLO checkout and does not serve the installer, the schemas or `security.txt`. Both scripts turn off Astro's telemetry.

`EUDIPLO_DIR` points the build at another EUDIPLO checkout, for example `EUDIPLO_DIR=../eudiplo npm run build`. `EUDIPLO_INSTALLER_DIR` takes the installer from a different checkout, as production does with the latest release.

## Deployment

The site runs as a container: `Dockerfile` copies the built `dist/` into an unprivileged nginx image listening on port 8080; TLS is up to the reverse proxy in front of it. To try it locally after `npm run build`:

```bash
docker build -t eudiplo-website .
docker run --rm -p 8080:8080 eudiplo-website
```

`.github/workflows/deploy.yml` builds the site, builds and smoke-tests the image, and pushes it to `ghcr.io/eudiplo/website` with the tag of the environment (`production`, which is also `latest`, or `preview`) and an immutable `<environment>-<run id>` tag:

| Trigger | Environment | EUDIPLO commit |
| --- | --- | --- |
| Push to `main` here | production | head of `main` |
| `eudiplo-production` dispatch (EUDIPLO's *Versioned Release*, also with `deploy_site_only`) | production | the released commit |
| Monthly schedule | production | head of `main` (keeps `security.txt` from expiring) |
| `eudiplo-preview` dispatch (every push to EUDIPLO `main`) | preview | that commit |
| Pull request | build only (site and image, nothing pushed) | head of `main` |
| Manual run | chosen | chosen commit or tag, default head of `main` |

The server updates itself: the site runs there as a rootless Podman Quadlet unit with `AutoUpdate=registry`, and `podman-auto-update.timer` checks every five minutes whether `production` points at a new image. If so, it pulls it and restarts the unit, which waits for the container's health check (`Notify=healthy`); a container that does not get healthy is rolled back to the previous image. Preview images are only pushed, not deployed. To go back to an older build, see [Roll back](#roll-back).

Schema versions are append-only: EUDIPLO's CI refuses changes to a snapshot once a release shipped it, and never removes one. So `main` serves every released version. It can also serve a version that no release has shipped yet; such a snapshot may still change before its release, exactly like the files the `main` pre-release of the CLI writes with it. Production already served v4 and v5 when the site moved here, although no release had shipped them yet, so building the schemas from the latest release would take them offline. Every EUDIPLO commit the workflow builds from must be on `main`; the installer never comes from an unreleased commit in production.

Pushing the image needs no secret: the workflow's own token has *packages: write*. The server pulls the `production` tag; if the package is private, it needs a token with *read:packages*. Required secrets: `WEBSITE_APP_PRIVATE_KEY` in the `website-deploy` environment of EUDIPLO/eudiplo (deployments limited to `main`). EUDIPLO sends its dispatch events with a short-lived token of the org-owned GitHub App `eudiplo-website-deploy`, which is installed on this repository only with *Contents: write*. That permission could also push to `main`, which deploys production, so `main` is protected by a ruleset (pull request and review) that the App cannot bypass.

### Server

The server runs Podman (rootless, with lingering enabled for the user) and Traefik on the network `root_tr`, which terminates TLS and gets the certificate from Let's Encrypt with the resolver `myresolver`; `deploy/website.container` assumes both. To install or update the unit, as that user:

```bash
mkdir -p ~/.config/containers/systemd/website
cp deploy/website.container ~/.config/containers/systemd/website/
systemctl --user daemon-reload
systemctl --user restart website.service
systemctl --user enable --now podman-auto-update.timer
```

`podman auto-update --dry-run` shows whether an update is pending, `journalctl --user -u podman-auto-update` what the timer did. If the `website` package on GHCR is private, log in once with a token that has only *read:packages* (`podman login ghcr.io`); a public package needs nothing. The unit serves eudiplo.dev and eudiplo.com, each with its own router and certificate. Auto-update only replaces the image, so a change to the unit has to be copied to the server again as above. Let's Encrypt issues a certificate only once its domain points at the server; after changing DNS, restart `website.service` so Traefik asks again.

### Roll back

Every production image also carries the tag `production-<run id>`. Pin one in the unit (`Image=ghcr.io/eudiplo/website:production-<run id>`), then `daemon-reload` and restart; auto-update leaves a pinned run tag alone, as it never changes. Put `production` back once a fixed build is out.

### Announcements

New posts are announced after approval. Before a production deploy, `scripts/announce-posts.mjs` compares the built feed with the live one and lists the posts that are not live yet on the run page. After the build, the `announce` job waits for a reviewer of the GitHub environment `announce`, so the live post can be checked first (give the server five minutes to pick up the image). Once approved, it posts each new post to the Discord webhook in that environment's secret `DISCORD_BLOG_WEBHOOK`, as one card with the title, description, link preview image, tags and date. A rejected or expired approval announces nothing, and a later deploy does not offer the same posts again. Deploys without new posts skip the job. Further channels, such as email, are further steps of that job, with their secrets in the same environment.

Set up the environment before the first deploy with a new post: under *Settings → Environments*, create `announce` with *Required reviewers* and the deployment branch `main`, and add the secret `DISCORD_BLOG_WEBHOOK` there (Discord: *Server Settings → Integrations → Webhooks*). Without the environment, GitHub creates it on the first run without any protection rule, and the job then fails for lack of the secret instead of waiting for approval.

## OpenSSF Scorecard

`.github/workflows/scorecard.yml` runs the [OpenSSF Scorecard](https://scorecard.dev) checks on every push to `main`, once a week and whenever branch protection changes, as EUDIPLO does. The results show up under *Security → Code scanning* and are published to the Scorecard API; the badge above links to the [viewer](https://scorecard.dev/viewer/?uri=github.com/EUDIPLO/website), which explains the score of each check. The workflow needs no secret: the Branch-Protection check reads the rulesets on `main` with the workflow's own token.

The API accepts the results only from a workflow that keeps its [restrictions](https://github.com/ossf/scorecard-action#workflow-restrictions), for example no `run` step in the job; the comment at the top of the workflow lists them. Pin every action to a full commit SHA, as both workflows do, or the Pinned-Dependencies check drops.

## Contributing

Same rules as EUDIPLO: see its [contributing guide](https://github.com/EUDIPLO/eudiplo/blob/main/CONTRIBUTING.MD). Commits are signed off (`git commit -s`, DCO). Keep claims on the page verifiable in EUDIPLO's code or documentation.

## License

[Apache License 2.0](LICENSE), except the blog: posts in `src/content/blog/` and their illustrations in `src/assets/blog/` are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), unless a post names another license for an image. The fonts are under the SIL Open Font License; see `fonts/OFL-*.txt`.
