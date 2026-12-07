"""
Vercel Python Serverless Function: /api/tts
Provides authentic Microsoft Edge Neural Yunyang (云扬) voiceover over HTTPS for iPad / iPhone PWA.
"""

from __future__ import annotations

import asyncio
import urllib.parse
from http.server import BaseHTTPRequestHandler

ALLOWED_VOICES = {
    "zh-CN-YunyangNeural": ("-10%", "-3Hz"),
    "zh-CN-YunxiNeural": ("-6%", "-2Hz"),
    "zh-CN-XiaoxiaoNeural": ("-6%", "+0Hz"),
}


async def synth_mp3(text: str, voice: str, rate: str, pitch: str) -> bytes:
    import edge_tts

    comm = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch)
    buf = bytearray()
    async for chunk in comm.stream():
        if chunk["type"] == "audio":
            buf += chunk["data"]
    return bytes(buf)


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        parsed = urllib.parse.urlsplit(self.path)
        qs = urllib.parse.parse_qs(parsed.query)
        text = (qs.get("text") or [""])[0].strip()
        if not text:
            self.send_response(400)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.end_headers()
            self.wfile.write(b"Missing text")
            return
        if len(text) > 360:
            text = text[:360]

        voice = (qs.get("voice") or ["zh-CN-YunyangNeural"])[0]
        if voice not in ALLOWED_VOICES:
            voice = "zh-CN-YunyangNeural"
        def_rate, def_pitch = ALLOWED_VOICES[voice]
        rate = (qs.get("rate") or [def_rate])[0]
        pitch = (qs.get("pitch") or [def_pitch])[0]
        if not (rate.endswith("%") and len(rate) <= 6):
            rate = def_rate
        if not (pitch.endswith("Hz") and len(pitch) <= 7):
            pitch = def_pitch

        try:
            mp3 = asyncio.run(synth_mp3(text, voice, rate, pitch))
            self.send_response(200)
            self.send_header("Content-Type", "audio/mpeg")
            self.send_header("Content-Length", str(len(mp3)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "public, max-age=2592000, s-maxage=2592000, stale-while-revalidate=86400")
            self.end_headers()
            self.wfile.write(mp3)
        except Exception as exc:
            msg = f"TTS failed: {exc}".encode("utf-8", errors="ignore")
            self.send_response(502)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.end_headers()
            self.wfile.write(msg)
