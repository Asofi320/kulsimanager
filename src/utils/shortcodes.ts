import type { KeywordMatchMode, ShortcodeConfig, ShortcodeKey, TargetUrlEntry } from '../types';

export function normalizeSafeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(javascript|vbscript|data):/i.test(trimmed)) return null;
  if (isSafeHttpUrl(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(trimmed)) {
    const withHttps = `https://${trimmed}`;
    if (isSafeHttpUrl(withHttps)) return withHttps;
  }
  return null;
}

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/^(javascript|vbscript|data):/i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function extractDomain(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    return u.hostname.replace(/^www\./i, '');
  } catch {
    return rawUrl.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0] || rawUrl;
  }
}

function buildRelAttr(
  rel: TargetUrlEntry['rel'],
  target: TargetUrlEntry['target'],
  relOnly = false
): string {
  const parts: string[] = [];
  if (rel && rel !== 'dofollow') {
    parts.push(rel);
  }
  if (!relOnly && target === '_blank') {
    parts.push('noopener', 'noreferrer');
  }
  return parts.length > 0 ? ` rel="${parts.join(' ')}"` : '';
}

function buildAnchorTag(
  url: string,
  text: string,
  entry: TargetUrlEntry,
  relOnly = false
): string {
  const normalized = normalizeSafeUrl(url);
  if (!normalized) {
    return escapeHtmlText(text || url);
  }
  const safeHref = escapeHtmlAttr(normalized);
  const targetAttr = !relOnly && entry.target === '_blank' ? ' target="_blank"' : '';
  const relAttr = buildRelAttr(entry.rel, entry.target, relOnly);
  return `<a href="${safeHref}"${targetAttr}${relAttr}>${escapeHtmlText(text || normalized)}</a>`;
}

function toEmbedUrl(rawUrl: string): string | null {
  if (!isSafeHttpUrl(rawUrl)) return null;
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const vid = u.searchParams.get('v');
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return `https://www.youtube.com/embed/${vid}`;
      }
      if (u.pathname.startsWith('/embed/')) {
        return u.toString();
      }
    }
    if (host === 'youtu.be') {
      const vid = u.pathname.replace('/', '');
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return `https://www.youtube.com/embed/${vid}`;
      }
    }
    if (host === 'vimeo.com') {
      const vid = u.pathname.replace('/', '');
      if (vid && /^\d+$/.test(vid)) {
        return `https://player.vimeo.com/video/${vid}`;
      }
    }
    return rawUrl;
  } catch {
    return null;
  }
}

function renderShortcode(
  key: ShortcodeKey,
  entry: TargetUrlEntry,
  keywordIndex: number,
  relOnly = false
): string {
  const url = entry.url.trim();
  const domain = extractDomain(url);
  const keywords = entry.additionalKeywords
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);

  switch (key) {
    case 'primary':
      return buildAnchorTag(url, entry.primaryAnchor || domain, entry, relOnly);
    case 'generic':
      return buildAnchorTag(url, entry.genericAnchor || 'click here', entry, relOnly);
    case 'branded':
      return buildAnchorTag(url, entry.brandedAnchor || domain, entry, relOnly);
    case 'partial':
      return buildAnchorTag(url, entry.partialAnchor || entry.primaryAnchor || domain, entry, relOnly);
    case 'plain_url':
      return buildAnchorTag(url, entry.plainUrl || url, entry, relOnly);
    case 'text_url':
      return escapeHtmlText(entry.plainUrl || url);
    case 'domain':
      return buildAnchorTag(url, domain, entry, relOnly);
    case 'any_keyword': {
      const picked =
        keywords.length > 0
          ? keywords[keywordIndex % keywords.length]
          : entry.primaryAnchor || entry.partialAnchor || domain;
      return buildAnchorTag(url, picked, entry, relOnly);
    }
    case 'image': {
      const imgUrl = (entry.mediaUrl || '').trim();
      if (!imgUrl || !isSafeHttpUrl(imgUrl)) {
        return `<figure class="apl-media-placeholder"><figcaption>Image shortcode — add a valid HTTPS Media URL in Link Manager for <strong>${escapeHtmlText(entry.primaryAnchor || domain)}</strong></figcaption></figure>`;
      }
      const alt = escapeHtmlAttr(entry.primaryAnchor || entry.brandedAnchor || domain);
      const imgTag = `<img src="${escapeHtmlAttr(imgUrl)}" alt="${alt}" loading="lazy" />`;
      if (isSafeHttpUrl(url)) {
        const targetAttr = !relOnly && entry.target === '_blank' ? ' target="_blank"' : '';
        const relAttr = buildRelAttr(entry.rel, entry.target, relOnly);
        return `<a href="${escapeHtmlAttr(url)}"${targetAttr}${relAttr}>${imgTag}</a>`;
      }
      return imgTag;
    }
    case 'video': {
      const vidUrl = (entry.mediaUrl || url).trim();
      const embedSrc = toEmbedUrl(vidUrl);
      if (!embedSrc) {
        return `<figure class="apl-media-placeholder"><figcaption>Video shortcode — add a valid HTTPS video URL in Link Manager.</figcaption></figure>`;
      }
      if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(vidUrl)) {
        return `<video controls preload="metadata" style="max-width:100%;border-radius:8px;" src="${escapeHtmlAttr(vidUrl)}"></video>`;
      }
      return `<div class="apl-embed-wrap"><iframe src="${escapeHtmlAttr(embedSrc)}" title="${escapeHtmlAttr(entry.primaryAnchor || 'Embedded video')}" loading="lazy" allowfullscreen></iframe></div>`;
    }
    case 'embed': {
      const embedUrl = toEmbedUrl((entry.mediaUrl || url).trim());
      if (!embedUrl) {
        return `<figure class="apl-media-placeholder"><figcaption>Embed shortcode — add a valid HTTPS embed URL in Link Manager.</figcaption></figure>`;
      }
      return `<div class="apl-embed-wrap"><iframe src="${escapeHtmlAttr(embedUrl)}" title="${escapeHtmlAttr(entry.brandedAnchor || 'Embedded content')}" loading="lazy" allowfullscreen></iframe></div>`;
    }
    default:
      return '';
  }
}

export interface ShortcodeReplacementResult {
  html: string;
  replacedCount: number;
  unresolvedTokens: Array<{ token: string; line: number }>;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function replaceShortcodes(
  html: string,
  shortcodeConfigs: ShortcodeConfig[],
  targetUrls: TargetUrlEntry[],
  options?: { relOnly?: boolean }
): ShortcodeReplacementResult {
  const relOnly = Boolean(options?.relOnly);
  if (!html) {
    return { html: '', replacedCount: 0, unresolvedTokens: [] };
  }

  const validConfigs = shortcodeConfigs.filter((c) => c.token.trim().length > 0);
  if (validConfigs.length === 0) {
    return { html, replacedCount: 0, unresolvedTokens: [] };
  }

  const tokenToKey = new Map<string, ShortcodeKey>();
  for (const cfg of validConfigs) {
    tokenToKey.set(cfg.token.trim().toLowerCase(), cfg.key);
  }

  // Sort tokens longest first so overlapping custom syntaxes match deterministically
  const pattern = validConfigs
    .map((c) => escapeRegExp(c.token.trim()))
    .sort((a, b) => b.length - a.length)
    .join('|');
  const regex = new RegExp(pattern, 'gi');

  const unresolvedTokens: Array<{ token: string; line: number }> = [];
  let replacedCount = 0;
  let urlCursor = 0;
  let keywordCursor = 0;

  const getLineAt = (index: number): number => {
    let line = 1;
    for (let i = 0; i < index && i < html.length; i += 1) {
      if (html[i] === '\n') line += 1;
    }
    return line;
  };

  const validEntries = targetUrls.filter((entry) => entry.url.trim().length > 0 || entry.mediaUrl.trim().length > 0);

  // Only replace outside HTML tag attributes? Allow inside text nodes so href="[plain_url]" doesn't inject nested <a>.
  const segments = html.split(/(<!--[\s\S]*?-->|<\/?[a-zA-Z][^"'>]*(?:"[^"]*"[^"'>]*|'[^']*'[^"'>]*)*>)/g);
  let offset = 0;

  const processed = segments
    .map((seg, idx) => {
      const isTag = idx % 2 === 1;
      const segStart = offset;
      offset += seg.length;

      if (isTag) {
        return seg;
      }

      return seg.replace(regex, (matched, localOffset: number) => {
        const key = tokenToKey.get(matched.trim().toLowerCase());
        if (!key) return matched;

        if (validEntries.length === 0) {
          unresolvedTokens.push({ token: matched, line: getLineAt(segStart + localOffset) });
          return matched;
        }

        const entry = validEntries[urlCursor % validEntries.length];
        urlCursor += 1;
        replacedCount += 1;
        const output = renderShortcode(key, entry, keywordCursor, relOnly);
        if (key === 'any_keyword') keywordCursor += 1;
        return output;
      });
    })
    .join('');

  return { html: processed, replacedCount, unresolvedTokens };
}

export function findShortcodeMatches(
  html: string,
  shortcodeConfigs: ShortcodeConfig[]
): Array<{ token: string; key: ShortcodeKey; line: number }> {
  if (!html) return [];
  const validConfigs = shortcodeConfigs.filter((c) => c.token.trim().length > 0);
  if (validConfigs.length === 0) return [];

  const tokenToKey = new Map<string, ShortcodeKey>();
  for (const cfg of validConfigs) {
    tokenToKey.set(cfg.token.trim().toLowerCase(), cfg.key);
  }

  const pattern = validConfigs
    .map((c) => escapeRegExp(c.token.trim()))
    .sort((a, b) => b.length - a.length)
    .join('|');
  const regex = new RegExp(pattern, 'gi');

  const matches: Array<{ token: string; key: ShortcodeKey; line: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    const key = tokenToKey.get(m[0].trim().toLowerCase());
    if (!key) continue;
    let line = 1;
    for (let i = 0; i < m.index; i += 1) {
      if (html[i] === '\n') line += 1;
    }
    matches.push({ token: m[0], key, line });
  }
  return matches;
}

export interface ParsedBulkUrls {
  validUrls: string[];
  invalidLines: string[];
}

export function parseBulkUrls(text: string): ParsedBulkUrls {
  if (!text.trim()) return { validUrls: [], invalidLines: [] };
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const validUrls: string[] = [];
  const invalidLines: string[] = [];

  for (const raw of lines) {
    if (isSafeHttpUrl(raw)) {
      validUrls.push(raw);
    } else if (/^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(raw)) {
      const normalized = `https://${raw}`;
      if (isSafeHttpUrl(normalized)) {
        validUrls.push(normalized);
      } else {
        invalidLines.push(raw);
      }
    } else {
      invalidLines.push(raw);
    }
  }

  return { validUrls, invalidLines };
}

export function parseBulkKeywords(text: string): string[] {
  if (!text.trim()) return [];
  const rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Support comma-separated list when pasted on a single line
  if (rawLines.length === 1 && rawLines[0].includes(',')) {
    return rawLines[0]
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
  }

  return rawLines;
}

export interface BulkBatchResult {
  entries: TargetUrlEntry[];
  totalUrls: number;
  totalKeywords: number;
  invalidLines: string[];
  totalBatches: number;
  currentBatch: number;
  rangeStart: number;
  rangeEnd: number;
}

export function buildBulkTargetEntries(
  bulk: {
    bulkUrlsText: string;
    bulkKeywordsText: string;
    urlsPerArticle: number;
    rel: TargetUrlEntry['rel'];
    target: TargetUrlEntry['target'];
  },
  batchIndex = 0
): BulkBatchResult {
  const { validUrls, invalidLines } = parseBulkUrls(bulk.bulkUrlsText);
  const keywords = parseBulkKeywords(bulk.bulkKeywordsText);
  const perArticle = Math.min(Math.max(Math.floor(bulk.urlsPerArticle) || 1, 1), 20);

  if (validUrls.length === 0) {
    return {
      entries: [],
      totalUrls: 0,
      totalKeywords: keywords.length,
      invalidLines,
      totalBatches: 0,
      currentBatch: 0,
      rangeStart: 0,
      rangeEnd: 0,
    };
  }

  const totalBatches = Math.max(1, Math.ceil(validUrls.length / perArticle));
  const safeBatch = ((batchIndex % totalBatches) + totalBatches) % totalBatches;
  const start = safeBatch * perArticle;
  const sliceCount = Math.min(perArticle, validUrls.length);
  const entries: TargetUrlEntry[] = [];

  for (let i = 0; i < sliceCount; i += 1) {
    const urlIdx = (start + i) % validUrls.length;
    const url = validUrls[urlIdx];
    const domain = extractDomain(url);
    const kw =
      keywords.length > 0
        ? keywords[(start + i) % keywords.length]
        : domain;

    entries.push({
      id: `bulk-${safeBatch}-${i}-${urlIdx}`,
      url,
      primaryAnchor: kw,
      genericAnchor: 'read more',
      brandedAnchor: domain,
      partialAnchor: kw,
      plainUrl: url,
      additionalKeywords: keywords.join(', '),
      mediaUrl: '',
      linkType: 'contextual',
      rel: bulk.rel,
      target: bulk.target,
    });
  }

  return {
    entries,
    totalUrls: validUrls.length,
    totalKeywords: keywords.length,
    invalidLines,
    totalBatches,
    currentBatch: safeBatch,
    rangeStart: start + 1,
    rangeEnd: Math.min(start + sliceCount, validUrls.length),
  };
}

export interface TargetUrlBatchResult {
  entries: TargetUrlEntry[];
  activeIds: Set<string>;
  totalValid: number;
  totalBatches: number;
  currentBatch: number;
  rangeStart: number;
  rangeEnd: number;
}

export function buildTargetUrlBatch(
  entries: TargetUrlEntry[],
  urlsPerArticle: number,
  batchIndex = 0
): TargetUrlBatchResult {
  const valid = entries.filter((e) => normalizeSafeUrl(e.url) !== null);
  const perArticle = Math.min(Math.max(Math.floor(urlsPerArticle) || 1, 1), 20);

  if (valid.length === 0) {
    return {
      entries: [],
      activeIds: new Set(),
      totalValid: 0,
      totalBatches: 0,
      currentBatch: 0,
      rangeStart: 0,
      rangeEnd: 0,
    };
  }

  const totalBatches = Math.max(1, Math.ceil(valid.length / perArticle));
  const safeBatch = ((batchIndex % totalBatches) + totalBatches) % totalBatches;
  const start = safeBatch * perArticle;
  const sliceCount = Math.min(perArticle, valid.length);
  const picked: TargetUrlEntry[] = [];
  const activeIds = new Set<string>();

  for (let i = 0; i < sliceCount; i += 1) {
    const entry = valid[(start + i) % valid.length];
    picked.push(entry);
    activeIds.add(entry.id);
  }

  return {
    entries: picked,
    activeIds,
    totalValid: valid.length,
    totalBatches,
    currentBatch: safeBatch,
    rangeStart: start + 1,
    rangeEnd: Math.min(start + sliceCount, valid.length),
  };
}

export function getEntryMatchCandidates(entry: TargetUrlEntry): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (raw: string) => {
    const clean = raw.trim();
    if (!clean || clean.length < 2) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(clean);
  };

  push(entry.primaryAnchor);
  push(entry.partialAnchor);
  push(entry.brandedAnchor);
  entry.additionalKeywords.split(',').forEach(push);
  push(entry.genericAnchor);
  return out;
}

export function findKeywordMatchesInHtml(
  html: string,
  entries: TargetUrlEntry[]
): Map<string, string> {
  const result = new Map<string, string>();
  if (!html.trim() || entries.length === 0) return result;

  // Extract plain text chunks outside HTML tags and outside existing <a>...</a> elements
  const segments = html.split(/(<!--[\s\S]*?-->|<\/?[a-zA-Z][^"'>]*(?:"[^"]*"[^"'>]*|'[^']*'[^"'>]*)*>)/g);
  let anchorDepth = 0;
  let rawDepth = 0;
  const textParts: string[] = [];

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const isTag = i % 2 === 1;
    if (isTag) {
      if (/^<(script|style)(?:\s|>)/i.test(seg)) rawDepth += 1;
      else if (/^<\/(script|style)\s*>/i.test(seg)) rawDepth = Math.max(0, rawDepth - 1);
      else if (/^<a(?:\s|>)/i.test(seg)) anchorDepth += 1;
      else if (/^<\/a\s*>/i.test(seg)) anchorDepth = Math.max(0, anchorDepth - 1);
      continue;
    }
    if (anchorDepth === 0 && rawDepth === 0 && seg.trim()) {
      textParts.push(seg);
    }
  }

  const searchable = textParts.join(' ');
  if (!searchable) return result;

  for (const entry of entries) {
    const candidates = getEntryMatchCandidates(entry);
    for (const kw of candidates) {
      const re = new RegExp(`\\b${escapeRegex(kw)}\\b`, 'i');
      const m = searchable.match(re);
      if (m) {
        result.set(entry.id, m[0]);
        break;
      }
    }
  }

  return result;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tryWrapExistingKeywordInParagraph(
  paragraphInner: string,
  anchorText: string,
  anchorTag: string
): string | null {
  const kw = anchorText.trim();
  if (!kw || kw.length < 3) return null;

  const segments = paragraphInner.split(/(<!--[\s\S]*?-->|<\/?[a-zA-Z][^"'>]*(?:"[^"]*"[^"'>]*|'[^']*'[^"'>]*)*>)/g);
  let anchorDepth = 0;
  let replaced = false;
  const kwRegex = new RegExp(`\\b${escapeRegex(kw)}\\b`, 'i');

  const out = segments.map((seg, idx) => {
    const isTag = idx % 2 === 1;
    if (isTag) {
      if (/^<a(?:\s|>)/i.test(seg)) anchorDepth += 1;
      else if (/^<\/a\s*>/i.test(seg)) anchorDepth = Math.max(0, anchorDepth - 1);
      return seg;
    }
    if (replaced || anchorDepth > 0) return seg;
    if (kwRegex.test(seg)) {
      replaced = true;
      return seg.replace(kwRegex, (matched) => anchorTag.replace(/>[\s\S]*<\/a>$/, `>${escapeHtmlText(matched)}</a>`));
    }
    return seg;
  });

  return replaced ? out.join('') : null;
}

function insertAnchorRandomlyInParagraph(
  paragraphInner: string,
  anchorTag: string,
  rng: () => number
): string {
  const segments = paragraphInner.split(/(<!--[\s\S]*?-->|<\/?[a-zA-Z][^"'>]*(?:"[^"]*"[^"'>]*|'[^']*'[^"'>]*)*>)/g);
  let anchorDepth = 0;
  const candidates: Array<{ segIdx: number; offset: number; kind: 'sentence' | 'word' }> = [];

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const isTag = i % 2 === 1;
    if (isTag) {
      if (/^<a(?:\s|>)/i.test(seg)) anchorDepth += 1;
      else if (/^<\/a\s*>/i.test(seg)) anchorDepth = Math.max(0, anchorDepth - 1);
      continue;
    }
    if (anchorDepth > 0 || seg.trim().length < 8) continue;

    // Collect natural sentence endings inside the paragraph
    const sentenceRegex = /([a-z0-9])([.!?])(?=\s|$)/gi;
    let m: RegExpExecArray | null;
    while ((m = sentenceRegex.exec(seg)) !== null) {
      candidates.push({ segIdx: i, offset: m.index + 1, kind: 'sentence' });
    }

    // Also collect clean word boundaries (avoid very start/end of tiny fragments)
    const wordBreakRegex = /\s+/g;
    while ((m = wordBreakRegex.exec(seg)) !== null) {
      if (m.index > 10 && m.index < seg.length - 8) {
        candidates.push({ segIdx: i, offset: m.index, kind: 'word' });
      }
    }
  }

  if (candidates.length === 0) {
    const trimmedEnd = paragraphInner.trimEnd();
    return `${trimmedEnd} (${anchorTag})`;
  }

  // Prefer natural sentence boundaries 65% of the time when available, otherwise random word boundary
  const sentenceSpots = candidates.filter((c) => c.kind === 'sentence');
  const pool =
    sentenceSpots.length > 0 && rng() < 0.65
      ? sentenceSpots
      : candidates;

  const picked = pool[Math.floor(rng() * pool.length)];
  const targetSeg = segments[picked.segIdx];

  if (picked.kind === 'sentence') {
    const connector = rng() < 0.5 ? ', including ' : ' — see ';
    segments[picked.segIdx] =
      targetSeg.slice(0, picked.offset) +
      connector +
      anchorTag +
      targetSeg.slice(picked.offset);
  } else {
    segments[picked.segIdx] =
      targetSeg.slice(0, picked.offset) +
      ` ${anchorTag}` +
      targetSeg.slice(picked.offset);
  }

  return segments.join('');
}

function pickEntryAnchor(entry: TargetUrlEntry): string {
  const primary = entry.primaryAnchor.trim();
  if (primary) return primary;
  const partial = entry.partialAnchor.trim();
  if (partial) return partial;
  const branded = entry.brandedAnchor.trim();
  if (branded) return branded;
  const kw = entry.additionalKeywords
    .split(',')
    .map((k) => k.trim())
    .find(Boolean);
  if (kw) return kw;
  const generic = entry.genericAnchor.trim();
  if (generic) return generic;
  return extractDomain(entry.url);
}

function canonicalUrlKey(raw: string): string {
  const normalized = normalizeSafeUrl(raw) ?? raw.trim();
  return normalized.toLowerCase().replace(/\/+$/, '');
}

export function findMissingEntriesByUrl(html: string, entries: TargetUrlEntry[]): TargetUrlEntry[] {
  const existing = new Set<string>();
  const hrefRegex = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  let m: RegExpExecArray | null;
  while ((m = hrefRegex.exec(html)) !== null) {
    const raw = (m[1] ?? m[2] ?? m[3] ?? '').trim();
    if (raw) existing.add(canonicalUrlKey(raw));
  }

  const seen = new Set<string>();
  const missing: TargetUrlEntry[] = [];
  for (const entry of entries) {
    const normalized = normalizeSafeUrl(entry.url);
    if (!normalized) continue;
    const key = canonicalUrlKey(normalized);
    if (existing.has(key) || seen.has(key)) continue;
    seen.add(key);
    missing.push({ ...entry, url: normalized });
  }
  return missing;
}

export function injectRemainingBulkLinks(
  html: string,
  bulkEntries: TargetUrlEntry[],
  alreadyUsedCount: number,
  options?: {
    placementMode?: 'random' | 'bottom';
    keywordMatchMode?: KeywordMatchMode;
    relOnly?: boolean;
    rng?: () => number;
  }
): { html: string; appendedCount: number } {
  const remaining = bulkEntries.slice(alreadyUsedCount);
  if (remaining.length === 0) {
    return { html, appendedCount: 0 };
  }

  const mode = options?.placementMode ?? 'random';
  const matchMode: KeywordMatchMode = options?.keywordMatchMode ?? 'match-or-place';
  const relOnly = Boolean(options?.relOnly);
  const rng = options?.rng ?? Math.random;

  if (mode === 'bottom' && matchMode === 'always-place') {
    const linksHtml = remaining
      .map((entry) => buildAnchorTag(entry.url, pickEntryAnchor(entry), entry, relOnly))
      .join(', ');
    const block = `\n<p class="apl-bulk-links">Related resources: ${linksHtml}.</p>`;
    return {
      html: `${html}${block}`,
      appendedCount: remaining.length,
    };
  }

  // Parse <p ...>...</p> blocks so we can match keywords & scatter anchors inside real paragraphs
  const pRegex = /(<p\b[^>]*>)([\s\S]*?)(<\/p>)/gi;
  const paragraphs: Array<{ start: number; end: number; open: string; inner: string; close: string }> = [];
  let match: RegExpExecArray | null;

  while ((match = pRegex.exec(html)) !== null) {
    const plain = match[2].replace(/<[^>]*>/g, '').trim();
    if (plain.length >= 12) {
      paragraphs.push({
        start: match.index,
        end: match.index + match[0].length,
        open: match[1],
        inner: match[2],
        close: match[3],
      });
    }
  }

  if (paragraphs.length === 0) {
    // Plain-text fallback: split on blank lines and try keyword match / placement
    const blocks = html.split(/(\r?\n\s*\r?\n)/);
    const textIndices = blocks
      .map((b, idx) => ({ idx, valid: idx % 2 === 0 && b.trim().length >= 8 && !/^\s*<h[1-6]/i.test(b) }))
      .filter((x) => x.valid)
      .map((x) => x.idx);

    let placedCount = 0;
    const unmatched: TargetUrlEntry[] = [];
    const usedIndices = new Set<number>();

    for (const entry of remaining) {
      const anchorText = pickEntryAnchor(entry);
      const anchorTag = buildAnchorTag(entry.url, anchorText, entry, relOnly);

      // Try keyword matching first unless always-place
      let wrapped = false;
      if (matchMode !== 'always-place' && textIndices.length > 0) {
        const candidates = getEntryMatchCandidates(entry);
        for (const kw of candidates) {
          for (const tIdx of textIndices) {
            const nextBlock = tryWrapExistingKeywordInParagraph(blocks[tIdx], kw, anchorTag);
            if (nextBlock !== null) {
              blocks[tIdx] = nextBlock;
              usedIndices.add(tIdx);
              wrapped = true;
              placedCount += 1;
              break;
            }
          }
          if (wrapped) break;
        }
      }
      if (wrapped) continue;

      if (matchMode === 'strict-match') continue;

      if (mode === 'bottom' || textIndices.length === 0) {
        unmatched.push(entry);
        continue;
      }

      const unused = textIndices.filter((idx) => !usedIndices.has(idx));
      const pool = unused.length > 0 ? unused : textIndices;
      const pickedIdx = pool[Math.floor(rng() * pool.length)];
      usedIndices.add(pickedIdx);
      blocks[pickedIdx] = insertAnchorRandomlyInParagraph(blocks[pickedIdx], anchorTag, rng);
      placedCount += 1;
    }

    let finalHtml = blocks.join('');
    if (unmatched.length > 0) {
      const linksHtml = unmatched
        .map((entry) => buildAnchorTag(entry.url, pickEntryAnchor(entry), entry, relOnly))
        .join(', ');
      finalHtml += `\n<p class="apl-bulk-links">Related resources: ${linksHtml}.</p>`;
      placedCount += unmatched.length;
    }

    return {
      html: finalHtml,
      appendedCount: placedCount,
    };
  }

  // Track which paragraphs already received an injected anchor so links spread randomly across the article
  const updatedInners = paragraphs.map((p) => p.inner);
  const usedParaIndices = new Set<number>();
  const unmatchedForBottom: TargetUrlEntry[] = [];
  let placedCount = 0;

  for (const entry of remaining) {
    const anchorText = pickEntryAnchor(entry);
    const anchorTag = buildAnchorTag(entry.url, anchorText, entry, relOnly);

    // 1. Try matching any of this entry's keywords/anchors inside an unused/any paragraph
    let wrapped = false;
    if (matchMode !== 'always-place') {
      const candidates = getEntryMatchCandidates(entry);
      const candidateOrder = paragraphs
        .map((_, i) => i)
        .sort(() => rng() - 0.5);

      for (const kw of candidates) {
        for (const pIdx of candidateOrder) {
          const nextInner = tryWrapExistingKeywordInParagraph(updatedInners[pIdx], kw, anchorTag);
          if (nextInner !== null) {
            updatedInners[pIdx] = nextInner;
            usedParaIndices.add(pIdx);
            wrapped = true;
            placedCount += 1;
            break;
          }
        }
        if (wrapped) break;
      }
    }
    if (wrapped) continue;

    // In strict keyword match mode, never force-insert unmatched URLs
    if (matchMode === 'strict-match') continue;

    if (mode === 'bottom') {
      unmatchedForBottom.push(entry);
      continue;
    }

    // 2. Otherwise pick a random unused paragraph (or any paragraph if more links than paragraphs)
    const unused = paragraphs.map((_, i) => i).filter((i) => !usedParaIndices.has(i));
    const pool = unused.length > 0 ? unused : paragraphs.map((_, i) => i);
    const pickedParaIdx = pool[Math.floor(rng() * pool.length)];
    usedParaIndices.add(pickedParaIdx);
    updatedInners[pickedParaIdx] = insertAnchorRandomlyInParagraph(updatedInners[pickedParaIdx], anchorTag, rng);
    placedCount += 1;
  }

  // Reconstruct HTML cleanly preserving everything outside <p>...</p>
  let result = '';
  let cursor = 0;
  for (let i = 0; i < paragraphs.length; i += 1) {
    const p = paragraphs[i];
    result += html.slice(cursor, p.start);
    result += `${p.open}${updatedInners[i]}${p.close}`;
    cursor = p.end;
  }
  result += html.slice(cursor);

  if (unmatchedForBottom.length > 0) {
    const linksHtml = unmatchedForBottom
      .map((entry) => buildAnchorTag(entry.url, pickEntryAnchor(entry), entry, relOnly))
      .join(', ');
    result += `\n<p class="apl-bulk-links">Related resources: ${linksHtml}.</p>`;
    placedCount += unmatchedForBottom.length;
  }

  return {
    html: result,
    appendedCount: placedCount,
  };
}


