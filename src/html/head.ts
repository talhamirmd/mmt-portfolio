import { person, site } from '../content.ts';
import { esc } from './helpers.ts';

export interface PageInfo {
  title: string;
  description: string;
  /** Full address of the page. */
  url: string;
  type?: 'profile' | 'website' | 'article';
}

/** Title, description and the picture that chat apps and social sites show. */
export const metaTags = ({ title, description, url, type = 'website' }: PageInfo): string => `<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(site.url)}social-preview.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(site.imageAlt)}">
<meta property="og:site_name" content="${esc(person.name)}">
<meta name="twitter:card" content="summary_large_image">`;
