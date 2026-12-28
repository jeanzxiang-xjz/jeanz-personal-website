import { getCollection, type CollectionEntry } from 'astro:content';

export type Work = CollectionEntry<'works'>;
export type Post = CollectionEntry<'posts'>;

export const KIND_LABEL: Record<Work['data']['kind'], string> = {
  product: '独立产品',
  tool: '开发工具',
  skill: 'Skill',
  site: '网站',
};

/** 草稿只在本地开发时可见，正式构建时不会生成页面 */
const visible = (entry: { data: { draft: boolean } }) => !import.meta.env.PROD || !entry.data.draft;

export async function getWorks(): Promise<Work[]> {
  const works = await getCollection('works', visible);
  return works.sort((a, b) => a.data.order - b.data.order);
}

export async function getPosts(): Promise<Post[]> {
  const posts = await getCollection('posts', visible);
  const byDateDesc = posts.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
  // 同一系列整体保持最新日期所在的排序位置，系列内部按 seriesPart 升序（如：上 → 下）
  const result = [...byDateDesc];
  const indicesBySeries = new Map<string, number[]>();
  result.forEach((post, index) => {
    const key = post.data.series;
    if (!key) return;
    const list = indicesBySeries.get(key) ?? [];
    list.push(index);
    indicesBySeries.set(key, list);
  });
  for (const indices of indicesBySeries.values()) {
    if (indices.length < 2) continue;
    const sorted = indices
      .map((i) => result[i])
      .sort((a, b) => (a.data.seriesPart ?? Infinity) - (b.data.seriesPart ?? Infinity));
    indices.forEach((pos, idx) => {
      result[pos] = sorted[idx];
    });
  }
  return result;
}

const dateFormatter = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });

export const formatDate = (date: Date) => dateFormatter.format(date);
export const isoDate = (date: Date) => date.toISOString().slice(0, 10);

/** 估算中英文混排正文与内嵌可视化组件的阅读时长（分钟） */
export function estimateReadingTime(body: string | undefined): number {
  if (!body) return 1;
  const componentCount = (body.match(/<[A-Z][A-Za-z0-9]*\b/g) ?? []).length;
  const stripped = body
    .replace(/^---[\s\S]*?---\s*/, '')
    .replace(/^import\s+.*$/gm, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '');
  const cjkCount = (stripped.match(/[\u4e00-\u9fff\u3040-\u30ff]/g) ?? []).length;
  const latinWords = (stripped.replace(/[\u4e00-\u9fff\u3040-\u30ff]/g, ' ').match(/[A-Za-z0-9_.-]+/g) ?? []).length;
  const minutes = (cjkCount + componentCount * 360) / 450 + latinWords / 220;
  return Math.max(1, Math.round(minutes));
}
