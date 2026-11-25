"""HTTP and file helpers shared by the scrapers: polite requests, a disk cache and atomic JSON writes.

Every request sends the project's user agent, waits ``MIN_INTERVAL`` seconds (or the host's entry in
``INTERVALS``) between requests to the same host, and retries connection errors, 429 and 5xx answers
with a growing pause (honouring ``Retry-After``).
"""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Callable

UA = "colombo-am-research/0.1 (+https://github.com/colombo-am)"
MIN_INTERVAL = 1.0
RETRIES = 4
INTERVALS: dict[str, float] = {}  # host -> seconds between requests, overriding MIN_INTERVAL
_last: dict[str, float] = {}


class Unreadable(Exception):
    """A source did not give a usable answer after retries."""


def request(url: str, *, data: bytes | None = None, headers: dict | None = None, timeout: int = 60) -> str:
    """Body of a GET (or a POST when ``data`` is given) as text.

    Raises ``urllib.error.HTTPError`` for 4xx answers other than 429, so callers decide what e.g. 404
    means, and ``Unreadable`` when connection errors, 429 or 5xx answers outlast the retries.

    Example: ``request("https://example.am/page", headers={"Accept-Language": "hy"})``
    """
    url = urllib.parse.quote(url, safe=":/?&=%#+,;@!$'()*~[]")  # percent-encode non-ASCII paths
    host = urllib.parse.urlsplit(url).netloc
    for attempt in range(RETRIES):
        pause = 5 * (attempt + 1)
        wait = INTERVALS.get(host, MIN_INTERVAL) - (time.monotonic() - _last.get(host, 0.0))
        if wait > 0:
            time.sleep(wait)
        _last[host] = time.monotonic()
        try:
            req = urllib.request.Request(url, data=data, method="POST" if data is not None else "GET",
                                         headers={"User-Agent": UA, **(headers or {})})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            if e.code < 500 and e.code != 429:
                raise
            retry_after = (e.headers or {}).get("Retry-After", "")
            if retry_after.isdigit():
                pause = max(pause, min(int(retry_after), 300))
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            pass
        time.sleep(pause)
    raise Unreadable(url)


def write_text(path: Path, text: str) -> None:
    """Write ``text`` through a temporary file, so an interrupted run never leaves a truncated file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    tmp.replace(path)


def write_json(path: Path, obj, **dumps_kw) -> None:
    """Atomically write ``obj`` as UTF-8 JSON (non-ASCII kept) with a trailing newline."""
    write_text(path, json.dumps(obj, ensure_ascii=False, **dumps_kw) + "\n")


def cached(path: Path, load: Callable[[], str | None], refresh: bool = False) -> str | None:
    """Text stored at ``path``, or ``load()``'s result (saved there unless it is None) when absent or refreshing."""
    if path.exists() and not refresh:
        return path.read_text(encoding="utf-8")
    text = load()
    if text is not None:
        write_text(path, text)
    return text
