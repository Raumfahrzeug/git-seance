#!/usr/bin/env python3
"""Render a git-séance asciinema `.cast` into an animated GIF.

git-séance writes append-only terminal output (printable text + SGR color
codes + newlines — no cursor movement, no clearing), so we don't need a full
terminal emulator. We replay the cast into a growing text buffer, snapshot it
after every event, and draw each frame with a monospace font via Pillow.

Usage:
    python tools/render_cast.py demo.cast demo.gif [--size 14]

Only Pillow is required (no network, no asciinema binary).
"""

import argparse
import json
import math
import os
import sys

from PIL import Image, ImageDraw, ImageFont

# ── Palette ────────────────────────────────────────────────────────────────
BG = (22, 22, 26)
DEFAULT_FG = (204, 204, 204)

NORMAL = {
    30: (0, 0, 0), 31: (214, 79, 74), 32: (82, 189, 118), 33: (229, 192, 80),
    34: (90, 140, 240), 35: (219, 116, 219), 36: (88, 211, 219), 37: (204, 204, 204),
}
BRIGHT = {
    90: (126, 126, 126), 91: (245, 113, 108), 92: (114, 222, 150), 93: (248, 220, 114),
    94: (124, 168, 252), 95: (238, 150, 238), 96: (120, 233, 238), 97: (255, 255, 255),
}

# Glyphs that common monospace fonts lack — fall back to safe lookalikes so
# the GIF stays clean (the .cast itself keeps the real symbols for terminals
# that can render them).
GLYPH_FALLBACK = {
    "☠": "x",   # ☠ skull
    "⚰": "†",  # ⚰ coffin -> † dagger
    "✦": "*",   # ✦
    "✎": "*",   # ✎
}

ESC = "\x1b"


def scale(color, factor):
    return tuple(max(0, min(255, round(c * factor))) for c in color)


class Screen:
    """Append-only text buffer with per-cell colors."""

    def __init__(self):
        self.lines = [[]]  # list of lines; each line is list of (char, color)
        self.fg = DEFAULT_FG
        self.dim = False
        self.bold = False

    def _current_color(self):
        color = self.fg
        if self.dim:
            color = scale(color, 0.58)
        if self.bold:
            color = scale(color, 1.14)
        return color

    def _sgr(self, params):
        i = 0
        while i < len(params):
            p = params[i]
            if p in (0,):
                self.fg, self.dim, self.bold = DEFAULT_FG, False, False
            elif p == 1:
                self.bold = True
            elif p == 2:
                self.dim = True
            elif p == 22:
                self.dim, self.bold = False, False
            elif p == 38 and i + 4 < len(params) and params[i + 1] == 2:
                self.fg = (params[i + 2], params[i + 3], params[i + 4])
                i += 4
            elif 30 <= p <= 37:
                self.fg = NORMAL[p]
            elif p == 39:
                self.fg = DEFAULT_FG
            elif 90 <= p <= 97:
                self.fg = BRIGHT[p]
            i += 1

    def feed(self, data):
        i = 0
        n = len(data)
        while i < n:
            ch = data[i]
            if ch == ESC and i + 1 < n and data[i + 1] == "[":
                j = i + 2
                while j < n and data[j] not in "ABCDEFGHJKSTfmnsulh":
                    j += 1
                if j < n and data[j] == "m":
                    raw = data[i + 2:j]
                    params = [int(x) if x.lstrip("-").isdigit() else 0
                              for x in raw.split(";")] if raw else [0]
                    self._sgr(params)
                i = j + 1
                continue
            if ch == "\n":
                self.lines.append([])
            elif ch == "\r":
                pass
            else:
                self.lines[-1].append((GLYPH_FALLBACK.get(ch, ch), self._current_color()))
            i += 1

    def snapshot(self):
        return tuple(tuple(cell for cell in line) for line in self.lines)


def load_events(path):
    with open(path, "r", encoding="utf-8") as f:
        lines = [ln for ln in f.read().splitlines() if ln.strip()]
    header = json.loads(lines[0])
    events = []
    for ln in lines[1:]:
        t, kind, data = json.loads(ln)
        if kind == "o":
            events.append((float(t), data))
    return header, events


def find_font(size):
    candidates = [
        "C:/Windows/Fonts/consola.ttf",
        "C:/Windows/Fonts/cour.ttf",
        "C:/Windows/Fonts/lucon.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
        "/System/Library/Fonts/Menlo.ttc",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                continue
    return ImageFont.load_default()


def trimmed_dims(snapshot):
    lines = list(snapshot)
    while lines and len(lines[-1]) == 0:
        lines.pop()
    width = max((len(ln) for ln in lines), default=0)
    return len(lines), max(width, 1)


def render_frame(snapshot, font, cell_w, line_h, pad_x, pad_y, height_chars, width_chars):
    img_w = pad_x * 2 + width_chars * cell_w
    img_h = pad_y * 2 + height_chars * line_h
    img = Image.new("RGB", (img_w, img_h), BG)
    draw = ImageDraw.Draw(img)
    for row, line in enumerate(snapshot):
        if row >= height_chars:
            break
        col = 0
        n = len(line)
        while col < n:
            color = line[col][1]
            run_start = col
            chars = []
            while col < n and line[col][1] == color:
                chars.append(line[col][0])
                col += 1
            x = pad_x + run_start * cell_w
            y = pad_y + row * line_h
            draw.text((x, y), "".join(chars), font=font, fill=color)
    return img


def main():
    parser = argparse.ArgumentParser(description="Render a .cast to an animated GIF")
    parser.add_argument("cast", help="input .cast file")
    parser.add_argument("out", help="output .gif file")
    parser.add_argument("--size", type=int, default=14, help="font size in px")
    parser.add_argument("--final-hold", type=float, default=2.5, help="seconds to hold the last frame")
    args = parser.parse_args()

    _, events = load_events(args.cast)
    if not events:
        print("no output events in cast", file=sys.stderr)
        return 1

    screen = Screen()
    frames = []  # (snapshot, time)
    for t, data in events:
        screen.feed(data)
        frames.append((screen.snapshot(), t))

    # Stable canvas sized to the final frame, so the window never resizes.
    height_chars, width_chars = trimmed_dims(frames[-1][0])

    font = find_font(args.size)
    cell_w = max(1, round(font.getlength("M")))
    line_h = args.size + 6
    pad_x = cell_w
    pad_y = line_h // 2

    images = []
    durations = []
    prev_key = None
    for idx, (snapshot, t) in enumerate(frames):
        next_t = frames[idx + 1][1] if idx + 1 < len(frames) else t + args.final_hold
        dur_ms = max(20, round((next_t - t) * 1000))
        key = snapshot
        if key == prev_key:
            durations[-1] += dur_ms  # merge identical consecutive frames
            continue
        prev_key = key
        images.append(render_frame(snapshot, font, cell_w, line_h, pad_x, pad_y, height_chars, width_chars))
        durations.append(dur_ms)

    images[0].save(
        args.out,
        save_all=True,
        append_images=images[1:],
        duration=durations,
        loop=0,
        optimize=True,
    )
    total = sum(durations) / 1000
    print(f"wrote {args.out}: {len(images)} frames, {width_chars}x{height_chars} chars, ~{total:.1f}s")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
