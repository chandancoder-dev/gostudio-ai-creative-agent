import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

const sampleMarkdown = `# Concept: "The Trace"

## Visual direction

First paragraph with **bold emphasis** and *italic nuance*.

Second paragraph with \`inlineCode()\` and a [reference link](https://example.com).

- **Lighting:** Strong light-and-shadow contrast.
- **Hero shot:** The bottle on polished black stone.
  - Nested rim light detail
  - Subtle mist reflection

1. Frame the hero product
2. Balance specular highlights

> Keep the silhouette sharp against the charcoal backdrop.

\`\`\`json
{
  "aspect_ratio": "16:9",
  "mood": "editorial"
}
\`\`\`

| Pass | Focus | Status |
| --- | --- | --- |
| Key light | Bottle rim | Ready |

---
`;

const components = {
  a({ node: _node, href, children, ...props }) {
    const isExternal =
      typeof href === "string" && /^https?:\/\//i.test(href);
    return React.createElement(
      "a",
      {
        href,
        ...(isExternal
          ? { target: "_blank", rel: "noopener noreferrer" }
          : {}),
        ...props,
      },
      children,
    );
  },
  table({ node: _node, children, ...props }) {
    return React.createElement(
      "div",
      { className: "md-table-wrap" },
      React.createElement("table", props, children),
    );
  },
};

function renderMd(content) {
  return renderToStaticMarkup(
    React.createElement(
      "div",
      { className: "message-markdown" },
      React.createElement(
        Markdown,
        { remarkPlugins: [remarkGfm], components },
        content,
      ),
    ),
  );
}

test("renders full GFM Markdown sample without raw Markdown symbols", () => {
  const html = renderMd(sampleMarkdown);
  assert.match(html, /<h1>Concept: &quot;The Trace&quot;<\/h1>/);
  assert.match(html, /<h2>Visual direction<\/h2>/);
  assert.match(html, /<strong>bold emphasis<\/strong>/);
  assert.match(html, /<em>italic nuance<\/em>/);
  assert.match(html, /<code>inlineCode\(\)<\/code>/);
  assert.match(
    html,
    /<a href="https:\/\/example\.com" target="_blank" rel="noopener noreferrer">reference link<\/a>/,
  );
  assert.match(html, /<ul>[\s\S]*<ul>[\s\S]*Nested rim light detail/);
  assert.match(html, /<ol>[\s\S]*Frame the hero product/);
  assert.match(html, /<blockquote>[\s\S]*Keep the silhouette sharp/);
  assert.match(html, /<pre><code class="language-json">/);
  assert.match(html, /<div class="md-table-wrap"><table>/);
  assert.match(html, /<hr\/>/);

  assert.doesNotMatch(html, /\*\*Lighting:\*\*/);
  assert.doesNotMatch(html, /## Visual direction/);
  assert.doesNotMatch(html, /```json/);
});

test("does not execute or render raw HTML tags from model output", () => {
  const html = renderMd('Hello <script>alert("xss")</script> **world**');
  assert.doesNotMatch(html, /<script>/i);
  assert.match(html, /<strong>world<\/strong>/);
});

test("handles partial streaming Markdown snapshots cleanly", () => {
  const partial1 = renderMd("**Concept:** \"The");
  assert.match(partial1, /<strong>Concept:<\/strong>/);

  const partial2 = renderMd('**Concept:** "The Trace"\n\n- **Lighting:**');
  assert.match(partial2, /<ul>[\s\S]*<strong>Lighting:<\/strong>/);
});
