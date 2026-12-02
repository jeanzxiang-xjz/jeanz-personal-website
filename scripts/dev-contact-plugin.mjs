/**
 * 仅在 `pnpm dev` 本地开发期生效的 Vite 中间件插件：
 * 在同一个本地端口（如 4321）直接承载 POST /api/contact → 飞书机器人推送 + 本地 JSONL 落盘，
 * 无需额外启动第二个进程或占用额外端口；不影响 `pnpm build` 的纯静态产物。
 *
 * 生产环境（阿里云 ECS）仍由 Nginx/Caddy 反代至 deploy/contact-server.py（systemd 托管）。
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
const MAX_BODY_BYTES = 16 * 1024;
const MAX_NAME_LEN = 80;
const MAX_EMAIL_LEN = 120;
const MAX_MESSAGE_LEN = 3000;
const MAX_PAGE_URL_LEN = 300;

function loadDotenv(rootDir) {
  const envPath = path.join(rootDir, '.env');
  const values = {};
  if (!fs.existsSync(envPath)) return values;
  try {
    for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#') || !line.includes('=')) continue;
      const idx = line.indexOf('=');
      const key = line.slice(0, idx).trim();
      let val = line.slice(idx + 1).trim();
      if (val.length >= 2 && val[0] === val[val.length - 1] && (val[0] === '"' || val[0] === "'")) {
        val = val.slice(1, -1);
      }
      if (key) values[key] = val;
    }
  } catch {
    // 忽略读取失败，回退至 process.env
  }
  return values;
}

function getEnv(key, dotenv, fallback = '') {
  if (Object.prototype.hasOwnProperty.call(process.env, key)) {
    return String(process.env[key] ?? '').trim();
  }
  return String(dotenv[key] ?? fallback).trim();
}

function cleanSingleLine(val, maxLen) {
  if (typeof val !== 'string') return '';
  return val.replace(/[\r\n\0]+/g, ' ').trim().slice(0, maxLen);
}

function cleanMultiline(val, maxLen) {
  if (typeof val !== 'string') return '';
  return val.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\0/g, '').trim().slice(0, maxLen);
}

function formatBeijingTime(date = new Date()) {
  const shifted = new Date(date.getTime() + 8 * 3600 * 1000);
  return `${shifted.toISOString().slice(0, 19).replace('T', ' ')} (UTC+8)`;
}

function buildFeishuPayload(siteName, secret, record) {
  const metaParts = [`时间：${record.receivedAt}`];
  if (record.pageUrl) metaParts.push(`页面：${record.pageUrl}`);
  if (record.ip) metaParts.push(`IP：${record.ip}`);

  const payload = {
    msg_type: 'interactive',
    card: {
      config: { wide_screen_mode: true },
      header: {
        title: { tag: 'plain_text', content: `📬 ${siteName}收到新留言` },
        template: 'blue',
      },
      elements: [
        {
          tag: 'div',
          fields: [
            { is_short: true, text: { tag: 'lark_md', content: '**访客称呼**' } },
            { is_short: true, text: { tag: 'lark_md', content: '**回复邮箱**' } },
            { is_short: true, text: { tag: 'plain_text', content: record.name } },
            { is_short: true, text: { tag: 'lark_md', content: `[${record.email}](mailto:${record.email})` } },
          ],
        },
        { tag: 'hr' },
        { tag: 'div', text: { tag: 'lark_md', content: '**留言内容**' } },
        { tag: 'div', text: { tag: 'plain_text', content: record.message } },
        { tag: 'hr' },
        { tag: 'note', elements: [{ tag: 'plain_text', content: metaParts.join(' · ') }] },
      ],
    },
  };

  if (secret) {
    const ts = String(Math.floor(Date.now() / 1000));
    payload.timestamp = ts;
    payload.sign = crypto.createHmac('sha256', `${ts}\n${secret}`).digest('base64');
  }
  return payload;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('留言内容过长'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (total === 0) {
        reject(Object.assign(new Error('请求内容为空'), { statusCode: 400 }));
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(Object.assign(new Error('请求格式不正确'), { statusCode: 400 }));
          return;
        }
        resolve(parsed);
      } catch {
        reject(Object.assign(new Error('请求体必须为有效 JSON'), { statusCode: 400 }));
      }
    });
    req.on('error', () => reject(Object.assign(new Error('读取请求失败'), { statusCode: 400 })));
  });
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}

/** @returns {import('vite').Plugin} */
export function devContactPlugin() {
  return {
    name: 'jeanz-dev-contact',
    apply: 'serve',
    configureServer(server) {
      const rootDir = server.config.root || process.cwd();
      const dataFile = path.join(rootDir, '.data', 'contact-messages.jsonl');

      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || '').split('?')[0];
        if (pathname === '/api/contact/healthz' && req.method === 'GET') {
          sendJson(res, 200, { ok: true, mode: 'vite-dev' });
          return;
        }
        if (pathname !== '/api/contact') {
          next();
          return;
        }
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.setHeader('Allow', 'POST, OPTIONS');
          res.end();
          return;
        }
        if (req.method !== 'POST') {
          sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
          return;
        }

        let data;
        try {
          data = await readJsonBody(req);
        } catch (err) {
          sendJson(res, err?.statusCode || 400, { success: false, error: err?.message || '请求无效' });
          return;
        }

        if (String(data._honey ?? '').trim()) {
          sendJson(res, 200, { success: true });
          return;
        }

        const name = cleanSingleLine(data.name, MAX_NAME_LEN);
        const email = cleanSingleLine(data.email, MAX_EMAIL_LEN);
        const message = cleanMultiline(data.message, MAX_MESSAGE_LEN);
        const pageUrl = cleanSingleLine(data.pageUrl, MAX_PAGE_URL_LEN);

        if (!name) return sendJson(res, 400, { success: false, error: '请填写你的称呼' });
        if (!email || !EMAIL_RE.test(email)) return sendJson(res, 400, { success: false, error: '请填写有效的邮箱地址' });
        if (!message) return sendJson(res, 400, { success: false, error: '请填写留言内容' });

        const dotenv = loadDotenv(rootDir);
        const webhookUrl = getEnv('FEISHU_WEBHOOK_URL', dotenv, '');
        const webhookSecret = getEnv('FEISHU_WEBHOOK_SECRET', dotenv, '');
        const siteName = getEnv('CONTACT_SITE_NAME', dotenv, 'Jeanz 个人网站') || 'Jeanz 个人网站';

        const record = {
          id: crypto.randomBytes(6).toString('hex'),
          receivedAt: formatBeijingTime(),
          name,
          email,
          message,
          pageUrl,
          ip: req.socket?.remoteAddress || '127.0.0.1',
          userAgent: cleanSingleLine(String(req.headers['user-agent'] ?? ''), 200),
          feishuDelivered: false,
        };

        let deliveryError = '';
        if (!webhookUrl) {
          deliveryError = '本地 .env 未配置 FEISHU_WEBHOOK_URL';
        } else {
          try {
            const resp = await fetch(webhookUrl, {
              method: 'POST',
              signal: AbortSignal.timeout(8_000),
              headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'User-Agent': 'JeanzSite-Contact-Dev/1.0',
              },
              body: JSON.stringify(buildFeishuPayload(siteName, webhookSecret, record)),
            });
            const parsed = await resp.json().catch(() => null);
            const code = parsed?.code ?? parsed?.StatusCode;
            if (resp.ok && code === 0) {
              record.feishuDelivered = true;
            } else {
              deliveryError = `飞书返回异常 status=${resp.status} code=${code} msg=${parsed?.msg ?? ''}`;
            }
          } catch (err) {
            deliveryError = `请求飞书失败: ${err?.message || err}`;
          }
        }

        if (deliveryError) record.deliveryError = deliveryError;
        try {
          fs.mkdirSync(path.dirname(dataFile), { recursive: true });
          fs.appendFileSync(dataFile, `${JSON.stringify(record)}\n`, 'utf8');
        } catch {
          // 忽略本地落盘写入错误
        }

        if (!record.feishuDelivered) {
          console.error(`[dev-contact] 推送失败 id=${record.id}: ${deliveryError}`);
          sendJson(res, 502, { success: false, error: '消息推送暂时失败，请稍后重试或直接发邮件' });
          return;
        }

        console.log(`[dev-contact] 留言已送达飞书 id=${record.id} from=${name} <${email}>`);
        sendJson(res, 200, { success: true, id: record.id });
      });
    },
  };
}
