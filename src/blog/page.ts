import { person, site } from '../content.ts';
import { metaTags, type PageInfo } from '../html/head.ts';
import { esc, external, prompt } from '../html/helpers.ts';
import { stories, type Block, type Story } from './stories.ts';

/** The folder the site is published in: /mmt-portfolio/ */
const HOME = new URL(site.url).pathname;
const BLOG = `${HOME}blogs`;

const list = (items: string[], tag: 'ul' | 'ol'): string => `<${tag} class="points">${items.map((item) => `<li>${esc(item)}</li>`).join('')}</${tag}>`;

const block = (b: Block): string => {
  switch (b.type) {
    case 'p':
      return `<p>${esc(b.text)}</p>`;
    case 'h':
      return `<h2>${esc(b.text)}</h2>`;
    case 'ul':
    case 'ol':
      return list(b.items, b.type);
    case 'code':
      return `<pre class="win" tabindex="0"><code>${esc(b.text)}</code></pre>`;
    case 'link':
      return `<p>${external(b.href, `${esc(b.text)} <span aria-hidden="true">↗</span>`, 'btn')}</p>`;
    case 'img':
      return `<figure>
<img src="${HOME}${b.src}" alt="${esc(b.alt)}" width="${b.width}" height="${b.height}" loading="lazy" decoding="async">
${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ''}
</figure>`;
    case 'flow':
      return `<ol class="flow">${b.steps
        .map(
          (step) => `
<li><div class="win"><span class="role">${esc(step.role)}</span><h3>${esc(step.host)}</h3><p>${esc(step.detail)}</p></div>${
            step.next ? `<span class="next">${esc(step.next)}</span>` : ''
          }</li>`,
        )
        .join('')}
</ol>`;
    case 'cases':
      return `<div class="cases win">${b.items
        .map(
          (item, i) => `
<details${i === 0 ? ' open' : ''}>
<summary><span class="number">${String(i + 1).padStart(2, '0')}</span> <h3>${esc(item.title)}</h3></summary>
<dl><div><dt>What I did</dt><dd>${esc(item.did)}</dd></div><div><dt>How I caught it</dt><dd>${esc(item.caught)}</dd></div></dl>
</details>`,
        )
        .join('')}
</div>`;
  }
};

const about = (story: Story): string => `<p class="about">${esc(story.tag)} <span aria-hidden="true">/</span> ${esc(story.readTime)}</p>`;

/** Everything around the text. The security policy is filled in by vite.config.ts. */
const shell = (head: string, main: string, onList = false): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<!--csp-->
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${head}
<meta name="theme-color" content="#060708">
<meta name="color-scheme" content="dark">
<meta name="referrer" content="strict-origin-when-cross-origin">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-48.png" sizes="48x48" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="/src/styles/blog.css">
</head>
<body>
<a class="skip" href="#content">Skip to content</a>
<header>
  <a class="brand" href="${HOME}">${esc(site.user)}</a>
  <nav aria-label="Main"><a href="${BLOG}"${onList ? ' aria-current="page"' : ''}>blogs</a><a href="${HOME}">portfolio</a></nav>
</header>
<main id="content" tabindex="-1">
${main}
</main>
<footer><span>MMT © ${new Date().getFullYear()}</span><a href="${HOME}">Back to portfolio</a></footer>
</body>
</html>
`;

const listPage = (): string => {
  const info: PageInfo = {
    title: `Blogs — ${person.name}`,
    description: 'Stories from my lab and from work, mostly about security.',
    url: `${site.url}blogs`,
  };
  return shell(
    metaTags(info),
    `${prompt('ls ~/blogs')}
<h1>Things I've built, broken and figured out.</h1>
<p class="intro">Mostly security stuff from my lab and from work, written the way I'd explain it to a friend.</p>
<ul class="stories">${stories
      .map(
        (story) => `
<li>
${about(story)}
<h2><a href="${BLOG}/${story.slug}">${esc(story.title)}</a></h2>
<p>${esc(story.summary)}</p>
<span class="more" aria-hidden="true">Read more →</span>
</li>`,
      )
      .join('')}
</ul>`,
    true,
  );
};

const storyPage = (story: Story, next: Story): string => {
  const info: PageInfo = { title: `${story.title} — ${person.name}`, description: story.summary, url: `${site.url}blogs/${story.slug}`, type: 'article' };
  return shell(
    metaTags(info),
    `<p class="back"><a href="${BLOG}"><span aria-hidden="true">← </span>All stories</a></p>
<article>
${about(story)}
<h1>${esc(story.title)}</h1>
${story.body.map(block).join('\n')}
</article>
<a class="next-story" href="${BLOG}/${next.slug}"><span class="about">Next story</span> <strong>${esc(next.title)}</strong> <span class="more" aria-hidden="true">→</span></a>`,
  );
};

const notFoundPage = (): string =>
  shell(
    `<title>404 — ${esc(person.name)}</title>
<meta name="robots" content="noindex">`,
    `<div class="missing">
<p class="cmd">404</p>
<h1>Nothing here.</h1>
<p class="intro">The page you're looking for doesn't exist, or it moved.</p>
<p><a class="btn btn-main" href="${HOME}">Back to portfolio</a></p>
</div>`,
  );

/** File name in the finished site, and its HTML. GitHub Pages opens blogs.html at /blogs. */
export const extraPages = (): Map<string, string> =>
  new Map([
    ['blogs.html', listPage()],
    ...stories.map((story, i): [string, string] => [`blogs/${story.slug}.html`, storyPage(story, stories[(i + 1) % stories.length])]),
    ['404.html', notFoundPage()],
  ]);
