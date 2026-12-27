import DOMPurify from 'dompurify';
import type {
  ArticleStats,
  DetectedLink,
  ShortcodeConfig,
  TargetUrlEntry,
  ValidationIssue,
} from '../types';
import { findShortcodeMatches, isSafeHttpUrl } from './shortcodes';
import { analyzeSpintax, spinSpintaxInSequence } from './spintax';

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const ALLOWED_EMBED_HOSTS = new Set([
  'www.youtube.com',
  'youtube.com',
  'www.youtube-nocookie.com',
  'player.vimeo.com',
  'vimeo.com',
  'codepen.io',
  'open.spotify.com',
  'docs.google.com',
]);

export function sanitizeArticleHtml(rawHtml: string, allowEmbedIframes = true): string {
  if (!rawHtml) return '';

  const purifyConfig: Parameters<typeof DOMPurify.sanitize>[1] = {
    ADD_TAGS: allowEmbedIframes ? ['iframe', 'video', 'source', 'figure', 'figcaption'] : ['video', 'source', 'figure', 'figcaption'],
    ADD_ATTR: allowEmbedIframes
      ? ['target', 'rel', 'loading', 'allowfullscreen', 'controls', 'preload', 'title', 'colspan', 'rowspan']
      : ['target', 'rel', 'loading', 'controls', 'preload', 'title', 'colspan', 'rowspan'],
    FORBID_TAGS: ['script', 'style', 'object', 'applet', 'form', 'input', 'button', 'textarea', 'select', 'meta', 'base', 'link'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur', 'onchange', 'onsubmit', 'style'],
  };

  // Preserve safe inline style strictly for layout properties? Actually keeping class/standard HTML keeps preview clean & safe.
  const clean = DOMPurify.sanitize(rawHtml, purifyConfig);

  // Additional verification on iframes and links
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<body>${clean}</body>`, 'text/html');

  doc.querySelectorAll('a').forEach((anchor) => {
    const href = anchor.getAttribute('href')?.trim() || '';
    if (href && !isSafeHttpUrl(href) && !href.startsWith('#') && !href.startsWith('/') && !href.startsWith('mailto:')) {
      anchor.removeAttribute('href');
    }
    if (anchor.getAttribute('target') === '_blank') {
      const existing = (anchor.getAttribute('rel') || '').split(/\s+/).filter(Boolean);
      if (!existing.includes('noopener')) existing.push('noopener');
      if (!existing.includes('noreferrer')) existing.push('noreferrer');
      anchor.setAttribute('rel', existing.join(' '));
    }
  });

  doc.querySelectorAll('iframe').forEach((iframe) => {
    if (!allowEmbedIframes) {
      iframe.remove();
      return;
    }
    const src = iframe.getAttribute('src')?.trim() || '';
    try {
      const parsed = new URL(src);
      if (parsed.protocol !== 'https:' || !ALLOWED_EMBED_HOSTS.has(parsed.hostname.toLowerCase())) {
        // Still allow safe HTTPS embeds strictly sandboxed inside preview iframe,
        // or show fallback note for unknown hosts.
        if (parsed.protocol !== 'https:') {
          iframe.remove();
          return;
        }
      }
      iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
    } catch {
      iframe.remove();
    }
  });

  return doc.body.innerHTML;
}

export function toUrlSlug(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/<[^>]*>/g, ' ')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildPreviewSrcDoc(title: string, sanitizedHtml: string, slug?: string): string {
  const safeTitle = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const resolvedSlug = slug !== undefined ? toUrlSlug(slug) : toUrlSlug(title);
  const safeSlug = resolvedSlug
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const bodyContent = sanitizedHtml.trim()
    ? sanitizedHtml
    : `<div class="apl-empty">No article content to preview yet. Paste HTML or plain text into the editor and click <strong>Update Preview</strong>.</div>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${safeTitle || 'Article Preview'}</title>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    color: #1e293b;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    font-size: 15.5px;
    line-height: 1.72;
    -webkit-font-smoothing: antialiased;
  }
  .apl-article {
    max-width: 780px;
    margin: 0 auto;
    padding: 28px 32px 48px;
    word-wrap: break-word;
  }
  .apl-article-title-wrap {
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 14px;
    margin: 0 0 22px;
  }
  .apl-article-title-bar {
    font-size: 1.95em;
    line-height: 1.24;
    letter-spacing: -0.02em;
    color: #0f172a;
    font-weight: 700;
    margin: 0;
  }
  .apl-article-slug {
    margin-top: 6px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12.5px;
    color: #2563eb;
    word-break: break-all;
  }
  h1, h2, h3, h4, h5, h6 {
    color: #0f172a;
    line-height: 1.28;
    margin-top: 1.45em;
    margin-bottom: 0.55em;
    font-weight: 700;
  }
  h1 { font-size: 1.95em; margin-top: 0.1em; letter-spacing: -0.02em; }
  h2 { font-size: 1.4em; padding-bottom: 6px; border-bottom: 1px solid #f1f5f9; }
  h3 { font-size: 1.15em; }
  p { margin: 0 0 1.05em; }
  ul, ol { margin: 0 0 1.15em; padding-left: 1.5em; }
  li { margin-bottom: 0.4em; }
  a {
    color: #2563eb;
    text-decoration: underline;
    text-underline-offset: 2px;
    font-weight: 500;
  }
  a:hover { color: #1d4ed8; }
  img {
    max-width: 100%;
    height: auto;
    border-radius: 8px;
    margin: 14px 0;
    display: block;
  }
  blockquote {
    margin: 1.2em 0;
    padding: 12px 18px;
    background: #f8fafc;
    border-left: 3px solid #2563eb;
    color: #334155;
    border-radius: 0 6px 6px 0;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 1.3em 0;
    font-size: 0.94em;
  }
  th, td {
    border: 1px solid #cbd5e1;
    padding: 10px 12px;
    text-align: left;
  }
  th {
    background: #f1f5f9;
    color: #0f172a;
    font-weight: 600;
  }
  tr:nth-child(even) td { background: #f8fafc; }
  pre {
    background: #0f172a;
    color: #e2e8f0;
    padding: 14px 16px;
    border-radius: 8px;
    overflow-x: auto;
    font-size: 0.88em;
  }
  code {
    background: #f1f5f9;
    color: #0f172a;
    padding: 2px 5px;
    border-radius: 4px;
    font-size: 0.9em;
  }
  pre code { background: transparent; color: inherit; padding: 0; }
  hr { border: 0; border-top: 1px solid #e2e8f0; margin: 1.8em 0; }
  .apl-embed-wrap {
    position: relative;
    padding-bottom: 56.25%;
    height: 0;
    overflow: hidden;
    border-radius: 8px;
    margin: 16px 0;
    background: #0f172a;
  }
  .apl-embed-wrap iframe {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border: 0;
  }
  .apl-media-placeholder {
    margin: 16px 0;
    padding: 18px 20px;
    border: 1px dashed #94a3b8;
    border-radius: 8px;
    background: #f8fafc;
    color: #475569;
    font-size: 0.9em;
    text-align: center;
  }
  .apl-empty {
    color: #64748b;
    padding: 48px 24px;
    text-align: center;
    border: 1px dashed #cbd5e1;
    border-radius: 10px;
    background: #f8fafc;
  }
</style>
</head>
<body>
  <article class="apl-article">
    ${safeTitle ? `<header class="apl-article-title-wrap"><h1 class="apl-article-title-bar">${safeTitle}</h1>${safeSlug ? `<div class="apl-article-slug">/${safeSlug}</div>` : ''}</header>` : ''}
    ${bodyContent}
  </article>
</body>
</html>`;
}

export function buildPreviewSourceHtml(title: string, sanitizedHtml: string): string {
  const safeTitle = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const titleHeading = safeTitle ? `<h1>${safeTitle}</h1>` : '';
  const body = sanitizedHtml.trim();
  if (titleHeading && body) return `${titleHeading}\n\n${body}`;
  return titleHeading || body;
}

export function extractPlainText(html: string): string {
  if (!html) return '';
  const sanitized = DOMPurify.sanitize(html, {
    FORBID_TAGS: ['script', 'style'],
  });
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<body>${sanitized}</body>`, 'text/html');
  // Add newlines around block elements for readable plain text copy
  doc.querySelectorAll('p, div, h1, h2, h3, h4, h5, h6, li, tr, br, blockquote').forEach((el) => {
    if (el.tagName === 'BR') {
      el.replaceWith('\n');
    } else {
      el.append('\n');
    }
  });
  return (doc.body.textContent || '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

function getLineNumberFromOffset(text: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < text.length; i += 1) {
    if (text[i] === '\n') line += 1;
  }
  return line;
}

function normalizeHost(raw: string): string {
  try {
    return new URL(raw).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return raw.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0].toLowerCase();
  }
}

export function extractDetectedLinks(html: string, siteBaseDomain = ''): DetectedLink[] {
  if (!html) return [];
  const links: DetectedLink[] = [];
  const baseHost = normalizeHost(siteBaseDomain || '');
  const anchorRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = anchorRegex.exec(html)) !== null) {
    const attrStr = match[1] || '';
    const innerHtml = match[2] || '';
    const hrefMatch = attrStr.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const relMatch = attrStr.match(/\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const targetMatch = attrStr.match(/\btarget\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);

    const href = (hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? '').trim();
    const rel = (relMatch?.[1] ?? relMatch?.[2] ?? relMatch?.[3] ?? '').trim();
    const target = (targetMatch?.[1] ?? targetMatch?.[2] ?? targetMatch?.[3] ?? '').trim();
    const anchorText = innerHtml.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    const line = getLineNumberFromOffset(html, match.index);

    const isHttp = /^https?:\/\//i.test(href);
    const isRelative = href.startsWith('/') || href.startsWith('#');
    const isInvalid =
      !href ||
      href === '#' ||
      /^(javascript|vbscript|data):/i.test(href) ||
      (!isHttp && !isRelative && !href.startsWith('mailto:') && !href.startsWith('tel:'));

    let isExternal = false;
    if (isHttp) {
      const linkHost = normalizeHost(href);
      isExternal = baseHost ? linkHost !== baseHost : true;
    }

    idx += 1;
    links.push({
      id: `link-${idx}-${line}`,
      href,
      anchorText,
      rel,
      target,
      line,
      isExternal,
      isEmptyAnchor: anchorText.length === 0 && !/<img\b/i.test(innerHtml),
      isInvalid,
    });
  }

  return links;
}

export function computeArticleStats(
  html: string,
  shortcodeConfigs: ShortcodeConfig[],
  siteBaseDomain = ''
): ArticleStats {
  const plainText = extractPlainText(html);
  const words = plainText ? plainText.split(/\s+/).filter(Boolean).length : 0;
  const characters = html.length;

  const parser = new DOMParser();
  const doc = parser.parseFromString(`<body>${DOMPurify.sanitize(html, { FORBID_TAGS: ['script', 'style'] })}</body>`, 'text/html');

  const paragraphs = doc.querySelectorAll('p').length || (plainText ? plainText.split(/\n\s*\n/).filter(Boolean).length : 0);
  const headings = doc.querySelectorAll('h1, h2, h3, h4, h5, h6').length;
  const images = doc.querySelectorAll('img').length;

  const detectedLinks = extractDetectedLinks(html, siteBaseDomain);
  const hyperlinks = detectedLinks.length;
  const externalLinks = detectedLinks.filter((l) => l.isExternal).length;
  const internalLinks = detectedLinks.filter((l) => !l.isExternal && !l.isInvalid).length;

  const urlSet = new Set<string>();
  for (const l of detectedLinks) {
    if (l.href && !l.isInvalid) urlSet.add(l.href.toLowerCase());
  }
  const rawUrlMatches = html.match(/https?:\/\/[^\s"'<>)]+/gi) || [];
  for (const u of rawUrlMatches) {
    urlSet.add(u.toLowerCase());
  }

  const spintaxInfo = analyzeSpintax(html);
  const shortcodesFound = findShortcodeMatches(html, shortcodeConfigs).length;

  return {
    words,
    characters,
    paragraphs,
    headings,
    hyperlinks,
    externalLinks,
    internalLinks,
    images,
    uniqueUrls: urlSet.size,
    spintaxGroups: spintaxInfo.groupCount,
    shortcodesFound,
  };
}

export function validateArticleHtml(
  html: string,
  shortcodeConfigs: ShortcodeConfig[],
  targetUrls: TargetUrlEntry[],
  siteBaseDomain = ''
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!html.trim()) return issues;

  // 1. Tag balance check (comments and void elements ignored).
  // When spintax wraps HTML tags (e.g. {<h1>A</h1>|<h1>B</h1>}), validate the resolved branch
  // so alternate markup branches never trigger false duplicate/mismatched tag errors.
  const spintax = analyzeSpintax(html);
  const tagCheckHtml = spintax.hasSpintax ? spinSpintaxInSequence(html, 0) : html;
  const tagStack: Array<{ name: string; line: number; raw: string }> = [];
  const tokenRegex = /<!--[\s\S]*?-->|<\/?([a-zA-Z][a-zA-Z0-9-]*)(?:\s[^"'>]*(?:"[^"]*"[^"'>]*|'[^']*'[^"'>]*)*)?\s*\/?>/g;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(tagCheckHtml)) !== null) {
    const raw = match[0];
    if (raw.startsWith('<!--')) continue;
    const tagName = (match[1] || '').toLowerCase();
    if (!tagName || VOID_TAGS.has(tagName)) continue;
    const line = getLineNumberFromOffset(tagCheckHtml, match.index);
    const isSelfClosing = raw.endsWith('/>');
    const isClosing = raw.startsWith('</');

    if (isSelfClosing) continue;

    if (!isClosing) {
      tagStack.push({ name: tagName, line, raw: raw.slice(0, 48) });
    } else {
      const top = tagStack[tagStack.length - 1];
      if (!top) {
        issues.push({
          id: `tag-extra-${line}-${tagName}-${issues.length}`,
          severity: 'error',
          code: 'BROKEN_TAG',
          message: `Unexpected closing tag </${tagName}> with no matching opening tag.`,
          line,
          snippet: raw,
        });
      } else if (top.name === tagName) {
        tagStack.pop();
      } else {
        const matchIdx = tagStack.map((t) => t.name).lastIndexOf(tagName);
        if (matchIdx === -1) {
          issues.push({
            id: `tag-mismatch-${line}-${tagName}-${issues.length}`,
            severity: 'error',
            code: 'MISMATCHED_TAG',
            message: `Closing tag </${tagName}> does not match open <${top.name}> tag (opened line ${top.line}).`,
            line,
            snippet: raw,
          });
        } else {
          while (tagStack.length - 1 > matchIdx) {
            const unclosed = tagStack.pop()!;
            issues.push({
              id: `tag-unclosed-${unclosed.line}-${unclosed.name}-${issues.length}`,
              severity: 'error',
              code: 'BROKEN_TAG',
              message: `Unclosed <${unclosed.name}> tag before </${tagName}>.`,
              line: unclosed.line,
              snippet: unclosed.raw,
            });
          }
          tagStack.pop();
        }
      }
    }
  }

  for (const unclosed of tagStack) {
    issues.push({
      id: `tag-eof-${unclosed.line}-${unclosed.name}-${issues.length}`,
      severity: 'error',
      code: 'BROKEN_TAG',
      message: `Unclosed <${unclosed.name}> tag.`,
      line: unclosed.line,
      snippet: unclosed.raw,
    });
  }

  // 2. Link & Anchor inspection
  const links = extractDetectedLinks(html, siteBaseDomain);
  const urlCounts = new Map<string, number[]>();
  const anchorCounts = new Map<string, number[]>();

  for (const link of links) {
    if (!link.href) {
      issues.push({
        id: `missing-href-${link.line}-${issues.length}`,
        severity: 'error',
        code: 'MISSING_LINK',
        message: `Anchor tag is missing an href attribute.`,
        line: link.line,
        snippet: link.anchorText || '<a>',
      });
    } else if (link.href === '#') {
      issues.push({
        id: `placeholder-href-${link.line}-${issues.length}`,
        severity: 'warning',
        code: 'MISSING_LINK',
        message: `Placeholder link href="#" detected.`,
        line: link.line,
        snippet: link.anchorText || '#',
      });
    } else if (link.isInvalid) {
      issues.push({
        id: `invalid-url-${link.line}-${issues.length}`,
        severity: 'error',
        code: 'INVALID_URL',
        message: `Invalid or unsafe URL "${link.href}".`,
        line: link.line,
        snippet: link.href,
      });
    } else {
      const normalizedUrl = link.href.toLowerCase();
      urlCounts.set(normalizedUrl, [...(urlCounts.get(normalizedUrl) || []), link.line]);
    }

    if (link.isEmptyAnchor) {
      issues.push({
        id: `empty-anchor-${link.line}-${issues.length}`,
        severity: 'warning',
        code: 'EMPTY_ANCHOR',
        message: `Empty anchor text on link to "${link.href || 'missing URL'}".`,
        line: link.line,
        snippet: `<a href="${link.href}"></a>`,
      });
    } else {
      const normalizedAnchor = link.anchorText.toLowerCase();
      anchorCounts.set(normalizedAnchor, [...(anchorCounts.get(normalizedAnchor) || []), link.line]);
    }
  }

  urlCounts.forEach((lines, url) => {
    if (lines.length > 1) {
      issues.push({
        id: `dup-url-${lines[0]}-${issues.length}`,
        severity: 'warning',
        code: 'DUPLICATE_URL',
        message: `URL "${url}" appears ${lines.length} times (lines ${lines.join(', ')}).`,
        line: lines[1],
        snippet: url,
      });
    }
  });

  anchorCounts.forEach((lines, anchor) => {
    if (lines.length > 1) {
      issues.push({
        id: `dup-anchor-${lines[0]}-${issues.length}`,
        severity: 'warning',
        code: 'DUPLICATE_ANCHOR',
        message: `Anchor text "${anchor}" is reused ${lines.length} times (lines ${lines.join(', ')}).`,
        line: lines[1],
        snippet: anchor,
      });
    }
  });

  // 3. Spintax balance check
  for (const line of spintax.unbalancedLines) {
    issues.push({
      id: `spintax-${line}-${issues.length}`,
      severity: 'warning',
      code: 'SPINTAX_SYNTAX',
      message: `Unbalanced spintax brace detected on line ${line}.`,
      line,
    });
  }

  // 4. Shortcode resolution check
  const hasTargetEntry = targetUrls.some((u) => u.url.trim().length > 0 || u.mediaUrl.trim().length > 0);
  if (!hasTargetEntry) {
    const shortcodes = findShortcodeMatches(html, shortcodeConfigs);
    if (shortcodes.length > 0) {
      issues.push({
        id: `unresolved-sc-${shortcodes[0].line}`,
        severity: 'warning',
        code: 'UNRESOLVED_SHORTCODE',
        message: `${shortcodes.length} shortcode(s) found (e.g., ${shortcodes[0].token}) but no Target URL entries are configured.`,
        line: shortcodes[0].line,
        snippet: shortcodes[0].token,
      });
    }
  }

  return issues.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'error' ? -1 : 1;
    return a.line - b.line;
  });
}

export function formatHtmlIndent(html: string): string {
  if (!html.trim()) return '';
  const BLOCK_TAGS = new Set([
    'address', 'article', 'aside', 'blockquote', 'body', 'div', 'dl', 'dt', 'dd',
    'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4',
    'h5', 'h6', 'head', 'header', 'hr', 'html', 'li', 'main', 'nav', 'ol', 'p',
    'section', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul', 'video',
  ]);
  const tokens = html
    .replace(/>\s+</g, '><')
    .match(/<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>|[^<]+/g);
  if (!tokens) return html;

  let indent = 0;
  const lines: string[] = [];

  for (const rawToken of tokens) {
    const token = rawToken.trim();
    if (!token) continue;

    if (token.startsWith('</')) {
      const tag = token.match(/^<\/([a-zA-Z0-9-]+)/)?.[1]?.toLowerCase() || '';
      if (BLOCK_TAGS.has(tag)) {
        indent = Math.max(0, indent - 1);
      }
      lines.push(`${'  '.repeat(indent)}${token}`);
    } else if (token.startsWith('<') && !token.startsWith('<!--')) {
      const tag = token.match(/^<([a-zA-Z0-9-]+)/)?.[1]?.toLowerCase() || '';
      const selfClosing = token.endsWith('/>') || VOID_TAGS.has(tag);
      lines.push(`${'  '.repeat(indent)}${token}`);
      if (!selfClosing && BLOCK_TAGS.has(tag)) {
        indent += 1;
      }
    } else {
      lines.push(`${'  '.repeat(indent)}${token}`);
    }
  }

  return lines.join('\n');
}
