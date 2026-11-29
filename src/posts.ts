import { getCollection, type CollectionEntry } from "astro:content";

type Post = CollectionEntry<"blog">;

// Published posts, newest first. Drafts show up in `astro dev` only.
export async function getPosts() {
  const posts = await getCollection(
    "blog",
    ({ data }) => import.meta.env.DEV || !data.draft,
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
