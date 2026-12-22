"""Render release README snapshots into the project pages (markdown-it-py==3.0.0)."""
from html import escape
from pathlib import Path
import re

from markdown_it import MarkdownIt

root = Path(__file__).resolve().parent.parent
parser = MarkdownIt("commonmark", {"html": False}).enable(["table", "strikethrough"])


def render_link(tokens, index, options, env):
    token = tokens[index]
    if (token.attrGet("href") or "").startswith(("https://", "http://")):
        token.attrSet("target", "_blank")
        token.attrSet("rel", "noopener noreferrer")
    return parser.renderer.renderToken(tokens, index, options, env)


parser.renderer.rules["link_open"] = render_link
for source in sorted((root / "content/install").glob("*.md")):
    markdown = source.read_text(encoding="utf-8-sig")
    lines = markdown.splitlines(keepends=True)
    tokens = parser.parse(markdown)
    headings = [
        (token.map[0], token.map[1], tokens[index + 1].content)
        for index, token in enumerate(tokens)
        if token.type == "heading_open" and token.tag in {"h1", "h2"}
    ]
    assert headings and headings[0][0] == 0 and any(title == "安装方法" for _, _, title in headings)
    chunks = []
    for index, (_, content_start, title) in enumerate(headings):
        end = headings[index + 1][0] if index + 1 < len(headings) else len(lines)
        content = parser.render("".join(lines[content_start:end]))
        opened = " open" if title == "安装方法" else ""
        chunks.append(f"        <details{opened}><summary>{escape(title)}</summary><div>\n{content}</div></details>")
    generated = (
        '      <section class="install-notes" id="installation">\n'
        '        <h2 data-en="Installation">安装说明</h2>\n'
        '        <p><strong data-en="This patch does not include the game. Please purchase and install a legitimate copy before using the patch.">'
        '本补丁不包含游戏本体，请自行购买并安装正版游戏后使用。</strong></p>\n'
        + "\n".join(chunks) + "\n      </section>"
    )
    page = root / "projects" / (source.stem + ".html")
    html, count = re.subn(
        r'      <section(?: class="install-notes" id="installation")?>\n        <h2 data-en="Installation">安装说明</h2>[\s\S]*?      </section>',
        lambda _: generated, page.read_text(encoding="utf-8"), count=1
    )
    assert count == 1, page
    page.write_text(html, encoding="utf-8")
