import { defineConfig, normalizePath, type Plugin } from 'vite';
import { extraPages } from './src/blog/page.ts';
import { contactForm } from './src/content.ts';
import { renderBody, renderHead, sourceComments } from './src/html/page.ts';

/**
 * GitHub Pages cannot send security headers, so the policy sits in a meta tag.
 * Everything comes from this site: no CDNs, no trackers, no inline scripts or styles.
 * The one exception is my own Google script, which the contact form sends its message to. Google answers from a second address.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self'",
  `connect-src 'self'${contactForm.endpoint && ` ${contactForm.endpoint} https://script.googleusercontent.com`}`,
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** Writes the content file into the HTML, so the page is complete without JavaScript. */
const contentIntoHtml = (): Plugin => {
  let building = false;
  return {
    name: 'content-into-html',
    configResolved(config) {
      building = config.command === 'build';
    },
    transformIndexHtml: {
      order: 'pre',
      handler: (html) =>
        html
          .replace('<!--source-comments-->', sourceComments())
          .replace(
            '<!--csp-->',
            // The dev server needs inline styles and a websocket, so the policy is for the real build only.
            building ? `<meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}">` : '',
          )
          .replace('<!--head-->', renderHead())
          .replace('<!--body-->', renderBody()),
    },
  };
};

/** The blog and the page-not-found page. They are written from src/blog/stories.ts, so there are no HTML files for them. */
const blogPages = (): Plugin => {
  const pages = extraPages();
  const root = normalizePath(import.meta.dirname);
  const fileOf = (id: string): string => normalizePath(id).replace(`${root}/`, '');
  let base = '/';
  return {
    name: 'blog-pages',
    enforce: 'pre',
    config: () => ({ build: { rolldownOptions: { input: ['index.html', ...pages.keys()].map((file) => `${root}/${file}`) } } }),
    configResolved(config) {
      base = config.base;
    },
    resolveId: (id) => (pages.has(fileOf(id)) ? `${root}/${fileOf(id)}` : undefined),
    load: (id) => pages.get(fileOf(id)),
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = (request.url ?? '').split(/[?#]/)[0];
        const html = path.startsWith(base) ? pages.get(`${path.slice(base.length)}.html`) : undefined;
        if (!html) return next();
        server.transformIndexHtml(path, html).then((page) => {
          response.setHeader('Content-Type', 'text/html');
          response.end(page);
        }, next);
      });
    },
  };
};

export default defineConfig({
  base: '/mmt-portfolio/',
  plugins: [contentIntoHtml(), blogPages()],
  build: {
    target: 'es2022',
    // Never inline files as data: addresses, so the security policy can stay strict.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 900,
  },
  worker: { format: 'es' },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
