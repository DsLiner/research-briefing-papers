# AI Research Briefing

**English** · [한국어](README.ko.md)

Read daily summaries in English or Korean of AI papers selected from [Hugging Face Trending Papers](https://huggingface.co/papers/trending). Each briefing explains the research question, walks through the method in three steps, and describes what the experiments show and where the findings fall short. Follow the link to the original paper to check the details.

[Open the briefing](https://research-briefing-papers.dsliner.chatgpt.site/) · [Browse papers](data/papers/) · [Explore daily rankings](data/trending.json)

The hosted site may require sign-in. The public archive works locally without an account. Select **English** or **한국어** in the reader. The local English edition includes each paper’s question, short answer, example, reported findings, limitations, and three method steps. Original illustrations, captions, and historical materials keep their source language. The hosted service is deployed separately and can lag behind this repository.

## Run locally

Use Node.js 22 or later. No package installation is required.

```sh
git clone https://github.com/DsLiner/research-briefing-papers.git
cd research-briefing-papers
node scripts/preview.mjs
```

Open [the local preview](http://127.0.0.1:4173/) to search papers, explore research topics, and compare rankings by date. Bookmarks stay in your browser. Set `PORT` before starting the server to use a different port.

Open [English](http://127.0.0.1:4173/?lang=en) or [한국어](http://127.0.0.1:4173/?lang=ko) directly. Explicit language links override the browser preference. Use `node scripts/build-snapshot.mjs ./dist` to generate a portable, read-only preview of the same reader. The UI uses a locally hosted copy of [Pretendard Variable](site/archive-files/pretendard-OFL.txt).

## Explore the repository

| Path | Contents |
|---|---|
| [site/index.html](site/index.html) | Web interface with search, filters, paper details, and figure display |
| [site/archive-files/](site/archive-files/) | Cover art and topic illustrations |
| [data/index.json](data/index.json) · [data/papers/](data/papers/) | Paper index and one Korean briefing per arXiv ID |
| [data/english.json](data/english.json) | English briefings keyed by the same paper and post IDs |
| [data/technical-posts.json](data/technical-posts.json) | Korean summaries of official vLLM blog posts |
| [data/trending.json](data/trending.json) | Daily totals and ranks for published items |
| [data/collections.json](data/collections.json) | Research tracks and archive tables of contents |
| [scripts/preview.mjs](scripts/preview.mjs) · [scripts/export-papers.mjs](scripts/export-papers.mjs) | Read-only preview server and feed importer |

The frontend preserves the HTML, CSS, and JavaScript recovered from the deployed site. The local server reads the JSON files in this repository. The production collection, publishing, and authentication services and the production database remain outside this repository. Original figures and captions stay with the papers. Some figure panels show Korean explanations or are omitted, and archived collections include only their tables of contents.

## Refresh the archive

Keep any authorized `/api/feed` export outside the repository. Run these commands in Bash from the repository root.

```sh
node scripts/export-papers.mjs --feed < ../feed.json
node --test
```

The importer selects reviewed entries and keeps only public fields. It separates the source date (`originalDate`) from the briefing date (`publishedAt`), removes version suffixes from arXiv IDs, and stores posts and rankings separately. Partial imports preserve existing papers. Add the matching English text to `data/english.json` before running the publication tests. Each ID needs `question`, `answer`, `example`, `finding`, `limit` and a three-item `steps` array. The English reader flags untranslated entries and preserves the original Korean content.

To import an array of verified arXiv records, run `node scripts/export-papers.mjs < ../verified.json`. The importer requires `id`, `title`, `category`, and `summary`. For new records, the publication tests also check the date, three `steps`, and a `guide` with `question`, `answer`, `example`, `finding`, and `limit`.

## Sync and releases

The daily briefing task checks for code and publication updates at 09:00 Korea Standard Time. The hosted site is deployed separately. Under [Git Flow](AGENTS.md), feature branches go through pull request checks before merging into `develop`. Merging a `release/*` or `hotfix/*` branch into `main` creates a version tag.
