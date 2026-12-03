# ToolVane

**ToolVane** ([vane.toolsaid.com](https://vane.toolsaid.com)) is a fast, zero-database, Git-based open-source tool directory. Developers and makers submit tools via GitHub Pull Requests, and a zero-dependency Go Static Site Generator (SSG) compiles all tool JSON files into static HTML pages, SEO assets, and an instant client-side search index ready for Cloudflare Pages.

## Features

- **Zero-dependency Go SSG:** Uses only the Go standard library (`html/template`, `encoding/json`, `encoding/xml`, `net/url`, `os`, `path/filepath`).
- **Conflict-free Git storage:** One JSON file per tool inside `data/tools/`.
- **Instant client-side search & filtering:** Multi-token search, category filters, Open Source toggle, URL query sync, and `/` keyboard shortcut via Vanilla JS (`static/app.js`).
- **Dark mode & responsive UI:** Tailwind CSS with class-based dark mode persistence and zero-FOUC inline initialization.
- **SEO & embeddable badges:** Per-tool detail pages, category pages, Schema.org JSON-LD, `sitemap.xml`, `robots.txt`, and copyable SVG badge snippets (`static/badge.svg`).
- **Automated PR & Issue-to-PR validation:** GitHub Actions runs `go vet`, `go test`, and `go run ./cmd/build` on every Pull Request, and automatically turns Issue Form submissions into validated PRs.

## Project Structure

```text
.
├── .github/workflows/validate-pr.yml  # PR schema & build validation
├── cmd/build/
│   ├── main.go                        # Golang Static Site Generator
│   └── main_test.go                   # Build & schema validation tests
├── data/tools/                        # Individual tool JSON files
├── templates/                         # Semantic HTML5 + Tailwind templates
│   ├── base.html
│   ├── index.html
│   ├── tool.html
│   └── category.html
├── static/
│   ├── app.js                         # Instant search, filtering & copy-badge
│   └── badge.svg                      # "Featured on ToolVane" SVG badge
├── dist/                              # Generated static site (gitignored)
├── CONTRIBUTING.md                    # 3-step PR submission guide
├── README.md
└── go.mod
```

## Local Development

### Prerequisites
- Go **1.22+**

### Build the Static Site

```bash
go run ./cmd/build
```

Optional flags:
- `-base-url https://your-domain.com` (or set `SITE_URL` environment variable; defaults to `https://vane.toolsaid.com`)
- `-validate-only` (validates `data/tools/*.json` without writing `dist/`)
- `-out dist` (output directory)

### Run Tests & Vet

```bash
go vet ./...
go test -v ./...
```

### Preview Locally

Serve the generated `dist/` directory using any static file server, for example:

```bash
python -m http.server 8080 --directory dist
```

## Deploying to Cloudflare Pages

Configure your Cloudflare Pages project with:
- **Build command:** `go run ./cmd/build`
- **Build output directory:** `dist`
- **Environment variable (optional):** `SITE_URL=https://your-custom-domain.com`

## Contributing

Want to list your tool? Follow the 3-step instructions in [CONTRIBUTING.md](CONTRIBUTING.md).
