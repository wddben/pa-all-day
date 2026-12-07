#!/usr/bin/env python3
"""
PA All Day — Local Static PWA + Live Microsoft Edge Neural Yunyang TTS Server
-----------------------------------------------------------------------------
Serves `dist/` to desktop & LAN iPad/iPhone Safari AND exposes `/api/tts`
so Microsoft Edge Neural Yunyang (云扬) voiceover works identically on localhost and LAN!
"""

from __future__ import annotations

import asyncio
import http.server
import os
import socket
import socketserver
import sys
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST_DIR = os.path.join(ROOT, "dist")

ALLOWED_VOICES = {
    "zh-CN-YunyangNeural": ("-10%", "-3Hz"),
    "zh-CN-YunxiNeural": ("-6%", "-2Hz"),
    "zh-CN-XiaoxiaoNeural": ("-6%", "+0Hz"),
}

TTS_CACHE: dict[tuple[str, str, str, str], bytes] = {}


async def synth_mp3(text: str, voice: str, rate: str, pitch: str) -> bytes:
    import edge_tts

    comm = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch)
    buf = bytearray()
    async for chunk in comm.stream():
        if chunk["type"] == "audio":
            buf += chunk["data"]
    return bytes(buf)


class PACinemaHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIST_DIR, **kwargs)

    def log_message(self, format: str, *args) -> None:
        return

    def do_GET(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path.endswith("/api/tts"):
            self.handle_tts(parsed.query)
            return
        super().do_GET()

    def handle_tts(self, query_str: str) -> None:
        qs = urllib.parse.parse_qs(query_str)
        text = (qs.get("text") or [""])[0].strip()[:360]
        if not text:
            self.send_error(400, "Missing text")
            return
        voice = (qs.get("voice") or ["zh-CN-YunyangNeural"])[0]
        if voice not in ALLOWED_VOICES:
            voice = "zh-CN-YunyangNeural"
        def_rate, def_pitch = ALLOWED_VOICES[voice]
        rate = (qs.get("rate") or [def_rate])[0]
        pitch = (qs.get("pitch") or [def_pitch])[0]
        key = (text, voice, rate, pitch)
        try:
            mp3 = TTS_CACHE.get(key)
            if mp3 is None:
                mp3 = asyncio.run(synth_mp3(text, voice, rate, pitch))
                if len(TTS_CACHE) > 256:
                    TTS_CACHE.clear()
                TTS_CACHE[key] = mp3
            self.send_response(200)
            self.send_header("Content-Type", "audio/mpeg")
            self.send_header("Content-Length", str(len(mp3)))
            self.send_header("Cache-Control", "public, max-age=86400")
            self.end_headers()
            self.wfile.write(mp3)
        except Exception as exc:
            self.send_response(502)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.end_headers()
            self.wfile.write(f"TTS error: {exc}".encode("utf-8", errors="ignore"))


def get_lan_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def main() -> None:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 4174
    if not os.path.isdir(DIST_DIR):
        print("dist/ not found. Please run `npm run build` first.")
        sys.exit(1)

    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.ThreadingTCPServer(("0.0.0.0", port), PACinemaHandler) as httpd:
        lan_ip = get_lan_ip()
        print("=" * 64)
        print("  PA All Day · 价格行为肌肉记忆影院 已启动")
        print(f"  本机桌面打开 : http://localhost:{port}/")
        print(f"  iPad/iPhone  : http://{lan_ip}:{port}/  (同一 Wi-Fi 下打开)")
        print("  云扬神经语音 : /api/tts 已就绪")
        print("  关闭本窗口即可安全停止服务")
        print("=" * 64)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
