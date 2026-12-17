#!/usr/bin/env python3
"""
PA All Day — Local Static PWA Server
------------------------------------
Serves `dist/` to desktop & LAN iPad/iPhone Safari using Python's standard library.
"""

from __future__ import annotations

import http.server
import os
import socket
import socketserver
import sys
import urllib.request
import webbrowser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST_DIR = os.path.join(ROOT, "dist")


class PACinemaHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIST_DIR, **kwargs)

    def log_message(self, format: str, *args) -> None:
        return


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
    port = next((int(arg) for arg in sys.argv[1:] if arg.isdigit()), 4188)
    if not os.path.isdir(DIST_DIR):
        print("dist/ not found. Please run `npm run build` first.")
        sys.exit(1)

    open_browser = "--open" in sys.argv
    local_only = "--local" in sys.argv
    local_url = f"http://127.0.0.1:{port}/"
    if open_browser:
        try:
            with urllib.request.urlopen(local_url, timeout=1) as response:
                if b"<title>PA All Day" in response.read(4096):
                    print(f"PA All Day 已在 {local_url} 运行，正在直接打开页面…")
                    webbrowser.open(local_url)
                    return
        except OSError:
            pass

    socketserver.TCPServer.allow_reuse_address = os.name != "nt"
    host = "127.0.0.1" if local_only else "0.0.0.0"
    with socketserver.ThreadingTCPServer((host, port), PACinemaHandler) as httpd:
        lan_ip = get_lan_ip() if host == "0.0.0.0" else None
        print("=" * 64)
        print("  PA All Day · 价格行为肌肉记忆影院 已启动")
        print(f"  本机桌面打开 : {local_url}")
        if lan_ip:
            print(f"  iPad/iPhone  : http://{lan_ip}:{port}/  (同一 Wi-Fi 下打开)")
        print("  关闭本窗口即可安全停止服务")
        print("=" * 64)
        if open_browser:
            webbrowser.open(local_url)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
