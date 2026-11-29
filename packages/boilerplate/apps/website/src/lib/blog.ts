import { getCollection } from 'astro:content';

export const BLOG_PAGE_SIZE = 6;

export async function getPublishedPosts() {
  const posts = await getCollection('blog', ({ data }) => !data.draft);
  return posts.sort(
    (a, b) =>
      b.data.date.localeCompare(a.data.date, 'en') ||
      a.id.localeCompare(b.id, 'en'),
  );
}

export function formatPostDate(date: string) {
  return new Intl.DateTimeFormat('en', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}
