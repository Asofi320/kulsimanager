export type ShortcodeKey =
  | 'primary'
  | 'generic'
  | 'branded'
  | 'partial'
  | 'plain_url'
  | 'text_url'
  | 'domain'
  | 'image'
  | 'video'
  | 'embed'
  | 'any_keyword';

export type RelOption = 'dofollow' | 'nofollow' | 'sponsored' | 'ugc';
export type TargetBehavior = '_self' | '_blank';
export type LinkType = 'contextual' | 'branded' | 'generic' | 'naked' | 'media';
export type PreviewViewport = 'desktop' | 'tablet' | 'mobile' | 'full';
export type SpinMode = 'none' | 'spin' | 'spin-both' | 'variations';
export type SpintaxOrder = 'sequence' | 'random';
export type AnchorPlacementMode = 'random' | 'bottom';
export type KeywordMatchMode = 'match-or-place' | 'strict-match' | 'always-place';

export interface TargetLinkSettings {
  urlsPerArticle: number;
  batchIndex: number;
  keywordMatchMode: KeywordMatchMode;
  defaultRel: RelOption;
}

export interface TargetUrlEntry {
  id: string;
  url: string;
  primaryAnchor: string;
  genericAnchor: string;
  brandedAnchor: string;
  partialAnchor: string;
  plainUrl: string;
  additionalKeywords: string;
  mediaUrl: string;
  linkType: LinkType;
  rel: RelOption;
  target: TargetBehavior;
}

export interface ShortcodeConfig {
  key: ShortcodeKey;
  label: string;
  token: string;
  description: string;
}

export interface ArticleVersion {
  id: string;
  timestamp: string;
  label: string;
  title: string;
  originalHtml: string;
  processedHtml: string;
}

export interface SpinVariation {
  id: string;
  index: number;
  title: string;
  html: string;
  source: 'spintax' | 'ai';
  createdAt: string;
}

export interface TranslationResult {
  targetLanguage: string;
  originalTitle: string;
  translatedTitle: string;
  originalHtml: string;
  translatedHtml: string;
  translatedAnchors: boolean;
  isSelection: boolean;
  timestamp: string;
}

export interface BulkLinkSettings {
  bulkUrlsText: string;
  bulkKeywordsText: string;
  urlsPerArticle: number;
  rel: RelOption;
  target: TargetBehavior;
  autoAppendIfMissing: boolean;
  placementMode?: AnchorPlacementMode;
  batchIndex: number;
}

export interface Article {
  id: string;
  name: string;
  title: string;
  defaultTitle: string;
  customSlug?: string;
  originalHtml: string;
  processedHtml: string;
  hasProcessedOutput: boolean;
  targetUrls: TargetUrlEntry[];
  targetLinkSettings?: TargetLinkSettings;
  bulkLinks?: BulkLinkSettings;
  versions: ArticleVersion[];
  variations: SpinVariation[];
  lastTranslation: TranslationResult | null;
  siteBaseDomain: string;
  updatedAt: string;
}

export interface DetectedLink {
  id: string;
  href: string;
  anchorText: string;
  rel: string;
  target: string;
  line: number;
  isExternal: boolean;
  isEmptyAnchor: boolean;
  isInvalid: boolean;
}

export interface ValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  code:
    | 'BROKEN_TAG'
    | 'MISMATCHED_TAG'
    | 'EMPTY_ANCHOR'
    | 'MISSING_LINK'
    | 'INVALID_URL'
    | 'DUPLICATE_URL'
    | 'DUPLICATE_ANCHOR'
    | 'SPINTAX_SYNTAX'
    | 'UNRESOLVED_SHORTCODE';
  message: string;
  line: number;
  snippet?: string;
}

export interface ArticleStats {
  words: number;
  characters: number;
  paragraphs: number;
  headings: number;
  hyperlinks: number;
  externalLinks: number;
  internalLinks: number;
  images: number;
  uniqueUrls: number;
  spintaxGroups: number;
  shortcodesFound: number;
}

export interface AiStatus {
  aiConfigured: boolean;
  checked: boolean;
}

export interface AppSettings {
  shortcodeConfigs: ShortcodeConfig[];
  autoUpdatePreview: boolean;
  sanitizeScripts: boolean;
  allowEmbedIframes: boolean;
}
