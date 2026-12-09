# Contributing

This repository holds [eudiplo.dev](https://eudiplo.dev). Fixes to pages, typos and broken links are welcome as pull requests. For EUDIPLO itself, see the [EUDIPLO repository](https://github.com/EUDIPLO/eudiplo).

## Write for the blog

The blog takes guest posts from people who build with EUDIPLO or work on the EU Digital Identity Wallet. Every post is tied to EUDIPLO: a reader should come away knowing how to do something with it, or what it means for their own setup. A post arrives as a pull request; the maintainers review it, may ask for changes, and choose when it goes live.

Not sure whether your idea fits? Open an issue or ask on [Discord](https://discord.gg/5Q4bgBQABa) with a few lines on the topic before you write the whole post.

### What fits

- **Concepts with EUDIPLO in practice.** Explain a part of the wallet ecosystem, such as status lists, trust lists or presentation definitions, and then show how it works in EUDIPLO: the configuration, the API calls, what EUDIPLO checks for you and what is left to you.
- **Experience reports.** How you integrated, deployed or run EUDIPLO, and what you learned.
- **Tutorials and guides** that go beyond the [documentation](https://docs.eudiplo.dev).
- **Ecosystem news** (a specification change, a pilot, a national wallet) when the post says what it means for people running EUDIPLO.

### What does not

- Posts where EUDIPLO is missing or only mentioned in passing, such as a general explainer with a link at the end. Those fit better on your own blog.
- Product pitches, press releases and posts whose main point is to sell something.
- Posts already published elsewhere, unless the maintainers agree to a republication, which then links to the original.

### Rules

1. **Say who you are.** Your name goes on the post. Name the organization you work for in `affiliation`, and say in the post when it is about your own product, your employer or a client.
2. **Your own work.** You wrote the text and hold the rights to every image, or the image is under a license that allows its use here; name the source and license below the image. By opening the pull request you agree that the post is published under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), like every post on the blog: anyone may share and adapt it if they credit you. Images are under CC BY 4.0 too, unless the text below them names another license.
3. **AI tools.** You may use them, but you are responsible for every sentence and every fact. Say in the pull request how you used them.
4. **Accurate and checkable.** Link to specifications, releases and sources for claims. Code samples must work with a current release of EUDIPLO; name the version.
5. **Plain links.** No tracking parameters, no affiliate links, no link shorteners, and no embeds that load content from another site (the site loads nothing from other origins).
6. **No personal data.** No real credentials, keys, tokens or personal data in text, code or screenshots.
7. **Editing.** The maintainers may edit the post for length, clarity and style, set or change tags, and decline or take down a post. They set the publication date; a merged post goes live with the next deploy and is announced on the project's Discord.

### How to submit

1. Fork this repository and add `src/content/blog/<slug>.md`. The file name becomes the URL `/blog/<slug>/`, so keep it short, lowercase and with hyphens.
2. Start the file with this front matter:

   ```markdown
   ---
   title: How we verify age at the door with EUDIPLO
   description: One or two sentences, at most 200 characters. Shown in the list, the feed and link previews.
   date: 2027-01-15
   author: Jane Doe
   authorUrl: https://example.com/jane
   affiliation: Example GmbH
   tags: [guide]
   draft: true
   ---
   ```

   Keep `draft: true` until the review is done; the maintainers remove it when they schedule the post. Use the existing [tags](https://eudiplo.dev/blog/) where they fit. `authorUrl` and `affiliation` are optional.
3. An illustration is optional: put it in `src/assets/blog/` (`.webp`, `.png` or `.jpg`, at least 1200 px wide) and add `image: { src: <file name>, alt: <description> }`. Alt text is required.
4. Run `npm ci` and `npm run dev`, and read the post at `http://localhost:4321/blog/<slug>/`. `npm run build` must pass; the build checks the front matter.
5. Commit with `git commit -s`. The sign-off line (`Signed-off-by: Your Name <you@example.com>`) certifies the [Developer Certificate of Origin](https://developercertificate.org): that you wrote the post or have the right to submit it. A check on the pull request fails without it; `git commit --amend -s` and a force-push fix the last commit.
6. Open the pull request and fill in the checklist.

The [README](README.md#write-a-blog-post) describes the front matter fields and what the site does with a post in more detail.
