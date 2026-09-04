#!/usr/bin/env python3

from __future__ import annotations

import argparse
import html
from pathlib import Path

from markdown_it import MarkdownIt


def document_title(markdown: str) -> str:
    for line in markdown.splitlines():
        if line.startswith("# "):
            return line[2:].strip() or "Chainjump"
    return "Chainjump"


def render_document(markdown: str) -> str:
    rendered_markdown = MarkdownIt("commonmark", {"html": True}).render(markdown)
    title = html.escape(document_title(markdown))

    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="Chainjump protocol documentation">
  <meta name="theme-color" content="#f1f0e8">
  <title>{title} — Chainjump docs</title>
  <style>
    :root {{
      color-scheme: light;
      font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont,
        "Segoe UI", sans-serif;
      color: #171a17;
      background: #eeede4;
    }}
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0;
      background: #eeede4;
      color: #171a17;
    }}
    .site-header {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: min(calc(100% - 3rem), 72rem);
      height: 5.25rem;
      margin: 0 auto;
      border-bottom: 1px solid rgba(23, 26, 23, 0.14);
    }}
    .brand {{
      color: inherit;
      font-size: 1.15rem;
      font-weight: 750;
      letter-spacing: -0.04em;
      text-decoration: none;
    }}
    .brand-mark {{
      display: inline-grid;
      width: 1.75rem;
      height: 1.75rem;
      margin-right: 0.5rem;
      place-items: center;
      border-radius: 0.45rem;
      background: #171a17;
      color: #d8ff55;
      font-size: 0.9rem;
    }}
    .brand-mark svg {{
      width: 1.25rem;
      height: 1.25rem;
    }}
    .brand-mark path {{
      fill: none;
      stroke: currentColor;
      stroke-width: 2.3;
      stroke-linecap: round;
      stroke-linejoin: round;
    }}
    .docs-label {{
      color: #62675f;
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.11em;
      text-transform: uppercase;
    }}
    main {{
      width: min(calc(100% - 3rem), 52rem);
      margin: 0 auto;
      padding: 5rem 0 8rem;
      line-height: 1.7;
    }}
    h1, h2, h3, h4, h5, h6 {{
      font-family: Georgia, "Times New Roman", serif;
      font-weight: 400;
      line-height: 1.25;
      letter-spacing: -0.035em;
    }}
    h1 {{ margin-top: 0; font-size: clamp(3rem, 9vw, 5.5rem); }}
    h2 {{ margin-top: 2.5rem; font-size: 2rem; }}
    a {{ color: #385b00; text-underline-offset: 0.18em; }}
    img {{ max-width: 100%; }}
    pre {{ overflow-x: auto; padding: 1rem; }}
    pre, code {{ background: #deddd3; border-radius: 0.3rem; }}
    :not(pre) > code {{ padding: 0.125rem 0.3rem; }}
    blockquote {{
      margin-left: 0;
      padding-left: 1rem;
      border-left: 0.25rem solid #a9df16;
      color: #52574f;
    }}
    @media (max-width: 40rem) {{
      .site-header, main {{ width: min(calc(100% - 1.5rem), 52rem); }}
      main {{ padding-top: 3.5rem; }}
    }}
  </style>
</head>
<body>
  <header class="site-header">
    <a class="brand" href="https://chainjump.org"><span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 28 28"><path d="M5.25 22.75 11.75 16.25M16.25 11.75l6.5-6.5M16.75 5.25h6v6"></path><path d="m8.65 13.15 6.2 6.2m-1.7-10.7 6.2 6.2"></path></svg></span>chainjump</a>
    <span class="docs-label">Documentation</span>
  </header>
  <main>
{rendered_markdown}  </main>
</body>
</html>
"""


def main() -> None:
    parser = argparse.ArgumentParser(description="Render the website Markdown")
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    arguments = parser.parse_args()

    markdown = arguments.source.read_text(encoding="utf-8")
    rendered_document = render_document(markdown)

    arguments.destination.parent.mkdir(parents=True, exist_ok=True)
    temporary_destination = arguments.destination.with_suffix(".html.tmp")
    temporary_destination.write_text(rendered_document, encoding="utf-8")
    temporary_destination.chmod(0o644)
    temporary_destination.replace(arguments.destination)


if __name__ == "__main__":
    main()
