import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import { site } from "../../site";
import { en } from "../../i18n/en";

export async function GET() {
  const posts = (await getCollection("blog")).sort(
    (a, b) => b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf(),
  );
  return rss({
    title: en.blog.feedTitle(site.name),
    description: site.description,
    site: site.url,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.publishedAt,
      link: `/blog/${post.id}/`,
    })),
  });
}
