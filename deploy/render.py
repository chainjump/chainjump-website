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
  <title>{title}</title>
  <style>
    :root {{
      color-scheme: light dark;
      font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont,
        "Segoe UI", sans-serif;
    }}
    body {{
      margin: 0;
      background: #fff;
      color: #171717;
    }}
    main {{
      box-sizing: border-box;
      width: min(100%, 48rem);
      margin: 0 auto;
      padding: 4rem 1.5rem;
      line-height: 1.65;
    }}
    h1, h2, h3, h4, h5, h6 {{
      line-height: 1.25;
    }}
    a {{ color: #075cc9; }}
    img {{ max-width: 100%; }}
    pre {{ overflow-x: auto; padding: 1rem; }}
    pre, code {{ background: #f3f4f6; border-radius: 0.25rem; }}
    :not(pre) > code {{ padding: 0.125rem 0.3rem; }}
    blockquote {{
      margin-left: 0;
      padding-left: 1rem;
      border-left: 0.25rem solid #d1d5db;
      color: #525252;
    }}
    @media (prefers-color-scheme: dark) {{
      body {{ background: #111; color: #eee; }}
      a {{ color: #75b7ff; }}
      pre, code {{ background: #262626; }}
      blockquote {{ color: #c4c4c4; border-color: #525252; }}
    }}
  </style>
</head>
<body>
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
