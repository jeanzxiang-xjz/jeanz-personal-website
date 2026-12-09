import type { APIContext } from 'astro';
import { getPosts, getWorks } from '../lib/content';
import { buildLlmsIndexText } from '../lib/geo';
import { normalizeOrigin } from '../lib/seo';

export async function GET(context: APIContext) {
  const origin = normalizeOrigin(context.site);
  const [works, posts] = await Promise.all([getWorks(), getPosts()]);
  const body = buildLlmsIndexText(origin, works, posts);

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
