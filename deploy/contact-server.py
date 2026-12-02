#!/usr/bin/env python3
"""
极简零依赖“联系我”后端服务（Python 3.8+ 标准库原生运行，无需安装任何第三方包）。

职责：
- 接收站点 ContactModal 提交的 POST /api/contact JSON 请求
- 校验来源、字段长度、邮箱格式、蜜罐字段（_honey）及进程内滑动窗口限流
- 推送富文本交互卡片到飞书自定义机器人（支持可选签名校验 FEISHU_WEBHOOK_SECRET）
- 无论推送成功与否，均将留言追加落盘到本地 JSONL 文件，确保不丢消息

本地调试：
  python3 deploy/contact-server.py

生产部署（阿里云 ECS）：
  参见 deploy/jeanz-contact.service 与 deploy/contact.env.example
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import signal
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid
from collections import deque
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Deque, Dict, List, Optional, Tuple
from urllib.parse import urlparse

BJ_TZ = timezone(timedelta(hours=8))
EMAIL_RE = re.compile(r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$")
MAX_BODY_BYTES = 16 * 1024
MAX_NAME_LEN = 80
MAX_EMAIL_LEN = 120
MAX_MESSAGE_LEN = 3000
MAX_PAGE_URL_LEN = 300


def load_local_dotenv() -> Dict[str, str]:
    """本地开发兜底：从仓库根目录 .env 读取未在环境变量中设置的键值。"""
    env_path = Path(__file__).resolve().parent.parent / ".env"
    values: Dict[str, str] = {}
    if not env_path.is_file():
        return values
    try:
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip()
            if len(val) >= 2 and val[0] == val[-1] and val[0] in ("'", '"'):
                val = val[1:-1]
            if key:
                values[key] = val
    except OSError as exc:
        log(f"[warn] 读取本地 .env 失败: {exc}")
    return values


def log(msg: str) -> None:
    ts = datetime.now(BJ_TZ).strftime("%Y-%m-%d %H:%M:%S")
    print(f"[{ts}] {msg}", file=sys.stderr, flush=True)


class Config:
    def __init__(self) -> None:
        dotenv = load_local_dotenv()

        def get(key: str, default: str = "") -> str:
            if key in os.environ:
                return os.environ[key].strip()
            return dotenv.get(key, default).strip()

        def get_int(key: str, default: int) -> int:
            raw = get(key, str(default))
            try:
                v = int(raw)
                return v if v > 0 else default
            except ValueError:
                return default

        self.host = get("CONTACT_HOST", "127.0.0.1") or "127.0.0.1"
        self.port = get_int("CONTACT_PORT", 8787)
        self.feishu_webhook_url = get("FEISHU_WEBHOOK_URL", "")
        self.feishu_webhook_secret = get("FEISHU_WEBHOOK_SECRET", "")
        self.feishu_timeout = get_int("FEISHU_TIMEOUT_SECONDS", 8)
        self.site_name = get("CONTACT_SITE_NAME", "Jeanz 个人网站") or "Jeanz 个人网站"

        default_data_file = str(
            Path(__file__).resolve().parent.parent / ".data" / "contact-messages.jsonl"
        )
        self.data_file = Path(get("CONTACT_DATA_FILE", default_data_file) or default_data_file)

        raw_origins = get("CONTACT_ALLOWED_ORIGINS", "")
        self.allowed_origins = {
            item.strip().rstrip("/").lower()
            for item in raw_origins.split(",")
            if item.strip()
        }

        self.rate_limit_max = get_int("CONTACT_RATE_LIMIT_MAX", 5)
        self.rate_limit_window = get_int("CONTACT_RATE_LIMIT_WINDOW", 600)
        self.global_rate_limit_max = get_int("CONTACT_GLOBAL_RATE_LIMIT_MAX", 30)


class SlidingWindowLimiter:
    """线程安全的轻量滑动窗口限流器（支持按 IP 与全局双层限流）。"""

    def __init__(self, per_ip_max: int, global_max: int, window_sec: int) -> None:
        self.per_ip_max = per_ip_max
        self.global_max = global_max
        self.window_sec = window_sec
        self._lock = threading.Lock()
        self._by_ip: Dict[str, Deque[float]] = {}
        self._global: Deque[float] = deque()
        self._last_gc = time.monotonic()

    def allow(self, ip: str) -> Tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - self.window_sec
        with self._lock:
            while self._global and self._global[0] <= cutoff:
                self._global.popleft()
            if len(self._global) >= self.global_max:
                retry = max(1, int(self._global[0] + self.window_sec - now))
                return False, retry

            bucket = self._by_ip.get(ip)
            if bucket is None:
                bucket = deque()
                self._by_ip[ip] = bucket
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= self.per_ip_max:
                retry = max(1, int(bucket[0] + self.window_sec - now))
                return False, retry

            bucket.append(now)
            self._global.append(now)

            # 定期清理过期的 IP 桶，防止长时间运行内存增长
            if now - self._last_gc > self.window_sec:
                stale_ips = [k for k, q in self._by_ip.items() if not q or q[-1] <= cutoff]
                for k in stale_ips:
                    del self._by_ip[k]
                self._last_gc = now

            return True, 0


def clean_single_line(value: Any, max_len: int) -> str:
    if not isinstance(value, str):
        return ""
    cleaned = value.replace("\r", " ").replace("\n", " ").replace("\x00", "").strip()
    return cleaned[:max_len]


def clean_multiline(value: Any, max_len: int) -> str:
    if not isinstance(value, str):
        return ""
    cleaned = value.replace("\r\n", "\n").replace("\r", "\n").replace("\x00", "").strip()
    return cleaned[:max_len]


def build_feishu_signature(secret: str, timestamp: str) -> str:
    """飞书自定义机器人 v2 签名算法：HMAC-SHA256(key='{timestamp}\\n{secret}', msg='')。"""
    string_to_sign = f"{timestamp}\n{secret}".encode("utf-8")
    digest = hmac.new(string_to_sign, digestmod=hashlib.sha256).digest()
    return base64.b64encode(digest).decode("utf-8")


def build_feishu_payload(
    cfg: Config,
    record: Dict[str, Any],
) -> Dict[str, Any]:
    """构造飞书交互卡片（用户输入字段全部使用 plain_text 渲染，杜绝 Markdown 注入）。"""
    meta_parts = [f"时间：{record['receivedAt']}"]
    if record.get("pageUrl"):
        meta_parts.append(f"页面：{record['pageUrl']}")
    if record.get("ip"):
        meta_parts.append(f"IP：{record['ip']}")

    elements: List[Dict[str, Any]] = [
        {
            "tag": "div",
            "fields": [
                {
                    "is_short": True,
                    "text": {
                        "tag": "lark_md",
                        "content": "**访客称呼**",
                    },
                },
                {
                    "is_short": True,
                    "text": {
                        "tag": "lark_md",
                        "content": "**回复邮箱**",
                    },
                },
                {
                    "is_short": True,
                    "text": {
                        "tag": "plain_text",
                        "content": record["name"],
                    },
                },
                {
                    "is_short": True,
                    "text": {
                        "tag": "lark_md",
                        "content": f"[{record['email']}](mailto:{record['email']})",
                    },
                },
            ],
        },
        {"tag": "hr"},
        {
            "tag": "div",
            "text": {
                "tag": "lark_md",
                "content": "**留言内容**",
            },
        },
        {
            "tag": "div",
            "text": {
                "tag": "plain_text",
                "content": record["message"],
            },
        },
        {"tag": "hr"},
        {
            "tag": "note",
            "elements": [
                {
                    "tag": "plain_text",
                    "content": " · ".join(meta_parts),
                }
            ],
        },
    ]

    payload: Dict[str, Any] = {
        "msg_type": "interactive",
        "card": {
            "config": {"wide_screen_mode": True},
            "header": {
                "title": {
                    "tag": "plain_text",
                    "content": f"📬 {cfg.site_name}收到新留言",
                },
                "template": "blue",
            },
            "elements": elements,
        },
    }

    if cfg.feishu_webhook_secret:
        ts = str(int(time.time()))
        payload["timestamp"] = ts
        payload["sign"] = build_feishu_signature(cfg.feishu_webhook_secret, ts)

    return payload


def send_to_feishu(cfg: Config, record: Dict[str, Any]) -> Tuple[bool, str]:
    if not cfg.feishu_webhook_url:
        return False, "服务端未配置 FEISHU_WEBHOOK_URL"

    payload = build_feishu_payload(cfg, record)
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        cfg.feishu_webhook_url,
        data=body,
        headers={
            "Content-Type": "application/json; charset=utf-8",
            "User-Agent": "JeanzSite-Contact/1.0",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=cfg.feishu_timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            status = getattr(resp, "status", 200)
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:200]
        return False, f"飞书 HTTP {exc.code}: {detail}"
    except Exception as exc:
        return False, f"请求飞书失败: {exc}"

    if status < 200 or status >= 300:
        return False, f"飞书返回异常状态码 {status}"

    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        return False, f"飞书响应非 JSON: {raw[:200]}"

    code = parsed.get("code", parsed.get("StatusCode"))
    if code == 0:
        return True, ""

    msg = parsed.get("msg") or parsed.get("StatusMessage") or raw[:200]
    return False, f"飞书业务错误 code={code}: {msg}"


class MessageStore:
    """将每一条留言追加落盘到 JSONL 文件，作为本地防丢账本。"""

    def __init__(self, path: Path) -> None:
        self.path = path
        self._lock = threading.Lock()

    def append(self, record: Dict[str, Any]) -> None:
        line = json.dumps(record, ensure_ascii=False) + "\n"
        with self._lock:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            with self.path.open("a", encoding="utf-8") as fh:
                fh.write(line)


def make_handler(cfg: Config, limiter: SlidingWindowLimiter, store: MessageStore):
    class ContactHandler(BaseHTTPRequestHandler):
        server_version = "JeanzContact/1.0"

        def log_message(self, fmt: str, *args: Any) -> None:
            # 统一输出到 stderr，由 systemd/journald 收集
            log(f"[http] {self._client_ip()} - {fmt % args}")

        def _client_ip(self) -> str:
            x_real = (self.headers.get("X-Real-IP") or "").strip()
            if x_real:
                return x_real
            xff = (self.headers.get("X-Forwarded-For") or "").strip()
            if xff:
                return xff.split(",")[0].strip()
            return self.client_address[0] if self.client_address else "unknown"

        def _send_json(self, status: int, body: Dict[str, Any], extra_headers: Optional[Dict[str, str]] = None) -> None:
            raw = json.dumps(body, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            if extra_headers:
                for k, v in extra_headers.items():
                    self.send_header(k, v)
            self.end_headers()
            self.wfile.write(raw)

        def _check_origin(self) -> bool:
            if not cfg.allowed_origins:
                return True
            origin = (self.headers.get("Origin") or "").strip().rstrip("/").lower()
            if origin:
                return origin in cfg.allowed_origins
            referer = (self.headers.get("Referer") or "").strip()
            if referer:
                parsed = urlparse(referer)
                ref_origin = f"{parsed.scheme}://{parsed.netloc}".lower()
                return ref_origin in cfg.allowed_origins
            return False

        def do_GET(self) -> None:
            path = urlparse(self.path).path
            if path in ("/healthz", "/api/contact/healthz"):
                self._send_json(200, {"ok": True})
                return
            self._send_json(404, {"success": False, "error": "Not Found"})

        def do_OPTIONS(self) -> None:
            self.send_response(204)
            self.send_header("Allow", "POST, OPTIONS")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_POST(self) -> None:
            path = urlparse(self.path).path
            if path not in ("/api/contact", "/"):
                self._send_json(404, {"success": False, "error": "Not Found"})
                return

            if not self._check_origin():
                self._send_json(403, {"success": False, "error": "请求来源不受允许"})
                return

            try:
                content_length = int(self.headers.get("Content-Length") or "0")
            except ValueError:
                self._send_json(400, {"success": False, "error": "无效的请求长度"})
                return

            if content_length <= 0:
                self._send_json(400, {"success": False, "error": "请求内容为空"})
                return
            if content_length > MAX_BODY_BYTES:
                self._send_json(413, {"success": False, "error": "留言内容过长"})
                return

            raw_body = self.rfile.read(content_length)
            try:
                data = json.loads(raw_body.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                self._send_json(400, {"success": False, "error": "请求体必须为有效 JSON"})
                return

            if not isinstance(data, dict):
                self._send_json(400, {"success": False, "error": "请求格式不正确"})
                return

            # 蜜罐命中：静默返回成功，不入盘、不推送，不暴露检测逻辑
            if str(data.get("_honey") or "").strip():
                log(f"[spam] 蜜罐拦截 ip={self._client_ip()}")
                self._send_json(200, {"success": True})
                return

            name = clean_single_line(data.get("name"), MAX_NAME_LEN)
            email = clean_single_line(data.get("email"), MAX_EMAIL_LEN)
            message = clean_multiline(data.get("message"), MAX_MESSAGE_LEN)
            page_url = clean_single_line(data.get("pageUrl"), MAX_PAGE_URL_LEN)

            if not name:
                self._send_json(400, {"success": False, "error": "请填写你的称呼"})
                return
            if not email or not EMAIL_RE.match(email):
                self._send_json(400, {"success": False, "error": "请填写有效的邮箱地址"})
                return
            if not message:
                self._send_json(400, {"success": False, "error": "请填写留言内容"})
                return

            ip = self._client_ip()
            allowed, retry_after = limiter.allow(ip)
            if not allowed:
                log(f"[ratelimit] 触发限流 ip={ip} retry_after={retry_after}s")
                self._send_json(
                    429,
                    {"success": False, "error": "提交过于频繁，请稍后再试"},
                    {"Retry-After": str(retry_after)},
                )
                return

            now_str = datetime.now(BJ_TZ).strftime("%Y-%m-%d %H:%M:%S (UTC+8)")
            record: Dict[str, Any] = {
                "id": uuid.uuid4().hex[:12],
                "receivedAt": now_str,
                "name": name,
                "email": email,
                "message": message,
                "pageUrl": page_url,
                "ip": ip,
                "userAgent": clean_single_line(self.headers.get("User-Agent") or "", 200),
            }

            delivered = False
            delivery_error = ""
            try:
                delivered, delivery_error = send_to_feishu(cfg, record)
            finally:
                record["feishuDelivered"] = delivered
                if delivery_error:
                    record["deliveryError"] = delivery_error
                try:
                    store.append(record)
                except OSError as exc:
                    log(f"[error] 留言落盘失败 id={record['id']}: {exc}")

            if not delivered:
                log(f"[error] 飞书推送失败 id={record['id']} error={delivery_error}")
                self._send_json(502, {"success": False, "error": "消息推送暂时失败，请稍后重试或直接发邮件"})
                return

            log(f"[ok] 留言已送达飞书 id={record['id']} from={name} <{email}>")
            self._send_json(200, {"success": True, "id": record["id"]})

    return ContactHandler


def main() -> None:
    cfg = Config()
    if not cfg.feishu_webhook_url:
        log("[warn] 当前未设置 FEISHU_WEBHOOK_URL，提交请求将返回 502（但仍会尝试落盘）")

    limiter = SlidingWindowLimiter(
        per_ip_max=cfg.rate_limit_max,
        global_max=cfg.global_rate_limit_max,
        window_sec=cfg.rate_limit_window,
    )
    store = MessageStore(cfg.data_file)
    server = ThreadingHTTPServer((cfg.host, cfg.port), make_handler(cfg, limiter, store))
    server.daemon_threads = True

    def handle_signal(signum: int, _frame: Any) -> None:
        log(f"[info] 收到信号 {signum}，准备优雅退出")
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, handle_signal)
    signal.signal(signal.SIGINT, handle_signal)

    log(
        f"[info] contact-server 启动成功 http://{cfg.host}:{cfg.port}/api/contact "
        f"(落盘: {cfg.data_file}, 允许来源: {sorted(cfg.allowed_origins) or '不限'})"
    )
    try:
        server.serve_forever()
    finally:
        server.server_close()
        log("[info] contact-server 已停止")


if __name__ == "__main__":
    main()
