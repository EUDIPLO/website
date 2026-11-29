// Announces new blog posts. Used by the deploy workflow:
//
//   node scripts/announce-posts.mjs find <built rss.xml> <out.json>
//     Before a production deploy: compares the built feed with the feed that
//     is live on eudiplo.dev and writes the posts that are not live yet.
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
const LIVE_FEED = process.env.LIVE_FEED_URL ?? "https://eudiplo.dev/blog/rss.xml";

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
    return { title: field("title"), description: field("description"), link: field("link") };
  });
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
  const known = new Set(live.map((item) => item.link));
  // Oldest first, so the channel reads in publishing order.
  const fresh = built.filter((item) => item.link && !known.has(item.link)).reverse();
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
      body: JSON.stringify({
        content: `New on the EUDIPLO blog: ${post.link}`,
        embeds: [{ title: post.title.slice(0, 256), description: post.description.slice(0, 4096), url: post.link }],
        // Titles are text, never pings.
        allowed_mentions: { parse: [] },
      }),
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
