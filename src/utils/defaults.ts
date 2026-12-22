import type { Article, BulkLinkSettings, ShortcodeConfig, TargetUrlEntry } from '../types';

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

export const SAMPLE_TARGET_URLS: TargetUrlEntry[] = [
  {
    id: 'url-1',
    url: 'https://example-seo-agency.com/technical-audits',
    primaryAnchor: 'technical SEO audit services',
    genericAnchor: 'read the complete guide',
    brandedAnchor: 'Northstar Digital',
    partialAnchor: 'proven technical audit checklist',
    plainUrl: 'https://example-seo-agency.com/technical-audits',
    additionalKeywords: 'site speed optimization, crawl budget tips, schema markup guide',
    mediaUrl: '',
    linkType: 'contextual',
    rel: 'dofollow',
    target: '_blank',
  },
  {
    id: 'url-2',
    url: 'https://example-analytics.io/content-workflows',
    primaryAnchor: 'content workflow platform',
    genericAnchor: 'explore this resource',
    brandedAnchor: 'MetricBench',
    partialAnchor: 'modern editorial workflow tools',
    plainUrl: 'https://example-analytics.io/content-workflows',
    additionalKeywords: 'editorial QA checklist, publishing automation, link tracking',
    mediaUrl: '',
    linkType: 'branded',
    rel: 'sponsored',
    target: '_blank',
  },
];

export const SAMPLE_ARTICLE_TITLE =
  '{Complete|Practical|Essential} Guide to {Technical SEO|Search Engine Optimization} Workflows in 2026';

export const SAMPLE_ARTICLE_HTML = `<h1>Building a Resilient Technical SEO Workflow</h1>
<p>Modern publishing teams rely on {repeatable|structured|reliable} editorial processes to keep large content libraries clean, crawlable, and easy to update. Before publishing a new article, run a structured review with [primary] so crawl errors and broken anchors never reach production.</p>

<h2>Core Pre-Publication Checks</h2>
<ul>
  <li>Verify heading hierarchy from <strong>H1</strong> down through <strong>H3</strong> without skipped levels.</li>
  <li>Check every internal and external hyperlink for valid protocols and descriptive anchor text.</li>
  <li>Audit anchor distribution using [branded] guidelines across campaign pages.</li>
</ul>

<h2>Sample Link Placement &amp; Formatting</h2>
<p>Teams managing high-volume outreach often combine contextual mentions with neutral citations. For example, you might reference a [partial] alongside a plain citation such as [domain], or link to an industry benchmark via [generic].</p>

<table>
  <thead>
    <tr>
      <th>Check Item</th>
      <th>Recommended Target</th>
      <th>Priority</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Anchor Text Clarity</td>
      <td>Natural, descriptive phrasing</td>
      <td>High</td>
    </tr>
    <tr>
      <td>URL Validation</td>
      <td>Valid HTTPS destination</td>
      <td>High</td>
    </tr>
    <tr>
      <td>HTML Tag Balance</td>
      <td>Zero unclosed or mismatched tags</td>
      <td>Critical</td>
    </tr>
  </tbody>
</table>

<p>You can also include existing links directly in HTML—for instance, reviewing <a href="https://developers.google.com/search/docs" target="_blank" rel="noopener nofollow">Google Search documentation</a> helps align editorial teams on structured markup. Reference our additional notes at [plain_url] or explore [any_keyword] for deeper optimization strategies.</p>`;

export function createNewArticle(index: number, seedSample = false): Article {
  const now = new Date().toISOString();
  const id = `article-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const title = seedSample ? SAMPLE_ARTICLE_TITLE : '';
  const html = seedSample ? SAMPLE_ARTICLE_HTML : '';
  return {
    id,
    name: seedSample ? 'Technical SEO Workflow Guide' : `Untitled Article ${index}`,
    title,
    defaultTitle: seedSample ? 'Building a Resilient Technical SEO Workflow' : `Untitled Article ${index}`,
    originalHtml: html,
    processedHtml: '',
    hasProcessedOutput: false,
    targetUrls: seedSample ? structuredClone(SAMPLE_TARGET_URLS) : [],
    bulkLinks: structuredClone(DEFAULT_BULK_LINKS),
    versions: html
      ? [
          {
            id: `ver-${Date.now()}`,
            timestamp: now,
            label: 'Initial version',
            title,
            originalHtml: html,
            processedHtml: '',
          },
        ]
      : [],
    variations: [],
    lastTranslation: null,
    siteBaseDomain: 'example-seo-agency.com',
    updatedAt: now,
  };
}
