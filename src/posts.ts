import type { ImageMetadata } from "astro";
import { SHOW_DRAFTS } from "./drafts";
import { getCollection, type CollectionEntry } from "astro:content";

type Post = CollectionEntry<"blog">;

// Published posts, newest first. Drafts show up in `astro dev` and preview deploys only.
export async function getPosts() {
  const posts = await getCollection(
    "blog",
    ({ data }) => SHOW_DRAFTS || !data.draft,
  );
  return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

// Up to `count` other posts to read next: the ones that share the most tags
// with `post` first, newer before older. `posts` must be sorted newest first,
// as getPosts returns them; the sort is stable, so ties keep that order.
export function relatedPosts(post: Post, posts: Post[], count = 3) {
  const tags = new Set(post.data.tags);
  const shared = (other: Post) => other.data.tags.filter((tag) => tags.has(tag)).length;
  return posts
    .filter((other) => other.id !== post.id)
    .map((other) => ({ other, score: shared(other) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map(({ other }) => other);
}

// Post illustrations live in src/assets/blog/ so Astro can resize them.
const images = import.meta.glob<ImageMetadata>("./assets/blog/*.{png,jpg,jpeg,webp}", {
  eager: true,
  import: "default",
});

// The illustration of a post, if it has one: the image to pass to <Image>, its
// alt text, and its file path for the link preview.
export function postImage(post: Post) {
  const image = post.data.image;
  if (!image) return undefined;
  const src = images[`./assets/blog/${image.src}`];
  if (!src) throw new Error(`${post.id}: no image src/assets/blog/${image.src}`);
  return { src, alt: image.alt, file: `src/assets/blog/${image.src}` };
}
