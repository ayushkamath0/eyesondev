# Publisher credits and reuse

Reviewed December 27, 2026. The public edition contains factual metadata, publisher headlines, dates, supplied author names, links and separate EyesOnDev explanations. It excludes article bodies, copied code, illustrations, logos, comments, raw feeds and email bylines. Summaries paraphrase technical facts. Project plans, effort estimates and acceptance criteria are independent editorial work. No publisher endorsement is implied.

| Feed | Terms and handling |
|---|---|
| [Rust Blog](https://blog.rust-lang.org/feed.xml) | The [blog repository](https://github.com/rust-lang/blog.rust-lang.org) offers MIT or Apache 2.0. EyesOnDev selects MIT and includes the [notice](public/rust-license.txt) in the reader and static output. |
| [Go Blog](https://go.dev/blog/feed.atom) | [Go copyright](https://go.dev/copyright) identifies CC BY 4.0 with exceptions and separate BSD code terms. The reader links the original entry and preserves the feed byline. No code or third-party assets are reused. |
| [Kubernetes Blog](https://kubernetes.io/feed.xml) | The [website repository](https://github.com/kubernetes/website) identifies CC BY 4.0. The reader credits each original permalink and names the blog when no individual byline is supplied. Selected explanations include named author credits where available. |
| [OpenAI](https://openai.com/news/rss.xml) | AI & ML · [Publisher policies or repository notice](https://openai.com/policies/terms-of-use/) |
| [Hugging Face](https://huggingface.co/blog/feed.xml) | AI & ML · [Publisher policies or repository notice](https://huggingface.co/terms-of-service) |
| [Google DeepMind](https://deepmind.google/blog/rss.xml) | AI & ML · [Publisher policies or repository notice](https://policies.google.com/terms) |
| [Anthropic Claude Code](https://github.com/anthropics/claude-code/releases.atom) | AI & ML · [Publisher policies or repository notice](https://github.com/anthropics/claude-code/blob/main/LICENSE.md) |
| [Python Insider](https://blog.python.org/feeds/posts/default?alt=rss) | Languages · [Publisher policies or repository notice](https://www.python.org/about/legal/) |
| [TypeScript](https://devblogs.microsoft.com/typescript/feed/) | Languages · [Publisher policies or repository notice](https://www.microsoft.com/en-us/legal/terms-of-use) |
| [React](https://react.dev/rss.xml) | Web & Backend · [Publisher policies or repository notice](https://github.com/reactjs/react.dev/blob/main/LICENSE-DOCS.md) |
| [Next.js](https://nextjs.org/feed.xml) | Web & Backend · [Publisher policies or repository notice](https://vercel.com/legal/terms) |
| [Node.js](https://nodejs.org/en/feed/blog.xml) | Web & Backend · [Publisher policies or repository notice](https://github.com/nodejs/nodejs.org/blob/main/LICENSE) |
| [PostgreSQL](https://www.postgresql.org/news.rss) | Data & Databases · [Publisher policies or repository notice](https://www.postgresql.org/about/policies/) |
| [GitHub Changelog](https://github.blog/changelog/feed/) | Infrastructure & Tools · [Publisher policies or repository notice](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service) |

[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) attribution includes links to source and license and an indication of paraphrasing. See Sources & credits and the original link on each story. Article-specific exceptions take precedence. Do not automatically expand storage to full content. If attribution changes or a withdrawal is requested, pause refresh and publication, correct the record and any associated recipe and baseline, then rebuild and verify the new edition. Previously saved browser copies may remain.

The client starts one anonymous fetch per feed per cycle, conditional headers where available, bounded retries and no article crawling. No numeric publisher quota is assumed. The runtime dependency notices are bundled at build time.

The eleven additional feeds are link indexes. Their publisher policies and article-specific terms remain separate. No general MIT or CC BY grant is assumed for these entries. Hugging Face hosts contributor posts. Claude Code entries are Anthropic release tags. PostgreSQL news includes community projects. A listing does not imply publisher authorship of every linked item.

[Publisher configuration](publishers.json) defines the exact feed, HTTPS article prefix, optional path pattern and terms link. Only the GitHub Changelog redirect to the exact blog.github.com feed is accepted. Tracking queries and fragments are removed. OpenAI entries are limited to /index/ and Claude Code to version tags. Entries with unsafe links, ambiguous timestamps, email-like titles or markup are skipped. The [test fixtures](tests/feed-fixtures.json) contain one reduced metadata record per feed from December 27, 2026. Full XML is excluded.
