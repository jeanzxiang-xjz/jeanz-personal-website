#!/usr/bin/env node
/**
 * 零依赖 IndexNow 主动索引推送脚本（Bing / ChatGPT Search / Copilot 共享实时索引源）。
 *
 * 两阶段零竞态流程（配合 scripts/deploy.sh）：
 * 1. `node scripts/ping-indexnow.mjs --prepare`：若配置了 INDEXNOW_KEY，在 rsync 前将 `<KEY>.txt` 写入 dist/；
 * 2. `node scripts/ping-indexnow.mjs --submit` ：在 rsync 同步上线后，自动解析 dist/sitemap-0.xml 并附带
 *    /llms.txt、/llms-full.txt 向 https://api.indexnow.org/indexnow 批量推送最新 URL。
 *
 * 未配置 INDEXNOW_KEY 时静默跳过，网络波动绝不阻塞发版。
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const mode = process.argv[2] ?? '--submit';
const distDir = path.resolve(process.cwd(), 'dist');
const key = (process.env.INDEXNOW_KEY ?? '').trim();
const siteUrl = (process.env.SITE_URL ?? 'https://me.jeanzcfo.cn').trim().replace(/\/+$/, '');

if (!key) {
  process.exit(0);
}

if (!/^[A-Za-z0-9-]{8,128}$/.test(key)) {
  console.warn('[indexnow] INDEXNOW_KEY 需为 8-128 位字母、数字或连字符，已跳过。');
  process.exit(0);
}

async function prepareKeyFile() {
  await fs.mkdir(distDir, { recursive: true });
  const keyFile = path.join(distDir, `${key}.txt`);
  await fs.writeFile(keyFile, key, 'utf8');
  console.log(`    [indexnow] 已写入密钥验证文件 dist/${key}.txt`);
}

async function submitUrls() {
  const sitemapPath = path.join(distDir, 'sitemap-0.xml');
  let xml = '';
  try {
    xml = await fs.readFile(sitemapPath, 'utf8');
  } catch {
    console.warn('    [indexnow] 未找到 dist/sitemap-0.xml，跳过推送。');
    return;
  }

  const urls = new Set(
    [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()).filter(Boolean),
  );
  urls.add(`${siteUrl}/llms.txt`);
  urls.add(`${siteUrl}/llms-full.txt`);
  urls.add(`${siteUrl}/rss.xml`);

  const parsedOrigin = new URL(siteUrl);
  const payload = {
    host: parsedOrigin.host,
    key,
    keyLocation: `${siteUrl}/${key}.txt`,
    urlList: [...urls],
  };

  try {
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      console.log(`    [indexnow] 已成功推送 ${payload.urlList.length} 个 URL (HTTP ${res.status})`);
    } else {
      const detail = await res.text().catch(() => '');
      console.warn(`    [indexnow] 推送返回 HTTP ${res.status}${detail ? `: ${detail.slice(0, 160)}` : ''}`);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`    [indexnow] 网络不可达或超时，跳过本次推送 (${msg})`);
  }
}

if (mode === '--prepare') {
  await prepareKeyFile();
} else {
  await submitUrls();
}
