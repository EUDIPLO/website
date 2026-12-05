import type { APIContext } from "astro";
import type { CollectionEntry } from "astro:content";
import sharp from "sharp";
import { OG_SIZE, renderOgImage } from "../../../og";
import { getPosts, postImage } from "../../../posts";
import { formatDate } from "../../../site";

// One link preview image per blog post: /og/blog/<slug>.png. A post with an
// illustration uses it, fitted whole into 1200 x 630 on its own background
// colour; the others get a drawn card with the title.
export async function getStaticPaths() {
  const posts = await getPosts();
  return posts.map((post) => ({ params: { id: post.id }, props: { post } }));
}

export async function GET({ props }: APIContext<{ post: CollectionEntry<"blog"> }>) {
  const illustration = postImage(props.post);
  if (illustration) {
    const png = await fitIllustration(illustration.file);
    return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
  }
  const { title, description, date, tags } = props.post.data;
  const png = await renderOgImage({
    section: "Blog",
    title,
    description,
    meta: [formatDate(date), ...tags.slice(0, 2)],
    address: "eudiplo.dev/blog",
  });
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
}

// Letterbox the picture with the colour of its top-left pixel, so nothing in
// it is cropped away.
async function fitIllustration(file: string) {
  const { data } = await sharp(file).extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
  const [r, g, b] = data;
  return sharp(file)
    .resize({ ...OG_SIZE, fit: "contain", background: { r, g, b } })
    .png({ compressionLevel: 9, palette: true, quality: 90 })
    .toBuffer();
}
