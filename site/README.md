# Idle to Established: the course site

The lab's article series as an interactive course: topology map, split-pane lab view, progress tracking and a quiz per module. Built with [Astro](https://astro.build), Tailwind CSS v4, shadcn/ui (Base UI) React islands, and [Pagefind](https://pagefind.app) static search, deployed as static assets on Cloudflare Workers.

## Run locally

```bash
cd site
npm install
npm run dev        # http://localhost:4321
```

`npm run build` exports the static site to `out/` and generates the Pagefind search index in `out/pagefind/`; `npm start` serves `out/`.

## Where the content comes from

The articles in `../docs/articles` stay the only source of the lesson text. `scripts/sync-content.mjs` runs before `dev` and `build`, and generates from them:

- `content/docs/<module>/<lesson>.md`: the article without its title, series line and level line, with links rewritten (lessons in the course link to each other, everything else to GitHub);
- `public/diagrams/`: the PNGs the lessons use;
- `.source/lab-data.json`: extracted lesson diagrams, per-exercise commands grouped by host (`cpe`, `router-1`, `laptop`, `kind`, `grafana`), and live repository config files mapped in `course.config.mjs`.

All of it is gitignored. The course structure lives in `course.config.mjs`: set `published: true` on a module to add it. Each published module needs a hand-written `content/docs/<module>/index.mdx` with `<ModuleProgress module="…" />`, and a `content/docs/<module>/quiz.mdx` with `<Quiz id="…" questions={[…]} />`.

Progress (completed lessons, exercise checkboxes, and quiz scores) is kept in the browser's `localStorage` with JSON export/import: no accounts, no backend.

## Logo and app icons

`scripts/build-icons.mjs` draws the mark (an idle peer, a link that turns from dashed to solid, an established peer) and writes the favicon, the Apple touch icon and the web app manifest icons into `brand/` and `public/`. They are committed; run `npm run icons` after changing the design. On iPhone and iPad, *Share → Add to Home Screen* installs the site as an app; Chrome on desktop offers *Install* in the address bar.

## Cloudflare Workers

The site is deployed as a Worker with static assets: `wrangler.jsonc` points Wrangler at `out/`, with `out/404.html` for unknown paths. In *Workers & Pages → Create → Import a repository*:

| Setting | Value |
|---|---|
| Project name | `idle-to-established` (the same as `name` in `wrangler.jsonc`) |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` (the default) |
| Root directory (*Advanced settings*) | `site` |
| Node version | from `.node-version` (22) |

The build reads `../docs/articles`, `../diagrams`, and config files (`*.tf`, `templates/`, `k8s/`), so the build needs the whole repository, which Workers Builds clones by default. The root directory only changes where the commands run.

To check the config without deploying: `npm run build && npx wrangler deploy --dry-run`.
