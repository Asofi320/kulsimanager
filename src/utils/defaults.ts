import type { Article, BulkLinkSettings, ShortcodeConfig, TargetLinkSettings } from '../types';

export const DEFAULT_TARGET_LINK_SETTINGS: TargetLinkSettings = {
  urlsPerArticle: 2,
  batchIndex: 0,
  keywordMatchMode: 'match-or-place',
  defaultRel: 'dofollow',
};

export const DEFAULT_BULK_LINKS: BulkLinkSettings = {
  bulkUrlsText: '',
  bulkKeywordsText: '',
  urlsPerArticle: 2,
  rel: 'dofollow',
  target: '_blank',
  autoAppendIfMissing: true,
  placementMode: 'random',
  batchIndex: 0,
};

export const DEFAULT_SHORTCODES: ShortcodeConfig[] = [
  { key: 'primary', label: 'Primary', token: '[primary]', description: 'Insert primary anchor text link' },
  { key: 'generic', label: 'Generic', token: '[generic]', description: 'Insert generic anchor text link' },
  { key: 'branded', label: 'Branded', token: '[branded]', description: 'Insert branded anchor text link' },
  { key: 'partial', label: 'Partial Match', token: '[partial]', description: 'Insert partial-match anchor link' },
  { key: 'plain_url', label: 'Plain URL', token: '[plain_url]', description: 'Insert clickable full URL' },
  { key: 'text_url', label: 'Text URL', token: '[text_url]', description: 'Insert plain unlinked URL text' },
  { key: 'domain', label: 'Domain as Anchor', token: '[domain]', description: 'Insert clean domain name link' },
  { key: 'image', label: 'Image', token: '[image]', description: 'Insert image element (with optional link)' },
  { key: 'video', label: 'Video', token: '[video]', description: 'Insert HTML5 video or YouTube embed' },
  { key: 'embed', label: 'Embed', token: '[embed]', description: 'Insert responsive iframe embed' },
  { key: 'any_keyword', label: 'Any Keyword', token: '[any_keyword]', description: 'Pick from additional keywords' },
];

export const LANGUAGE_OPTIONS: string[] = [
  "Don't Translate",
  'English',
  'Spanish',
  'French',
  'German',
  'Italian',
  'Russian',
  'Portuguese',
  'Indonesian',
  'Dutch',
  'Polish',
  'Turkish',
  'Japanese',
  'Korean',
  'Chinese (Simplified)',
  'Arabic',
  'Hindi',
  'Vietnamese',
  'Thai',
];

export function createNewArticle(index: number): Article {
  const now = new Date().toISOString();
  const id = `article-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    name: `Untitled Article ${index}`,
    title: '',
    defaultTitle: '',
    originalHtml: '',
    processedHtml: '',
    hasProcessedOutput: false,
    targetUrls: [],
    bulkLinks: structuredClone(DEFAULT_BULK_LINKS),
    versions: [],
    variations: [],
    lastTranslation: null,
    siteBaseDomain: '',
    updatedAt: now,
  };
}
