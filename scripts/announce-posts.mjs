// Announces new blog posts. Used by the deploy workflow:
//
//   node scripts/announce-posts.mjs find <built rss.xml> <out.json>
//     Before a production deploy: compares the built feed with the feed that
//     is live on eudiplo.com and writes the posts that are not live yet.
//   node scripts/announce-posts.mjs discord <out.json>
//     In the `announce` job, once approved: posts each of them to the Discord
//     webhook in DISCORD_BLOG_WEBHOOK.
//
// Further channels (email, Mastodon, ...) are further commands that read the
// same file, each run as its own step of the announce job.
//
// Comparing feeds rather than commits also catches a draft that is published
// later and several commits deployed at once. If the live feed cannot be read,
// nothing is announced, so a hiccup never re-announces every post.
import { readFile, writeFile } from "node:fs/promises";

// LIVE_FEED_URL only exists for local tests of this script.
const LIVE_FEED = process.env.LIVE_FEED_URL ?? "https://eudiplo.com/blog/rss.xml";

const decode = (text) =>
  text
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&");

// The items of a feed written by @astrojs/rss.
function items(xml) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => {
    const field = (name) => {
      const match = item.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
      return match ? decode(match[1].replace(/^<!\[CDATA\[|\]\]>$/g, "")).trim() : "";
    };
    const tags = [...item.matchAll(/<category>([\s\S]*?)<\/category>/g)].map(([, tag]) => decode(tag).trim());
    const date = new Date(field("pubDate"));
    return {
      title: field("title"),
      description: field("description"),
      link: field("link"),
      date: Number.isNaN(date.valueOf()) ? undefined : date.toISOString(),
      tags,
    };
  });
}

// The link preview image of a post, drawn at build time (src/pages/og/).
const previewImage = (link) => {
  const url = new URL(link);
  const slug = url.pathname.match(/^\/blog\/([^/]+)\/$/)?.[1];
  return slug ? new URL(`/og/blog/${slug}.png`, url.origin).href : undefined;
};

// One card per post: title, description, preview image, tags and date. The
// text line holds no URL, so Discord does not add a second preview of its own.
function discordMessage(post) {
  const image = previewImage(post.link);
  return {
    content: "New on the EUDIPLO blog",
    embeds: [
      {
        title: post.title.slice(0, 256),
        url: post.link,
        description: `${post.description}\n\n[Read the post →](${post.link})`.slice(0, 4096),
        color: 0x343dff,
        ...(image && { image: { url: image } }),
        ...(post.tags?.length && { footer: { text: post.tags.join(" · ").slice(0, 2048) } }),
        ...(post.date && { timestamp: post.date }),
      },
    ],
    // Titles are text, never pings.
    allowed_mentions: { parse: [] },
  };
}

async function find(builtFeed, out) {
  const built = items(await readFile(builtFeed, "utf8"));
  let live;
  try {
    const response = await fetch(LIVE_FEED, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    live = items(await response.text());
    // An answer that is not the feed would make every post look new.
    if (live.length === 0) throw new Error("no posts in it");
  } catch (error) {
    console.log(`Live feed not readable (${error.message}); no posts will be announced.`);
    await writeFile(out, "[]\n");
    return;
  }
  // By path, not by full URL: a feed that was built for another domain of the
  // site lists the same posts.
  const path = (link) => new URL(link).pathname;
  const known = new Set(live.filter((item) => item.link).map((item) => path(item.link)));
  // Oldest first, so the channel reads in publishing order.
  const fresh = built.filter((item) => item.link && !known.has(path(item.link))).reverse();
  await writeFile(out, `${JSON.stringify(fresh, null, 2)}\n`);
  console.log(fresh.length ? `New posts:\n${fresh.map((post) => `- ${post.link}`).join("\n")}` : "No new posts.");
}

async function discord(file) {
  const posts = JSON.parse(await readFile(file, "utf8"));
  const webhook = process.env.DISCORD_BLOG_WEBHOOK;
  if (posts.length === 0) return;
  // The job only runs once someone approved it, so a missing secret is an
  // error, not something to skip quietly.
  if (!webhook) throw new Error("DISCORD_BLOG_WEBHOOK is not set in the announce environment");
  for (const post of posts) {
    const response = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(discordMessage(post)),
      signal: AbortSignal.timeout(20_000),
    });
    // The webhook URL holds its token, so only the status is logged.
    if (!response.ok) throw new Error(`Discord answered ${response.status} for ${post.link}`);
    console.log(`Announced ${post.link}`);
  }
}

const [command, ...args] = process.argv.slice(2);
if (command === "find" && args.length === 2) await find(...args);
else if (command === "discord" && args.length === 1) await discord(...args);
else {
  console.error("Usage: announce-posts.mjs find <rss.xml> <out.json> | discord <out.json>");
  process.exit(2);
}
