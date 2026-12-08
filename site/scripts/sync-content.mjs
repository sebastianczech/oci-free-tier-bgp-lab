// Turns the articles in ../docs/articles into course lessons under content/docs.
// Runs before `next dev` and `next build`. Everything it writes is gitignored:
//   content/docs/**/*.md and content/docs/**/meta.json, public/diagrams/
// Hand-written pages (content/docs/index.mdx, content/docs/<module>/index.mdx and quiz.mdx) are never touched.
import { copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { course, lessonId } from '../course.config.mjs';

const siteDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoDir = path.resolve(siteDir, '..');
const articlesDir = path.join(repoDir, course.articlesDir);
const diagramsDir = path.join(repoDir, course.diagramsDir);
const contentDir = path.join(siteDir, 'content/docs');
const publicDiagramsDir = path.join(siteDir, 'public/diagrams');

const { user, repo, branch } = course.repo;
const githubBlob = (repoPath) => `https://github.com/${user}/${repo}/blob/${branch}/${repoPath}`;

const LEVELS = {
  '🟢': 'beginner',
  '🟡': 'intermediate',
  '🟠': 'upper-intermediate',
  '🔴': 'advanced',
};

const published = course.modules
  .map((module, index) => ({ ...module, number: index }))
  .filter((module) => module.published);

// article file name -> course URL, for every published lesson
const lessonUrls = new Map(
  published.flatMap((module) =>
    module.lessons.map((lesson) => [lesson.file, `/docs/${module.slug}/${lesson.slug}`]),
  ),
);

const usedDiagrams = new Set();

/** Rewrites one link or image target from article-relative to site URLs. */
function rewriteTarget(target) {
  if (/^([a-z]+:|#)/i.test(target)) return target;

  const [file, fragment] = target.split('#');
  const hash = fragment ? `#${fragment}` : '';
  const repoPath = path.posix.normalize(path.posix.join(course.articlesDir, file));

  if (repoPath.startsWith(`${course.diagramsDir}/`)) {
    const name = path.posix.basename(repoPath);
    usedDiagrams.add(name);
    return `/diagrams/${name}`;
  }

  const article = path.posix.basename(repoPath);
  if (repoPath.startsWith(`${course.articlesDir}/`) && lessonUrls.has(article)) {
    return lessonUrls.get(article) + hash;
  }

  // An article that is not in the course yet, or any other repo file: link to GitHub.
  return githubBlob(repoPath) + hash;
}

/**
 * Removes the article series' table of contents (a numbered list where every item is another
 * article or "(this article)"), and the sentence that introduces it. The course has its own
 * navigation, and most of the list would link out to GitHub.
 */
function removeSeriesList(markdown) {
  const blocks = markdown.split(/\n{2,}/);
  const isSeriesList = (block) => {
    const lines = block.trim().split('\n');
    return (
      lines.length >= 5 &&
      lines.every((line) => /^\d+\.\s/.test(line) && (/\]\(\d{2}-[^)]+\.md\)/.test(line) || /\(this article\)/.test(line)))
    );
  };
  const out = [];
  for (const block of blocks) {
    if (isSeriesList(block)) {
      const intro = out.pop();
      if (intro !== undefined) {
        if (intro.trimEnd().endsWith(':')) {
          // drop the last sentence ("The next parts go layer by layer:"), keep the rest
          const kept = intro.trimEnd().replace(/(^|[.!?]\s+)[^.!?]*:$/, '$1').trim();
          if (kept) out.push(kept);
        } else {
          out.push(intro);
        }
      }
      continue;
    }
    out.push(block);
  }
  return out.join('\n\n');
}

/** Applies fn to the parts of a markdown document that are outside fenced code blocks. */
function outsideCode(markdown, fn) {
  return markdown
    .split(/(^```[\s\S]*?^```)/m)
    .map((part, i) => (i % 2 === 1 ? part : fn(part)))
    .join('');
}

const plainText = (markdown) =>
  markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[`*_]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

function firstSentences(text, max = 200) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = cut.lastIndexOf('. ');
  return end > 80 ? cut.slice(0, end + 1) : `${cut.trimEnd()}…`;
}

const yaml = (data) =>
  Object.entries(data)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join('\n');

async function buildLesson(module, lesson, order) {
  const source = await readFile(path.join(articlesDir, lesson.file), 'utf8');
  const lines = source.split('\n');

  const titleLine = lines.findIndex((line) => line.startsWith('# '));
  if (titleLine === -1) throw new Error(`${lesson.file}: no "# " title`);
  const title = lines[titleLine].slice(2).trim();

  let level;
  const body = lines
    .filter((line, i) => {
      if (i === titleLine) return false;
      // "*Part 3 of 14 in the ... series. Previous: ... Next: ...*": the site has its own navigation
      if (/^\*Part \d+ of \d+ /.test(line)) return false;
      const levelMatch = line.match(/^\*\*Level:\*\*\s*(\S+)/u);
      if (levelMatch) {
        level = LEVELS[levelMatch[1]];
        return false;
      }
      return true;
    })
    .join('\n')
    .replace(/^\n+/, '');

  const rewritten = outsideCode(removeSeriesList(body), (text) =>
    text.replace(/(!?\[[^\]]*\])\(([^)\s]+)\)/g, (_, label, target) => `${label}(${rewriteTarget(target)})`),
  );

  const firstParagraph = outsideCode(body, (text) => text)
    .split(/\n{2,}/)
    .find((block) => /^[A-Za-z[]/.test(block.trim()));
  const words = body.split(/\s+/).length;

  const frontmatter = yaml({
    title: lesson.title ?? title,
    articleTitle: title,
    description: firstParagraph ? firstSentences(plainText(firstParagraph)) : undefined,
    lesson: lessonId(module.slug, lesson.slug),
    module: module.slug,
    order,
    level,
    minutes: Math.max(5, Math.ceil(words / 180)),
    source: `${course.articlesDir}/${lesson.file}`,
  });

  const out = path.join(contentDir, module.slug, `${lesson.slug}.md`);
  await writeFile(out, `---\n${frontmatter}\n---\n\n${rewritten}`);
}

const exists = (p) =>
  stat(p).then(
    () => true,
    () => false,
  );

async function removeGenerated(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await removeGenerated(full);
      if ((await readdir(full)).length === 0) await rm(full, { recursive: true });
    } else if (entry.name.endsWith('.md') || entry.name === 'meta.json') {
      await rm(full);
    }
  }
}

await mkdir(contentDir, { recursive: true });
await removeGenerated(contentDir);
await rm(publicDiagramsDir, { recursive: true, force: true });
await mkdir(publicDiagramsDir, { recursive: true });

await writeFile(
  path.join(contentDir, 'meta.json'),
  JSON.stringify({ title: course.name, pages: ['index', ...published.map((m) => m.slug)] }, null, 2),
);

for (const module of published) {
  const dir = path.join(contentDir, module.slug);
  await mkdir(dir, { recursive: true });

  await writeFile(
    path.join(dir, 'meta.json'),
    JSON.stringify(
      {
        title: `${module.number}. ${module.title}`,
        defaultOpen: true,
        // index.mdx is left out on purpose: the folder itself then links to it.
        // The quiz comes last, so the last lesson's "next" link leads to it.
        pages: [
          ...module.lessons.map((l) => l.slug),
          ...((await exists(path.join(dir, 'quiz.mdx'))) ? ['quiz'] : []),
        ],
      },
      null,
      2,
    ),
  );

  if (!(await exists(path.join(dir, 'index.mdx')))) {
    console.warn(`sync-content: ${module.slug}/index.mdx is missing, writing a placeholder`);
    await writeFile(
      path.join(dir, 'index.md'),
      `---\n${yaml({ title: module.title, description: module.summary })}\n---\n`,
    );
  }

  for (const [i, lesson] of module.lessons.entries()) {
    await buildLesson(module, lesson, i + 1);
  }
}

for (const name of usedDiagrams) {
  await copyFile(path.join(diagramsDir, name), path.join(publicDiagramsDir, name));
}

const lessons = published.reduce((n, m) => n + m.lessons.length, 0);
console.log(
  `sync-content: ${published.length} module(s), ${lessons} lesson(s), ${usedDiagrams.size} diagram(s)`,
);
