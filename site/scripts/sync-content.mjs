// Turns the articles in ../docs/articles into course lessons under content/docs.
// Runs before `next dev` and `next build`. Everything it writes is gitignored:
//   content/docs/**/*.md, content/docs/**/meta.json, public/diagrams/, .source/lab-data.json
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
const labDataPath = path.join(siteDir, '.source/lab-data.json');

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

const availableDiagrams = new Set(await readdir(diagramsDir));
const usedDiagrams = new Set();
/** @type {Record<string, { diagrams: { src: string, darkSrc?: string, alt: string }[], exercises: { id: string, title: string, commands: { host: string, code: string, lang: string, context?: string }[] }[], configs: { path: string, lang: string, content: string, githubUrl: string }[] }>} */
const labData = {};

const darkDiagramName = (name) => name.replace(/(\.[^.]+)$/, '-dark$1');

function darkDiagramSrc(src) {
  const name = path.posix.basename(src);
  const darkName = darkDiagramName(name);
  return darkName !== name && availableDiagrams.has(darkName) ? `/diagrams/${darkName}` : undefined;
}

const escapeHtmlAttr = (value) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/** Rewrites `/diagrams/*.png` embeds to theme-aware dual <img> pairs when a `-dark` variant exists. */
function renderThemeAwareDiagrams(markdown) {
  return outsideCode(markdown, (text) =>
    text.replace(/!\[([^\]]*)\]\((\/diagrams\/[^)\s]+)\)/g, (match, alt, src) => {
      const darkSrc = darkDiagramSrc(src);
      if (!darkSrc) return match;
      const safeAlt = escapeHtmlAttr(alt);
      const safeSrc = escapeHtmlAttr(src);
      const safeDark = escapeHtmlAttr(darkSrc);
      return `<span class="diagram-pair" data-diagram-light="${safeSrc}" data-diagram-dark="${safeDark}"><img src="${safeSrc}" alt="${safeAlt}" class="diagram-light" loading="lazy" decoding="async" /><img src="${safeDark}" alt="${safeAlt}" class="diagram-dark" loading="lazy" decoding="async" /></span>`;
    }),
  );
}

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

/** Strips fenced code blocks from markdown. */
function stripCode(markdown) {
  return markdown
    .split(/(^```[\s\S]*?^```)/m)
    .filter((_, i) => i % 2 === 0)
    .join('\n\n');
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

const slugify = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

function guessConfigLang(repoPath) {
  if (repoPath.endsWith('.tf')) return 'hcl';
  if (repoPath.endsWith('.yaml') || repoPath.endsWith('.yml') || repoPath.endsWith('yaml.tftpl')) return 'yaml';
  if (repoPath.endsWith('.alloy.tftpl')) return 'hcl';
  if (repoPath.endsWith('.conf') || repoPath.endsWith('.conf.tftpl') || repoPath.endsWith('daemons')) return 'ini';
  return 'plaintext';
}

/**
 * Infers which lab host a command block belongs to using the surrounding prose,
 * language tag, and command content.
 */
function inferHost(lang, code, contextText) {
  const ctx = contextText.toLowerCase();
  const body = code.toLowerCase();

  if (lang === 'logql' || lang === 'alloy' || /\{service_name=|grafana|loki/.test(body)) {
    return 'grafana';
  }
  if (/^\s*#\s*router-1\b/m.test(body) || /on\s+`?router-1`?/i.test(ctx) || /from\s+`?router-1`?/i.test(ctx)) {
    return 'router-1';
  }
  if (/^\s*#\s*cpe\b/m.test(body) || /on\s+(the\s+)?`?cpe`?/i.test(ctx) || /from\s+(the\s+)?`?cpe`?/i.test(ctx)) {
    return 'cpe';
  }
  if (/\bkubectl\b|\bcalicoctl\b|\bkind\b|\bhelm\b|docker\s+exec\s+bgp-lab-tor/.test(body)) {
    return 'kind';
  }
  if (/\bterraform\b|\boci\s+|\bssh\s+|\btailscale\s+status\b/.test(body) || /on\s+(your|the)\s+laptop/i.test(ctx)) {
    return 'laptop';
  }
  if (/ipsec\s+|vti1|vti2|169\.254\.|192\.168\.100|172\.16\.0\.10|tailscale/.test(body)) {
    return 'cpe';
  }
  if (/10\.0\.1\.11|10\.255\.0\.1|nginx|router-1/.test(body)) {
    return 'router-1';
  }
  if (/vtysh|show ip bgp|show bgp|show bfd|conf t/.test(body)) {
    return /router-1/.test(ctx) ? 'router-1' : 'cpe';
  }
  if (/oci\s+console|in\s+the\s+oci\s+console|oci\s+cli/i.test(ctx)) {
    return 'oci';
  }
  return 'laptop';
}

/** Checks if a fenced code block looks like runnable commands rather than pure output. */
function isRunnableCode(lang, code) {
  const normalized = (lang || '').toLowerCase();
  if (['bash', 'sh', 'shell', 'zsh', 'logql', 'hcl', 'yaml'].includes(normalized)) {
    // Skip blocks that are clearly pure command output (e.g. bgp summary tables without commands).
    const firstLine = code.trim().split('\n')[0] || '';
    if (normalized === '' && /^(Neighbor|BGP|Codes:|Kernel|PING|HTTP\/|NAME\s+READY)/.test(firstLine)) {
      return false;
    }
    return true;
  }
  // Unlabelled blocks that contain FRR vtysh or CLI commands
  if (!normalized && /^(sudo |vtysh|ip |ping |curl |traceroute |tcpdump |kubectl |docker |terraform |conf t|router bgp|neighbor |show |clear |no )/m.test(code.trim())) {
    return true;
  }
  return false;
}

/**
 * Extracts diagrams, exercises, and host-grouped runbook commands from rewritten lesson markdown.
 */
function extractLabData(rewritten) {
  const diagrams = [];
  outsideCode(rewritten, (text) => {
    for (const match of text.matchAll(/!\[([^\]]*)\]\((\/diagrams\/[^)\s]+)\)/g)) {
      const src = match[2];
      const darkSrc = darkDiagramSrc(src);
      diagrams.push(darkSrc ? { alt: match[1], src, darkSrc } : { alt: match[1], src });
    }
    return text;
  });

  // Split into sections by ## or ### headings outside fenced code blocks.
  const lines = rewritten.split('\n');
  const sections = [];
  let inFence = false;
  let current = { heading: '', level: 0, lines: [] };

  for (const line of lines) {
    if (/^```/.test(line)) {
      inFence = !inFence;
      current.lines.push(line);
      continue;
    }
    const headingMatch = !inFence ? line.match(/^(#{2,3})\s+(.+)$/) : null;
    if (headingMatch) {
      const level = headingMatch[1].length;
      const heading = headingMatch[2].trim();
      // Keep `### Solution` attached to its parent `## Exercise:` section.
      if (level === 3 && /^Solution$/i.test(heading) && current.level === 2 && /^Exercise/i.test(current.heading)) {
        current.lines.push(line);
      } else {
        sections.push(current);
        current = { level, heading, lines: [] };
      }
    } else {
      current.lines.push(line);
    }
  }
  sections.push(current);

  const exercises = [];
  for (const sec of sections) {
    const isExercise =
      /^Exercise(\s+\d+)?:/i.test(sec.heading) ||
      /^(Deploy|Smoke test)$/i.test(sec.heading);
    if (!isExercise) continue;

    const sectionBody = sec.lines.join('\n');
    const commands = [];
    const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
    let lastEnd = 0;

    for (const match of sectionBody.matchAll(fenceRegex)) {
      const lang = (match[1] || '').trim().toLowerCase();
      const code = match[2].trim();
      const before = sectionBody.slice(lastEnd, match.index ?? 0);
      lastEnd = (match.index ?? 0) + match[0].length;

      if (!code || !isRunnableCode(lang, code)) continue;

      const contextParagraphs = before
        .trim()
        .split(/\n{2,}/)
        .filter(Boolean);
      const lastContext = contextParagraphs[contextParagraphs.length - 1] || '';
      const cleanContext = plainText(lastContext);

      // Some code blocks explicitly switch hosts via `# cpe` and `# router-1` comments.
      const host = inferHost(lang, code, `${sec.heading} ${cleanContext}`);
      commands.push({
        host,
        code,
        lang: lang || 'bash',
        context: cleanContext ? firstSentences(cleanContext, 140) : undefined,
      });
    }

    exercises.push({
      id: slugify(sec.heading),
      title: sec.heading,
      commands,
    });
  }

  return { diagrams, exercises };
}

async function loadConfigs(configPaths = []) {
  const items = [];
  for (const relPath of configPaths) {
    const full = path.join(repoDir, relPath);
    if (!(await exists(full))) {
      console.warn(`sync-content: config file not found: ${relPath}`);
      continue;
    }
    const content = await readFile(full, 'utf8');
    items.push({
      path: relPath,
      lang: guessConfigLang(relPath),
      content: content.trimEnd(),
      githubUrl: githubBlob(relPath),
    });
  }
  return items;
}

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

  const firstParagraph = stripCode(body)
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .find(
      (block) =>
        block &&
        !block.startsWith('#') &&
        !block.startsWith('![') &&
        !block.startsWith('|') &&
        !block.startsWith('>') &&
        !/^([-*+]|\d+\.)\s/.test(block) &&
        plainText(block).length > 0,
    );
  const words = body.split(/\s+/).length;

  const id = lessonId(module.slug, lesson.slug);
  const { diagrams, exercises } = extractLabData(rewritten);
  const configs = await loadConfigs(lesson.configs);
  const resolvedTitle = lesson.title ?? title;
  const minutes = Math.max(5, Math.ceil(words / 180));
  const sourcePath = `${course.articlesDir}/${lesson.file}`;

  labData[id] = {
    title: resolvedTitle,
    articleTitle: title,
    level,
    minutes,
    labMinutes: lesson.labMinutes,
    diagram: diagrams[0]?.src,
    source: sourcePath,
    diagrams,
    exercises,
    configs,
  };

  const frontmatter = yaml({
    title: resolvedTitle,
    articleTitle: title,
    description: firstParagraph ? firstSentences(plainText(firstParagraph)) : undefined,
    lesson: id,
    module: module.slug,
    order,
    level,
    minutes,
    labMinutes: lesson.labMinutes,
    diagram: diagrams[0]?.src,
    source: sourcePath,
  });

  const lessonMarkdown = renderThemeAwareDiagrams(rewritten);
  const out = path.join(contentDir, module.slug, `${lesson.slug}.md`);
  await writeFile(out, `---\n${frontmatter}\n---\n\n${lessonMarkdown}`);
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
await mkdir(path.dirname(labDataPath), { recursive: true });

for (const module of published) {
  const dir = path.join(contentDir, module.slug);
  await mkdir(dir, { recursive: true });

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

let copiedDarkDiagrams = 0;
for (const name of usedDiagrams) {
  await copyFile(path.join(diagramsDir, name), path.join(publicDiagramsDir, name));
  const darkName = darkDiagramName(name);
  if (darkName !== name && availableDiagrams.has(darkName)) {
    await copyFile(path.join(diagramsDir, darkName), path.join(publicDiagramsDir, darkName));
    copiedDarkDiagrams += 1;
  }
}

await writeFile(labDataPath, JSON.stringify(labData, null, 2));

const lessons = published.reduce((n, m) => n + m.lessons.length, 0);
const totalConfigs = Object.values(labData).reduce((n, d) => n + d.configs.length, 0);
const totalExercises = Object.values(labData).reduce((n, d) => n + d.exercises.length, 0);
console.log(
  `sync-content: ${published.length} module(s), ${lessons} lesson(s), ${usedDiagrams.size} diagram(s) (+${copiedDarkDiagrams} dark), ${totalExercises} exercise(s), ${totalConfigs} config(s)`,
);
