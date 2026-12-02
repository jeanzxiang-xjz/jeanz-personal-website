/**
 * Token Activity 服务端数据读取（读写分离的「读」端）：
 * 1. 优先直接读取本地缓存文件 public/token-activity.json（毫秒级，零外网请求）；
 * 2. 仅当本地缓存文件尚不存在（首次构建）时拉取一次 tokens.ci 并落盘到本地；
 * 3. 拉取失败时回退到仓库内置的 fallback 快照。
 */

import fs from 'node:fs';
import path from 'node:path';
import fallbackSnapshot from '../data/token-activity.fallback.json';
import { site } from '../data/site';
import {
  normalizeTokensCiResponse,
  parseTokenActivityPayload,
  type TokenActivityData,
} from './tokenActivity';

const LOCAL_CACHE_PATH = path.resolve(process.cwd(), 'public/token-activity.json');

function readLocalCache(): TokenActivityData | null {
  try {
    if (!fs.existsSync(LOCAL_CACHE_PATH)) return null;
    const raw = JSON.parse(fs.readFileSync(LOCAL_CACHE_PATH, 'utf8'));
    return parseTokenActivityPayload(raw, site.tokensCi.profileUrl);
  } catch {
    return null;
  }
}

function writeLocalCache(data: TokenActivityData): void {
  try {
    fs.mkdirSync(path.dirname(LOCAL_CACHE_PATH), { recursive: true });
    const tmp = `${LOCAL_CACHE_PATH}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
    fs.renameSync(tmp, LOCAL_CACHE_PATH);
  } catch {
    // 落盘失败不影响正常渲染
  }
}

export async function loadTokenActivity(): Promise<TokenActivityData> {
  // 1. 本地缓存存在时直接读文件（dev 刷新、二次构建均不再请求外网）
  const cached = readLocalCache();
  if (cached) return cached;

  // 2. 仅首次（本地缓存不存在）请求一次 tokens.ci 并写入本地文件
  const username = site.tokensCi.username;
  const token =
    process.env.TOKENS_CI_READ_TOKEN ||
    (import.meta.env?.TOKENS_CI_READ_TOKEN as string | undefined) ||
    '';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'JeanzSite/1.0 (+https://tokens.ci)',
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`https://tokens.ci/api/users/${encodeURIComponent(username)}`, {
      headers,
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = await res.json();
      const normalized = normalizeTokensCiResponse(json, site.tokensCi.profileUrl);
      if (normalized) {
        writeLocalCache(normalized);
        return normalized;
      }
    }
  } catch {
    // 离线构建或上游抖动时静默回退
  }

  const fallback = fallbackSnapshot as TokenActivityData;
  writeLocalCache(fallback);
  return fallback;
}
