import type { APIContext } from 'astro';
import { normalizeOrigin } from '../lib/seo';

const AI_AND_SEARCH_AGENTS = [
  'Googlebot',
  'Bingbot',
  'Baiduspider',
  'OAI-SearchBot',
  'ChatGPT-User',
  'GPTBot',
  'ClaudeBot',
  'Claude-SearchBot',
  'PerplexityBot',
  'Google-Extended',
  'Applebot-Extended',
  'Bytespider',
];

export function GET(context: APIContext) {
  const origin = normalizeOrigin(context.site);
  const sitemap = `${origin}/sitemap-index.xml`;
  const llms = `${origin}/llms.txt`;
  const llmsFull = `${origin}/llms-full.txt`;

  const agentBlocks = AI_AND_SEARCH_AGENTS.map(
    (agent) => `User-agent: ${agent}\nAllow: /\nDisallow: /api/`,
  ).join('\n\n');

  const content = [
    '# robots.txt — JeanzXiang (向竞之) Personal Website',
    `# LLM Context Index: ${llms}`,
    `# LLM Full Profile:  ${llmsFull}`,
    '',
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    '',
    agentBlocks,
    '',
    `Sitemap: ${sitemap}`,
    '',
  ].join('\n');

  return new Response(content, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
