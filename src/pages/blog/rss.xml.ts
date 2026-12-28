import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { render } from "astro:content";
import { getPosts } from "../../posts";
import { SITE } from "../../site";

// Feed readers resolve relative links inconsistently, so links and images of
// the post body point to the site with their full URL.
const absolute = (html: string, site: URL) =>
  html.replace(/(\s(?:href|src))="\/(?!\/)/g, `$1="${new URL("/", site).href}`);

export async function GET(context: APIContext) {
  const site = context.site!;
  const posts = await getPosts();
  const container = await AstroContainer.create();
  const items = await Promise.all(
    posts.map(async (post) => {
      const { Content } = await render(post);
      const content = absolute(await container.renderToString(Content), site);
      return {
        title: post.data.title,
        description: post.data.description,
        content,
        pubDate: post.data.date,
        categories: post.data.tags,
        link: `/blog/${post.id}/`,
        // The id of a post, not a link. It stays on the former domain, so that
        // feed readers do not show every older post as new.
        customData: `<guid isPermaLink="false">https://eudiplo.dev/blog/${post.id}/</guid>`,
      };
    }),
  );
  return rss({
    title: "EUDIPLO blog",
    description:
      "News from the EUDIPLO project: releases, guides and notes on building for the EU Digital Identity Wallet.",
    site,
    trailingSlash: true,
    items,
    customData: `<language>en</language><copyright>Posts licensed under ${SITE.postLicense.name}: ${SITE.postLicense.url}</copyright>`,
  });
}
