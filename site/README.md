# Idle to Established: the course site

The lab's article series as a course: modules, lessons, progress tracking and a quiz per module. Built with [Fumadocs](https://fumadocs.dev) on Next.js, shadcn/ui (Base UI), and exported as a static site for Cloudflare Pages.

## Run locally

```bash
cd site
npm install
npm run dev        # http://localhost:3000
```

`npm run build` writes the static site to `out/`; `npm start` serves it.

## Where the content comes from

The articles in `../docs/articles` stay the only source of the lesson text. `scripts/sync-content.mjs` runs before `dev` and `build`, and generates from them:

- `content/docs/<module>/<lesson>.md`: the article without its title, series line and level line, with links rewritten (lessons in the course link to each other, everything else to GitHub);
- `content/docs/**/meta.json`: the sidebar order;
- `public/diagrams/`: the PNGs the lessons use.

All of it is gitignored. The course structure lives in `course.config.mjs`: set `published: true` on a module to add it. Each published module needs a hand-written `content/docs/<module>/index.mdx` with `<ModuleProgress module="…" />`, and a `content/docs/<module>/quiz.mdx` with `<Quiz id="…" questions={[…]} />`. The sync puts the quiz last in the module's sidebar, so it follows the last lesson.

Progress is kept in the browser's `localStorage`: no accounts, no backend.

## Logo and app icons

`scripts/build-icons.mjs` draws the mark (an idle peer, a link that turns from dashed to solid, an established peer) and writes the favicon, the Apple touch icon and the web app manifest icons. They are committed; run `npm run icons` after changing the design. On iPhone and iPad, *Share → Add to Home Screen* installs the site as an app; Chrome on desktop offers *Install* in the address bar.

## Cloudflare Workers

The site is deployed as a Worker with static assets: `wrangler.jsonc` points Wrangler at `out/`, with `out/404.html` for unknown paths. In *Workers & Pages → Create → Import a repository*:

| Setting | Value |
|---|---|
| Project name | `idle-to-established` (the same as `name` in `wrangler.jsonc`) |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` (the default) |
| Root directory (*Advanced settings*) | `site` |
| Node version | from `.node-version` (22) |

The build reads `../docs/articles` and `../diagrams`, so the build needs the whole repository, which Workers Builds clones by default. The root directory only changes where the commands run.

To check the config without deploying: `npm run build && npx wrangler deploy --dry-run`.
