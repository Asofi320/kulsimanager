import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Copy,
  Download,
  FileText,
  FolderOpen,
  Languages,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import { ArticleManagerDrawer } from './components/ArticleManagerDrawer';
import { BulkUrlsPanel } from './components/BulkUrlsPanel';
import { ConfirmDialog } from './components/ConfirmDialog';
import { HtmlCodeEditor, type HtmlCodeEditorHandle } from './components/HtmlCodeEditor';
import { LivePreviewPanel } from './components/LivePreviewPanel';
import { QualityValidationPanel } from './components/QualityValidationPanel';
import { ShortcodeBar } from './components/ShortcodeBar';
import { TargetUrlManager } from './components/TargetUrlManager';
import { TranslationPanel } from './components/TranslationPanel';
import { VariationsPanel } from './components/VariationsPanel';
import { fetchAiStatus, requestAiSpin, requestTranslation } from './services/aiService';
import type {
  AiStatus,
  AppSettings,
  Article,
  ArticleVersion,
  BulkLinkSettings,
  PreviewViewport,
  RelOption,
  ShortcodeKey,
  SpinMode,
  SpintaxOrder,
  SpinVariation,
  TargetLinkSettings,
  TargetUrlEntry,
  TranslationResult,
} from './types';
import {
  createNewArticle,
  DEFAULT_BULK_LINKS,
  DEFAULT_SHORTCODES,
  DEFAULT_TARGET_LINK_SETTINGS,
  LANGUAGE_OPTIONS,
} from './utils/defaults';
import {
  buildPreviewSourceHtml,
  computeArticleStats,
  extractDetectedLinks,
  extractPlainText,
  sanitizeArticleHtml,
  toUrlSlug,
  validateArticleHtml,
} from './utils/htmlProcessor';
import {
  buildBulkTargetEntries,
  buildTargetUrlBatch,
  findMissingEntriesByUrl,
  injectRemainingBulkLinks,
  parseBulkKeywords,
  parseBulkUrls,
  replaceShortcodes,
} from './utils/shortcodes';
import {
  createSeededRng,
  generateSpintaxVariations,
  getMaxGroupOptionCount,
  spinSpintaxHtmlSafe,
  spinSpintaxInSequence,
} from './utils/spintax';
import { loadWorkspace, saveWorkspace } from './utils/storage';

type BottomTab = 'links' | 'validation' | 'spintax' | 'translation' | 'settings';

interface BannerMessage {
  type: 'success' | 'error' | 'info';
  text: string;
}

const DEFAULT_SETTINGS: AppSettings = {
  shortcodeConfigs: DEFAULT_SHORTCODES,
  autoUpdatePreview: true,
  sanitizeScripts: true,
  allowEmbedIframes: true,
};

function sanitizeFilename(name: string): string {
  return (name || 'article')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'article';
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildStandaloneHtmlDocument(title: string, bodyHtml: string): string {
  const safeTitle = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const titleHeading = safeTitle ? `  <h1>${safeTitle}</h1>\n` : '';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle || 'Article'}</title>
</head>
<body>
  <article>
${titleHeading}${bodyHtml}
  </article>
</body>
</html>
`;
}

export default function App() {
  const editorRef = useRef<HtmlCodeEditorHandle | null>(null);
  const bottomSectionRef = useRef<HTMLElement | null>(null);

  const [articles, setArticles] = useState<Article[]>(() => [createNewArticle(1)]);
  const [activeArticleId, setActiveArticleId] = useState<string>('');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [hydrated, setHydrated] = useState(false);

  // Controls state
  const [targetLanguage, setTargetLanguage] = useState<string>("Don't Translate");
  const [customLanguage, setCustomLanguage] = useState<string>('');
  const [spinMode, setSpinMode] = useState<SpinMode>('spin-both');
  const [spintaxOrder, setSpintaxOrder] = useState<SpintaxOrder>('sequence');
  const [sequenceIndex, setSequenceIndex] = useState<number>(0);
  const [translateAnchors, setTranslateAnchors] = useState<boolean>(false);
  const [variationCount, setVariationCount] = useState<number>(3);
  const [previewSeed, setPreviewSeed] = useState<number>(101);

  // Editor & preview view state
  const [isShowingProcessed, setIsShowingProcessed] = useState<boolean>(false);
  const [viewport, setViewport] = useState<PreviewViewport>('desktop');
  const [previewRefreshKey, setPreviewRefreshKey] = useState<number>(0);
  const [manualPreviewSnapshot, setManualPreviewSnapshot] = useState<{
    title: string;
    html: string;
    replacedCount: number;
  } | null>(null);

  // Layout panels
  const [bottomTab, setBottomTab] = useState<BottomTab>('links');
  const [bottomOpen, setBottomOpen] = useState<boolean>(true);
  const [bulkPanelOpen, setBulkPanelOpen] = useState<boolean>(false);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);

  // Status & dialogs
  const [aiStatus, setAiStatus] = useState<AiStatus>({ aiConfigured: false, checked: false });
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [banner, setBanner] = useState<BannerMessage | null>(null);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);

  const activeArticle = useMemo(() => {
    return articles.find((a) => a.id === activeArticleId) ?? articles[0];
  }, [articles, activeArticleId]);

  // Ensure activeArticleId stays synchronized
  useEffect(() => {
    if (!activeArticleId && articles[0]) {
      setActiveArticleId(articles[0].id);
    }
  }, [activeArticleId, articles]);

  // Load persisted workspace from IndexedDB on mount + check AI status
  useEffect(() => {
    let mounted = true;
    (async () => {
      const saved = await loadWorkspace();
      if (mounted && saved && Array.isArray(saved.articles) && saved.articles.length > 0) {
        const isOnlyLegacySample =
          saved.articles.length === 1 &&
          saved.articles[0].name === 'Technical SEO Workflow Guide' &&
          saved.articles[0].siteBaseDomain === 'example-seo-agency.com' &&
          saved.articles[0].title.includes('{Technical SEO|Search Engine Optimization}');

        if (isOnlyLegacySample) {
          const blank = createNewArticle(1);
          setArticles([blank]);
          setActiveArticleId(blank.id);
        } else {
          setArticles(saved.articles);
          const found = saved.articles.find((a) => a.id === saved.activeArticleId);
          setActiveArticleId(found ? found.id : saved.articles[0].id);
        }
        if (saved.settings) {
          setSettings({
            ...DEFAULT_SETTINGS,
            ...saved.settings,
            shortcodeConfigs:
              Array.isArray(saved.settings.shortcodeConfigs) &&
              saved.settings.shortcodeConfigs.length > 0
                ? saved.settings.shortcodeConfigs
                : DEFAULT_SHORTCODES,
          });
        }
      }
      if (mounted) setHydrated(true);
    })();

    fetchAiStatus().then((status) => {
      if (mounted) setAiStatus({ aiConfigured: status.aiConfigured, checked: true });
    });

    return () => {
      mounted = false;
    };
  }, []);

  // Debounced auto-save to IndexedDB
  useEffect(() => {
    if (!hydrated || !activeArticleId) return;
    const timer = setTimeout(() => {
      void saveWorkspace({ articles, activeArticleId, settings });
    }, 350);
    return () => clearTimeout(timer);
  }, [articles, activeArticleId, settings, hydrated]);

  // Auto-dismiss success banners gently
  useEffect(() => {
    if (!banner || banner.type === 'error') return;
    const timer = setTimeout(() => setBanner(null), 5000);
    return () => clearTimeout(timer);
  }, [banner]);

  const showBanner = useCallback((type: BannerMessage['type'], text: string) => {
    setBanner({ type, text });
  }, []);

  const updateActiveArticle = useCallback(
    (updater: (prev: Article) => Article) => {
      setArticles((prevList) =>
        prevList.map((a) =>
          a.id === (activeArticleId || prevList[0]?.id)
            ? { ...updater(a), updatedAt: new Date().toISOString() }
            : a
        )
      );
    },
    [activeArticleId]
  );

  // What the editor currently shows (original vs processed output)
  const editorValue = isShowingProcessed && activeArticle.hasProcessedOutput
    ? activeArticle.processedHtml
    : activeArticle.originalHtml;

  const bulkLinks = useMemo<BulkLinkSettings>(
    () => activeArticle.bulkLinks ?? DEFAULT_BULK_LINKS,
    [activeArticle.bulkLinks]
  );

  const bulkBatch = useMemo(
    () => buildBulkTargetEntries(bulkLinks, bulkLinks.batchIndex),
    [bulkLinks]
  );

  const sequenceTotal = useMemo(() => {
    const titleMax = getMaxGroupOptionCount(activeArticle.title || activeArticle.defaultTitle || '');
    const bodyMax = getMaxGroupOptionCount(activeArticle.originalHtml || '');
    return Math.max(titleMax, bodyMax, 1);
  }, [activeArticle.title, activeArticle.defaultTitle, activeArticle.originalHtml]);

  const targetLinkSettings = useMemo<TargetLinkSettings>(
    () => activeArticle.targetLinkSettings ?? DEFAULT_TARGET_LINK_SETTINGS,
    [activeArticle.targetLinkSettings]
  );

  const targetBatch = useMemo(
    () =>
      buildTargetUrlBatch(
        activeArticle.targetUrls,
        targetLinkSettings.urlsPerArticle,
        targetLinkSettings.batchIndex
      ),
    [activeArticle.targetUrls, targetLinkSettings.urlsPerArticle, targetLinkSettings.batchIndex]
  );

  const resolveHtmlForArticle = useCallback(
    (
      rawHtml: string,
      article: Article,
      batchIndexOverride?: number,
      seedOverride?: number,
      seqOverride?: number
    ): { html: string; replacedCount: number; bulkAssignedCount: number; unresolvedTokens: Array<{ token: string; line: number }> } => {
      const bulkCfg = article.bulkLinks ?? DEFAULT_BULK_LINKS;
      const targetCfg = article.targetLinkSettings ?? DEFAULT_TARGET_LINK_SETTINGS;
      const effectiveBatchIdx = batchIndexOverride !== undefined ? batchIndexOverride : bulkCfg.batchIndex;
      const effectiveSeed = (seedOverride !== undefined ? seedOverride : previewSeed) + effectiveBatchIdx * 7919;
      const effectiveSeq = (seqOverride !== undefined ? seqOverride : sequenceIndex) + effectiveBatchIdx;
      const spinRng = createSeededRng(effectiveSeed);
      const anchorRng = createSeededRng(effectiveSeed + 104729);

      // Spin Article HTML Body automatically in preview when spin-both or variations mode is active
      const shouldSpinBody =
        !isShowingProcessed && (spinMode === 'spin-both' || spinMode === 'variations');
      const spunHtml = shouldSpinBody
        ? spintaxOrder === 'sequence'
          ? spinSpintaxInSequence(rawHtml, effectiveSeq)
          : spinSpintaxHtmlSafe(rawHtml, spinRng)
        : rawHtml;

      const batch = buildBulkTargetEntries(bulkCfg, effectiveBatchIdx);
      const usingBulk = batch.entries.length > 0;
      const profileBatch = buildTargetUrlBatch(
        article.targetUrls,
        targetCfg.urlsPerArticle,
        targetCfg.batchIndex
      );
      const activePool = usingBulk ? batch.entries : profileBatch.entries;
      const relOnly = !usingBulk;
      const replaced = replaceShortcodes(spunHtml, settings.shortcodeConfigs, activePool, { relOnly });

      const missingEntries = findMissingEntriesByUrl(replaced.html, activePool);
      if (bulkCfg.autoAppendIfMissing !== false && missingEntries.length > 0) {
        const injected = injectRemainingBulkLinks(
          replaced.html,
          missingEntries,
          0,
          {
            placementMode: bulkCfg.placementMode ?? 'random',
            keywordMatchMode: usingBulk ? 'match-or-place' : targetCfg.keywordMatchMode,
            relOnly,
            rng: anchorRng,
          }
        );
        return {
          html: injected.html,
          replacedCount: replaced.replacedCount + injected.appendedCount,
          bulkAssignedCount: batch.entries.length,
          unresolvedTokens: replaced.unresolvedTokens,
        };
      }

      return {
        html: replaced.html,
        replacedCount: replaced.replacedCount,
        bulkAssignedCount: batch.entries.length,
        unresolvedTokens: replaced.unresolvedTokens,
      };
    },
    [isShowingProcessed, previewSeed, sequenceIndex, settings.shortcodeConfigs, spinMode, spintaxOrder]
  );

  // Derived shortcode-resolved HTML for live preview (never overwrites originalHtml!)
  const resolvedSource = useMemo(() => {
    const rawHtml =
      activeArticle.hasProcessedOutput && isShowingProcessed
        ? activeArticle.processedHtml
        : activeArticle.originalHtml;
    return resolveHtmlForArticle(rawHtml, activeArticle);
  }, [activeArticle, isShowingProcessed, resolveHtmlForArticle]);

  const previewTitle = useMemo(() => {
    const rawTitle = activeArticle.title || activeArticle.defaultTitle || '';
    if (spinMode === 'none') return rawTitle;
    if (spintaxOrder === 'sequence') {
      return spinSpintaxInSequence(rawTitle, sequenceIndex + bulkLinks.batchIndex);
    }
    return spinSpintaxHtmlSafe(rawTitle, createSeededRng(previewSeed + 997 + bulkLinks.batchIndex * 31));
  }, [activeArticle.title, activeArticle.defaultTitle, spinMode, spintaxOrder, sequenceIndex, previewSeed, bulkLinks.batchIndex]);
  const previewHtml = settings.autoUpdatePreview
    ? resolvedSource.html
    : manualPreviewSnapshot?.html ?? resolvedSource.html;
  const previewDisplayTitle = settings.autoUpdatePreview
    ? previewTitle
    : manualPreviewSnapshot?.title ?? previewTitle;
  const previewReplacedCount = settings.autoUpdatePreview
    ? resolvedSource.replacedCount
    : manualPreviewSnapshot?.replacedCount ?? resolvedSource.replacedCount;
  const autoSlug = useMemo(() => toUrlSlug(previewDisplayTitle), [previewDisplayTitle]);
  const activeSlug = activeArticle.customSlug?.trim()
    ? toUrlSlug(activeArticle.customSlug)
    : autoSlug;

  // Real-time analysis & validation on current editor source
  const stats = useMemo(
    () => computeArticleStats(editorValue, settings.shortcodeConfigs, activeArticle.siteBaseDomain),
    [editorValue, settings.shortcodeConfigs, activeArticle.siteBaseDomain]
  );

  const detectedLinks = useMemo(
    () => extractDetectedLinks(editorValue, activeArticle.siteBaseDomain),
    [editorValue, activeArticle.siteBaseDomain]
  );

  const validationIssues = useMemo(
    () =>
      validateArticleHtml(
        editorValue,
        settings.shortcodeConfigs,
        bulkBatch.entries.length > 0 ? bulkBatch.entries : activeArticle.targetUrls,
        activeArticle.siteBaseDomain
      ),
    [editorValue, settings.shortcodeConfigs, bulkBatch.entries, activeArticle.targetUrls, activeArticle.siteBaseDomain]
  );

  const effectiveLanguage =
    targetLanguage === 'Other' ? customLanguage.trim() : targetLanguage;

  // Helper: save version snapshot
  const appendSnapshot = useCallback(
    (label: string) => {
      updateActiveArticle((prev) => {
        const snapshot: ArticleVersion = {
          id: `ver-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: new Date().toISOString(),
          label,
          title: prev.title,
          originalHtml: prev.originalHtml,
          processedHtml: prev.processedHtml,
        };
        return {
          ...prev,
          versions: [...prev.versions.slice(-24), snapshot],
        };
      });
    },
    [updateActiveArticle]
  );

  // Handlers: Editor & Preview
  const handleEditorChange = useCallback(
    (nextVal: string) => {
      if (isShowingProcessed && activeArticle.hasProcessedOutput) {
        updateActiveArticle((prev) => ({ ...prev, processedHtml: nextVal }));
      } else {
        updateActiveArticle((prev) => ({ ...prev, originalHtml: nextVal }));
      }
    },
    [isShowingProcessed, activeArticle.hasProcessedOutput, updateActiveArticle]
  );

  const handleUpdatePreview = useCallback(() => {
    const nextSeed = Math.floor(Math.random() * 1_000_000) + 1;
    const nextSeq =
      spintaxOrder === 'sequence' && sequenceTotal > 1
        ? (sequenceIndex + 1) % sequenceTotal
        : sequenceIndex;
    const nextBulkBatch =
      bulkBatch.totalBatches > 1
        ? (bulkBatch.currentBatch + 1) % bulkBatch.totalBatches
        : bulkLinks.batchIndex;
    setPreviewSeed(nextSeed);
    if (spintaxOrder === 'sequence') {
      setSequenceIndex(nextSeq);
    }
    if (bulkBatch.totalBatches > 1) {
      updateActiveArticle((prev) => ({
        ...prev,
        bulkLinks: {
          ...(prev.bulkLinks ?? DEFAULT_BULK_LINKS),
          batchIndex: nextBulkBatch,
        },
      }));
    }
    const baseHtml = isShowingProcessed && activeArticle.hasProcessedOutput
      ? activeArticle.processedHtml
      : activeArticle.originalHtml;
    const replaced = resolveHtmlForArticle(baseHtml, activeArticle, nextBulkBatch, nextSeed, nextSeq);
    const rawTitle = activeArticle.title || activeArticle.defaultTitle || '';
    const nextTitle =
      spinMode === 'none'
        ? rawTitle
        : spintaxOrder === 'sequence'
          ? spinSpintaxInSequence(rawTitle, nextSeq + nextBulkBatch)
          : spinSpintaxHtmlSafe(rawTitle, createSeededRng(nextSeed + 997 + nextBulkBatch * 31));
    setManualPreviewSnapshot({
      title: nextTitle,
      html: replaced.html,
      replacedCount: replaced.replacedCount,
    });
    setPreviewRefreshKey((k) => k + 1);
    showBanner(
      'success',
      bulkBatch.totalBatches > 1
        ? `Preview updated to Article ${nextBulkBatch + 1}/${bulkBatch.totalBatches} (next bulk URL & keyword).`
        : spintaxOrder === 'sequence' && sequenceTotal > 1
          ? `Preview updated to sequence ${nextSeq + 1}/${sequenceTotal}.`
          : replaced.bulkAssignedCount > 0
            ? `Preview updated (${replaced.bulkAssignedCount} bulk URL${replaced.bulkAssignedCount === 1 ? '' : 's'} placed in article).`
            : replaced.replacedCount > 0
              ? `Preview updated (${replaced.replacedCount} shortcode${replaced.replacedCount === 1 ? '' : 's'} resolved into HTML links).`
              : 'Preview updated with fresh spintax output.'
    );
  }, [activeArticle, bulkBatch.currentBatch, bulkBatch.totalBatches, bulkLinks.batchIndex, isShowingProcessed, resolveHtmlForArticle, sequenceIndex, sequenceTotal, showBanner, spinMode, spintaxOrder, updateActiveArticle]);

  const handleStepSequence = useCallback(
    (delta: number) => {
      if (sequenceTotal <= 1) return;
      setSequenceIndex((prev) => (prev + delta + sequenceTotal) % sequenceTotal);
      setIsShowingProcessed(false);
      setManualPreviewSnapshot(null);
      setPreviewRefreshKey((k) => k + 1);
    },
    [sequenceTotal]
  );

  const handleShufflePlacement = useCallback(() => {
    const nextSeed = Math.floor(Math.random() * 1_000_000) + 1;
    setPreviewSeed(nextSeed);
    setManualPreviewSnapshot(null);
    setPreviewRefreshKey((k) => k + 1);
    showBanner('success', 'Shuffled anchor positions across article paragraphs.');
  }, [showBanner]);

  const handleBulkLinksChange = useCallback(
    (next: BulkLinkSettings) => {
      updateActiveArticle((prev) => ({ ...prev, bulkLinks: next }));
      setManualPreviewSnapshot(null);
      setPreviewRefreshKey((k) => k + 1);
    },
    [updateActiveArticle]
  );

  const handleImportBulkToProfiles = useCallback(() => {
    const { validUrls } = parseBulkUrls(bulkLinks.bulkUrlsText);
    const keywords = parseBulkKeywords(bulkLinks.bulkKeywordsText);
    if (validUrls.length === 0) {
      showBanner('info', 'Paste at least one valid URL in the Bulk URLs box first.');
      return;
    }

    const existingSet = new Set(activeArticle.targetUrls.map((e) => e.url.trim().toLowerCase()));
    const added: TargetUrlEntry[] = [];

    validUrls.forEach((url, idx) => {
      if (existingSet.has(url.toLowerCase())) return;
      let domain = url;
      try {
        domain = new URL(url).hostname.replace(/^www\./i, '');
      } catch {
        // Keep raw
      }
      const kw = keywords.length > 0 ? keywords[idx % keywords.length] : domain;
      added.push({
        id: `url-bulk-${Date.now()}-${idx}`,
        url,
        primaryAnchor: kw,
        genericAnchor: 'read more',
        brandedAnchor: domain,
        partialAnchor: kw,
        plainUrl: url,
        additionalKeywords: keywords.join(', '),
        mediaUrl: '',
        linkType: 'contextual',
        rel: bulkLinks.rel,
        target: bulkLinks.target,
      });
    });

    if (added.length === 0) {
      showBanner('info', 'All pasted bulk URLs already exist in Target URL profiles.');
      return;
    }

    updateActiveArticle((prev) => ({
      ...prev,
      targetUrls: [...prev.targetUrls, ...added],
    }));
    setBottomTab('links');
    setBottomOpen(true);
    showBanner('success', `Imported ${added.length} bulk URL${added.length === 1 ? '' : 's'} into Target URL profiles.`);
  }, [activeArticle.targetUrls, bulkLinks, showBanner, updateActiveArticle]);

  const handleClearBulkLists = useCallback(() => {
    updateActiveArticle((prev) => ({
      ...prev,
      bulkLinks: { ...(prev.bulkLinks ?? DEFAULT_BULK_LINKS), bulkUrlsText: '', bulkKeywordsText: '', batchIndex: 0 },
    }));
    showBanner('info', 'Cleared bulk URLs and bulk keywords.');
  }, [showBanner, updateActiveArticle]);

  const handleInsertShortcode = useCallback((token: string) => {
    editorRef.current?.insertAtCursor(token);
  }, []);

  const handleUpdateShortcodeToken = useCallback((key: ShortcodeKey, token: string) => {
    setSettings((prev) => ({
      ...prev,
      shortcodeConfigs: prev.shortcodeConfigs.map((sc) =>
        sc.key === key ? { ...sc, token } : sc
      ),
    }));
  }, []);

  const handleResetShortcodes = useCallback(() => {
    setSettings((prev) => ({ ...prev, shortcodeConfigs: DEFAULT_SHORTCODES }));
    showBanner('info', 'Shortcode syntax reset to defaults.');
  }, [showBanner]);

  const handleJumpToLine = useCallback((line: number) => {
    editorRef.current?.goToLine(line);
  }, []);

  // Handlers: Copy & Download
  const handleCopyText = useCallback(
    async (text: string, label: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showBanner('success', `${label} copied to clipboard.`);
      } catch {
        showBanner('error', `Unable to access clipboard. Select and copy ${label} manually.`);
      }
    },
    [showBanner]
  );

  const handleDownloadHtml = useCallback(
    (filename: string, title: string, html: string) => {
      const sanitized = sanitizeArticleHtml(html, settings.allowEmbedIframes);
      const doc = buildStandaloneHtmlDocument(title, sanitized);
      downloadBlob(new Blob([doc], { type: 'text/html;charset=utf-8' }), filename);
      showBanner('success', `Downloaded ${filename}.`);
    },
    [settings.allowEmbedIframes, showBanner]
  );

  // Handlers: Clear & Restore
  const handleClearContent = useCallback(() => {
    setConfirmState({
      open: true,
      title: 'Clear Article Content?',
      description:
        'A version snapshot will be saved automatically before clearing the current title and HTML body.',
      confirmLabel: 'Clear Content',
      danger: true,
      onConfirm: () => {
        appendSnapshot('Before clear');
        updateActiveArticle((prev) => ({
          ...prev,
          title: '',
          originalHtml: '',
          processedHtml: '',
          hasProcessedOutput: false,
        }));
        setIsShowingProcessed(false);
        setSequenceIndex(0);
        setManualPreviewSnapshot(null);
        setConfirmState(null);
        showBanner('info', 'Article content cleared. Use Version History to recover if needed.');
      },
    });
  }, [appendSnapshot, updateActiveArticle, showBanner]);

  const handleRestoreOriginal = useCallback(() => {
    updateActiveArticle((prev) => ({
      ...prev,
      processedHtml: '',
      hasProcessedOutput: false,
      title: prev.defaultTitle || prev.title,
    }));
    setIsShowingProcessed(false);
    setSequenceIndex(0);
    setManualPreviewSnapshot(null);
    setPreviewRefreshKey((k) => k + 1);
    showBanner('info', 'Restored original article HTML and preview.');
  }, [updateActiveArticle, showBanner]);

  // Handlers: Spin (local spintax first; optional AI spin when no spintax)
  const handleSpinAction = useCallback(async () => {
    const hasTitleSpintax = /\{[^{}]*\|[^{}]*\}/.test(activeArticle.title);
    const hasBodySpintax = /\{[^{}]*\|[^{}]*\}/.test(activeArticle.originalHtml);
    const hasAnySpintax = hasTitleSpintax || hasBodySpintax;

    if (spinMode === 'none') {
      if (hasAnySpintax) {
        // Respect Don't Spin mode explicitly with clear guidance
        showBanner('info', 'Spinning is set to "Don\'t Spin". Switch to "Spin Title & Body" to spin spintax content.');
        return;
      }
      showBanner('info', 'Select "Spin Title & Body", "Spin Title", or "Generate Variations" first.');
      return;
    }

    if (spinMode === 'spin' || spinMode === 'spin-both') {
      const spinBody = spinMode === 'spin-both';
      if (hasAnySpintax) {
        if (spintaxOrder === 'sequence') {
          const nextSeq = sequenceTotal > 1 ? (sequenceIndex + 1) % sequenceTotal : 0;
          setSequenceIndex(nextSeq);
          const spunHtml = spinBody
            ? spinSpintaxInSequence(activeArticle.originalHtml, nextSeq)
            : activeArticle.originalHtml;
          appendSnapshot('Before sequential spintax spin');
          updateActiveArticle((prev) => ({
            ...prev,
            processedHtml: spunHtml,
            hasProcessedOutput: true,
          }));
          setIsShowingProcessed(true);
          setManualPreviewSnapshot(null);
          setPreviewRefreshKey((k) => k + 1);
          showBanner(
            'success',
            `Spun sequence ${nextSeq + 1}/${sequenceTotal} (${spinBody ? 'Title & Article Body' : 'Title'}). Original HTML is preserved under Original tab.`
          );
          return;
        }

        const nextSeed = Math.floor(Math.random() * 1_000_000) + 1;
        setPreviewSeed(nextSeed);
        const spunTitle = spinSpintaxHtmlSafe(activeArticle.title, createSeededRng(nextSeed + 997));
        const spunHtml = spinBody
          ? spinSpintaxHtmlSafe(activeArticle.originalHtml, createSeededRng(nextSeed))
          : activeArticle.originalHtml;
        appendSnapshot('Before spintax spin');
        updateActiveArticle((prev) => ({
          ...prev,
          processedHtml: spunHtml,
          hasProcessedOutput: true,
        }));
        setIsShowingProcessed(true);
        setManualPreviewSnapshot(null);
        setPreviewRefreshKey((k) => k + 1);
        showBanner(
          'success',
          spinBody
            ? `Spun Title & Article Body (${spunTitle ? 'fresh variation ready' : 'body resolved'}). Original HTML is preserved under Original tab.`
            : 'Spun Title preview updated (original HTML preserved).'
        );
        return;
      }

      // Otherwise try server-side AI spin
      setIsSpinning(true);
      const res = await requestAiSpin({
        title: activeArticle.title,
        html: activeArticle.originalHtml,
        mode: 'spin',
        scope: spinBody ? 'both' : 'title',
      });
      setIsSpinning(false);
      if (!res.ok || !res.data) {
        showBanner('error', res.error || 'Unable to spin content.');
        return;
      }
      appendSnapshot(spinBody ? 'Before AI spin' : 'Before AI title spin');
      updateActiveArticle((prev) => ({
        ...prev,
        title: res.data!.title,
        processedHtml: spinBody ? res.data!.html : prev.processedHtml,
        hasProcessedOutput: spinBody ? true : prev.hasProcessedOutput,
      }));
      if (spinBody) setIsShowingProcessed(true);
      showBanner('success', spinBody ? 'Article title and body spun successfully.' : 'Article title spun successfully.');
      return;
    }

    // Generate Variations
    const hasSpintax =
      /\{[^{}]*\|[^{}]*\}/.test(activeArticle.title) ||
      /\{[^{}]*\|[^{}]*\}/.test(activeArticle.originalHtml);
    if (hasSpintax) {
      const generated = generateSpintaxVariations(
        activeArticle.title,
        activeArticle.originalHtml,
        variationCount,
        spintaxOrder
      );
      const now = new Date().toISOString();
      const variations: SpinVariation[] = generated.map((g, i) => ({
        id: `var-${Date.now()}-${i}`,
        index: i + 1,
        title: g.title,
        html: g.html,
        source: 'spintax',
        createdAt: now,
      }));
      updateActiveArticle((prev) => ({ ...prev, variations }));
      setBottomTab('spintax');
      setBottomOpen(true);
      showBanner(
        'success',
        `Generated ${variations.length} spintax variation(s) ${spintaxOrder === 'sequence' ? 'in sequence' : 'randomly'}.`
      );
      return;
    }

    // No spintax detected -> jump to Spintax tab or run AI variations
    setBottomTab('spintax');
    setBottomOpen(true);
    setIsSpinning(true);
    const res = await requestAiSpin({
      title: activeArticle.title,
      html: activeArticle.originalHtml,
      mode: 'variations',
      scope: 'both',
      variationCount,
    });
    setIsSpinning(false);
    if (!res.ok || !res.data) {
      showBanner('error', res.error || 'Unable to generate AI variations.');
      return;
    }
    const now = new Date().toISOString();
    const variations: SpinVariation[] = (res.data.variations || []).map((v, i) => ({
      id: `var-ai-${Date.now()}-${i}`,
      index: i + 1,
      title: v.title,
      html: v.html,
      source: 'ai',
      createdAt: now,
    }));
    updateActiveArticle((prev) => ({ ...prev, variations }));
    showBanner('success', `Generated ${variations.length} AI variation(s).`);
  }, [activeArticle.originalHtml, activeArticle.title, appendSnapshot, sequenceIndex, sequenceTotal, showBanner, spinMode, spintaxOrder, updateActiveArticle, variationCount]);

  const handleGenerateSpintaxVariations = useCallback(() => {
    const generated = generateSpintaxVariations(
      activeArticle.title,
      activeArticle.originalHtml,
      variationCount,
      spintaxOrder
    );
    const now = new Date().toISOString();
    const variations: SpinVariation[] = generated.map((g, i) => ({
      id: `var-${Date.now()}-${i}`,
      index: i + 1,
      title: g.title,
      html: g.html,
      source: 'spintax',
      createdAt: now,
    }));
    updateActiveArticle((prev) => ({ ...prev, variations }));
    showBanner(
      'success',
      `Generated ${variations.length} variation(s) ${spintaxOrder === 'sequence' ? 'in sequence' : 'randomly'} (HTML preserved).`
    );
  }, [activeArticle.originalHtml, activeArticle.title, showBanner, spintaxOrder, updateActiveArticle, variationCount]);

  const handleGenerateAiVariations = useCallback(async () => {
    setIsSpinning(true);
    const res = await requestAiSpin({
      title: activeArticle.title,
      html: activeArticle.originalHtml,
      mode: 'variations',
      scope: 'both',
      variationCount,
    });
    setIsSpinning(false);
    if (!res.ok || !res.data) {
      showBanner('error', res.error || 'AI variations request failed.');
      return;
    }
    const now = new Date().toISOString();
    const variations: SpinVariation[] = (res.data.variations || []).map((v, i) => ({
      id: `var-ai-${Date.now()}-${i}`,
      index: i + 1,
      title: v.title,
      html: v.html,
      source: 'ai',
      createdAt: now,
    }));
    updateActiveArticle((prev) => ({ ...prev, variations }));
    showBanner('success', `Generated ${variations.length} AI variation(s).`);
  }, [activeArticle.originalHtml, activeArticle.title, showBanner, updateActiveArticle, variationCount]);

  const handleDownloadAllZip = useCallback(async () => {
    if (activeArticle.variations.length === 0) return;
    const zip = new JSZip();
    const base = sanitizeFilename(activeArticle.name);
    for (let i = 0; i < activeArticle.variations.length; i += 1) {
      const v = activeArticle.variations[i];
      const replaced = resolveHtmlForArticle(v.html, activeArticle, i);
      const sanitized = sanitizeArticleHtml(replaced.html, settings.allowEmbedIframes);
      const doc = buildStandaloneHtmlDocument(v.title, sanitized);
      zip.file(`${base}-variation-${v.index}.html`, doc);
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(blob, `${base}-variations.zip`);
    showBanner('success', `Downloaded ${activeArticle.variations.length} variations as ZIP.`);
  }, [activeArticle, resolveHtmlForArticle, settings.allowEmbedIframes, showBanner]);

  const handleApplyVariation = useCallback(
    (variation: SpinVariation) => {
      if (variation.source === 'spintax') {
        setSequenceIndex(Math.max(variation.index - 1, 0));
      }
      updateActiveArticle((prev) => ({
        ...prev,
        processedHtml: variation.html,
        hasProcessedOutput: true,
        title: variation.source === 'ai' ? variation.title : prev.title,
      }));
      setIsShowingProcessed(true);
      setPreviewRefreshKey((k) => k + 1);
      showBanner('success', `Loaded Variation #${variation.index} into preview (original preserved).`);
    },
    [showBanner, updateActiveArticle]
  );

  // Handlers: Translation
  const runTranslation = useCallback(
    async (selectionOnly: boolean) => {
      if (!effectiveLanguage || effectiveLanguage === "Don't Translate") {
        showBanner('info', 'Select a target language before clicking Translate.');
        return;
      }

      const selectedSnippet = selectionOnly ? editorRef.current?.getSelectionText() || '' : '';
      if (selectionOnly && !selectedSnippet.trim()) {
        showBanner('info', 'Highlight a paragraph or text block in the HTML editor first.');
        return;
      }

      setIsTranslating(true);
      const res = await requestTranslation({
        title: activeArticle.title,
        html: activeArticle.originalHtml,
        targetLanguage: effectiveLanguage,
        translateAnchors,
        translateTitle: !selectionOnly,
        selectedText: selectionOnly ? selectedSnippet : undefined,
      });
      setIsTranslating(false);

      if (!res.ok || !res.data) {
        setBottomTab('translation');
        setBottomOpen(true);
        showBanner('error', res.error || 'Translation request failed.');
        return;
      }

      const result: TranslationResult = {
        targetLanguage: res.data.targetLanguage,
        originalTitle: activeArticle.title,
        translatedTitle: res.data.title,
        originalHtml: selectionOnly ? selectedSnippet : activeArticle.originalHtml,
        translatedHtml: res.data.html,
        translatedAnchors: translateAnchors,
        isSelection: selectionOnly,
        timestamp: new Date().toISOString(),
      };

      updateActiveArticle((prev) => ({ ...prev, lastTranslation: result }));
      setBottomTab('translation');
      setBottomOpen(true);
      showBanner('success', `Translated to ${res.data.targetLanguage}. Review comparison below.`);
    },
    [
      activeArticle.originalHtml,
      activeArticle.title,
      effectiveLanguage,
      showBanner,
      translateAnchors,
      updateActiveArticle,
    ]
  );

  const handleApplyTranslation = useCallback(
    (result: TranslationResult) => {
      appendSnapshot(`Before applying ${result.targetLanguage} translation`);
      updateActiveArticle((prev) => ({
        ...prev,
        title: result.isSelection ? prev.title : result.translatedTitle,
        processedHtml: result.isSelection
          ? prev.originalHtml.replace(result.originalHtml, result.translatedHtml)
          : result.translatedHtml,
        hasProcessedOutput: true,
      }));
      setIsShowingProcessed(true);
      setPreviewRefreshKey((k) => k + 1);
      showBanner('success', `Applied ${result.targetLanguage} translation to Processed output.`);
    },
    [appendSnapshot, showBanner, updateActiveArticle]
  );

  // Handlers: Multi-Article Management
  const handleAddArticle = useCallback(() => {
    const fresh = createNewArticle(articles.length + 1);
    setArticles((prev) => [...prev, fresh]);
    setActiveArticleId(fresh.id);
    setIsShowingProcessed(false);
    setManualPreviewSnapshot(null);
    setDrawerOpen(false);
    showBanner('success', `Created "${fresh.name}".`);
  }, [articles.length, showBanner]);

  const handleDuplicateArticle = useCallback(
    (id: string) => {
      const target = articles.find((a) => a.id === id);
      if (!target) return;
      const copy: Article = {
        ...structuredClone(target),
        id: `article-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${target.name} (Copy)`,
        updatedAt: new Date().toISOString(),
      };
      setArticles((prev) => [...prev, copy]);
      setActiveArticleId(copy.id);
      showBanner('success', `Duplicated "${target.name}".`);
    },
    [articles, showBanner]
  );

  const handleDeleteArticle = useCallback(
    (id: string) => {
      const target = articles.find((a) => a.id === id);
      if (!target) return;
      setConfirmState({
        open: true,
        title: `Delete "${target.name}"?`,
        description:
          'This will permanently remove the article, its target URL profiles, and saved version history from local storage.',
        confirmLabel: 'Delete Article',
        danger: true,
        onConfirm: () => {
          setArticles((prev) => {
            const remaining = prev.filter((a) => a.id !== id);
            if (remaining.length === 0) {
              const replacement = createNewArticle(1);
              setActiveArticleId(replacement.id);
              return [replacement];
            }
            if (activeArticleId === id) {
              setActiveArticleId(remaining[0].id);
            }
            return remaining;
          });
          setConfirmState(null);
          showBanner('info', `Deleted "${target.name}".`);
        },
      });
    },
    [activeArticleId, articles, showBanner]
  );

  const handleRenameArticle = useCallback((id: string, name: string) => {
    setArticles((prev) =>
      prev.map((a) => (a.id === id ? { ...a, name, updatedAt: new Date().toISOString() } : a))
    );
  }, []);

  const handleRestoreVersion = useCallback(
    (version: ArticleVersion) => {
      updateActiveArticle((prev) => ({
        ...prev,
        title: version.title,
        originalHtml: version.originalHtml,
        processedHtml: version.processedHtml,
        hasProcessedOutput: Boolean(version.processedHtml),
      }));
      setIsShowingProcessed(false);
      setPreviewRefreshKey((k) => k + 1);
      setDrawerOpen(false);
      showBanner('success', `Restored snapshot "${version.label}".`);
    },
    [showBanner, updateActiveArticle]
  );

  const handleImportHtmlFile = useCallback(
    (filename: string, content: string) => {
      const titleMatch = content.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const bodyMatch = content.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      const importedTitle = titleMatch ? titleMatch[1].trim() : filename.replace(/\.(html?|txt)$/i, '');
      const importedBody = bodyMatch ? bodyMatch[1].trim() : content;

      const fresh = createNewArticle(articles.length + 1);
      fresh.name = filename.replace(/\.(html?|txt)$/i, '');
      fresh.title = importedTitle;
      fresh.defaultTitle = importedTitle;
      fresh.originalHtml = importedBody;
      fresh.versions = [
        {
          id: `ver-${Date.now()}`,
          timestamp: new Date().toISOString(),
          label: `Imported from ${filename}`,
          title: importedTitle,
          originalHtml: importedBody,
          processedHtml: '',
        },
      ];
      setArticles((prev) => [...prev, fresh]);
      setActiveArticleId(fresh.id);
      setIsShowingProcessed(false);
      setDrawerOpen(false);
      showBanner('success', `Imported "${filename}".`);
    },
    [articles.length, showBanner]
  );

  const handleExportArticleHtml = useCallback(
    (article: Article) => {
      const resolved = resolveHtmlForArticle(
        article.processedHtml || article.originalHtml,
        article
      );
      handleDownloadHtml(
        `${sanitizeFilename(article.name)}.html`,
        article.title || article.name,
        resolved.html
      );
    },
    [handleDownloadHtml, resolveHtmlForArticle]
  );

  const handleJumpToBottomTab = (tab: BottomTab) => {
    setBottomTab(tab);
    setBottomOpen(true);
    setTimeout(() => {
      bottomSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const errorCount = validationIssues.filter((i) => i.severity === 'error').length;

  return (
    <div className="min-h-screen flex flex-col bg-[#0b1120] text-[#e2e8f0]">
      {/* Top Navigation Bar — clean 3-zone contract */}
      <header className="sticky top-0 z-30 h-14 px-4 lg:px-6 flex items-center justify-between gap-8 bg-[#0e1526]/95 backdrop-blur border-b border-[#1e293b]">
        <a
          href="#top"
          className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
        >
          Article Preview &amp; Link Manager
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
          <button
            type="button"
            onClick={() => handleJumpToBottomTab('links')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Link Manager
          </button>
          <button
            type="button"
            onClick={() => handleJumpToBottomTab('validation')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Validation
          </button>
          <button
            type="button"
            onClick={() => handleJumpToBottomTab('spintax')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Spintax
          </button>
          <button
            type="button"
            onClick={() => handleJumpToBottomTab('translation')}
            className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Translation
          </button>
        </nav>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Articles ({articles.length})</span>
        </button>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1 w-full max-w-[1600px] mx-auto px-4 lg:px-6 py-4 space-y-3.5">
        {/* Inline feedback banner */}
        {banner && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border text-xs ${
              banner.type === 'error'
                ? 'bg-red-950/40 border-red-700/60 text-red-200'
                : banner.type === 'success'
                  ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-200'
                  : 'bg-[#131c2e] border-[#2d3d56] text-slate-200'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {banner.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              ) : (
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${
                    banner.type === 'success' ? 'text-emerald-400' : 'text-blue-400'
                  }`}
                />
              )}
              <span className="leading-snug">{banner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Dismiss message"
              className="text-slate-400 hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* TOP SECTION: Article Title + Translation & Spinning Controls */}
        <section className="bg-[#111827] border border-[#1e293b] rounded-xl p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="article-title-input" className="text-xs font-semibold text-slate-300">
                  Article Title
                </label>
                <span className="text-xs text-slate-400 truncate max-w-[260px]">
                  {activeArticle.name}
                </span>
              </div>
              <input
                id="article-title-input"
                type="text"
                value={activeArticle.title}
                onChange={(e) =>
                  updateActiveArticle((prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder="Article Title"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0e1526] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-lg font-semibold text-slate-100 placeholder:text-slate-500"
              />
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label
                  htmlFor="article-slug-input"
                  className="text-[11px] font-semibold text-slate-400 whitespace-nowrap shrink-0"
                >
                  H1 Slug
                </label>
                <div className="flex-1 min-w-[200px] flex items-center bg-[#0e1526] border border-[#1e293b] focus-within:border-[#3b82f6] rounded-lg px-2.5 py-1">
                  <span className="font-mono text-xs text-slate-500 select-none mr-0.5">/</span>
                  <input
                    id="article-slug-input"
                    type="text"
                    value={activeArticle.customSlug ?? ''}
                    onChange={(e) =>
                      updateActiveArticle((prev) => ({ ...prev, customSlug: e.target.value }))
                    }
                    placeholder={autoSlug || 'article-url-slug'}
                    className="w-full bg-transparent font-mono text-xs text-blue-300 placeholder:text-blue-300/75 focus:outline-none"
                  />
                </div>
                {activeArticle.customSlug?.trim() && (
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveArticle((prev) => ({ ...prev, customSlug: '' }))
                    }
                    className="px-2 py-1 rounded-md bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] text-[11px] text-slate-300 transition-colors whitespace-nowrap shrink-0"
                  >
                    Auto from H1
                  </button>
                )}
                <button
                  type="button"
                  disabled={!activeSlug}
                  onClick={() => void handleCopyText(activeSlug, 'H1 slug')}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] disabled:opacity-40 text-[11px] font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy Slug</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-2 lg:pt-5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  updateActiveArticle((prev) => ({
                    ...prev,
                    title: prev.defaultTitle || prev.name,
                  }))
                }
                title="Insert default title value"
                className="px-3 py-2.5 rounded-lg bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                Default Title Value
              </button>

              <label className="flex flex-col gap-1">
                <span className="sr-only">Translation Language</span>
                <select
                  value={targetLanguage}
                  onChange={(e) => setTargetLanguage(e.target.value)}
                  className="px-3 py-2.5 rounded-lg bg-[#0e1526] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                  <option value="Other">Other language...</option>
                </select>
              </label>

              {targetLanguage === 'Other' && (
                <input
                  type="text"
                  value={customLanguage}
                  onChange={(e) => setCustomLanguage(e.target.value)}
                  placeholder="Enter language"
                  className="w-36 px-3 py-2.5 rounded-lg bg-[#0e1526] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                />
              )}

              <label className="flex flex-col gap-1">
                <span className="sr-only">Spinning Option</span>
                <select
                  value={spinMode}
                  onChange={(e) => setSpinMode(e.target.value as SpinMode)}
                  className="px-3 py-2.5 rounded-lg bg-[#0e1526] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                >
                  <option value="spin-both">Spin Title &amp; Body</option>
                  <option value="spin">Spin Title</option>
                  <option value="variations">Generate Variations</option>
                  <option value="none">Don&apos;t Spin</option>
                </select>
              </label>

              {spinMode !== 'none' && (
                <label className="flex flex-col gap-1">
                  <span className="sr-only">Spintax Order</span>
                  <select
                    value={spintaxOrder}
                    onChange={(e) => {
                      const next = e.target.value as SpintaxOrder;
                      setSpintaxOrder(next);
                      setSequenceIndex(0);
                      setIsShowingProcessed(false);
                      setManualPreviewSnapshot(null);
                      setPreviewRefreshKey((k) => k + 1);
                    }}
                    className="px-3 py-2.5 rounded-lg bg-[#0e1526] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                  >
                    <option value="sequence">In Sequence</option>
                    <option value="random">Random</option>
                  </select>
                </label>
              )}
            </div>
          </div>

          {/* SECOND SECTION: Article Processing Controls */}
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#1e293b]">
            <button
              type="button"
              disabled={isTranslating}
              onClick={() => void runTranslation(false)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] disabled:opacity-50 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{isTranslating ? 'Translating...' : 'Translate'}</span>
            </button>

            <button
              type="button"
              disabled={isSpinning}
              onClick={() => void handleSpinAction()}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] disabled:opacity-50 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>{isSpinning ? 'Spinning...' : 'Spin'}</span>
            </button>

            <button
              type="button"
              onClick={handleUpdatePreview}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1d4ed8] hover:bg-[#2563eb] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Update Preview</span>
            </button>

            <div className="hidden sm:block h-5 w-px bg-[#1e293b] mx-1" aria-hidden="true" />

            <button
              type="button"
              onClick={handleClearContent}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#162138] hover:bg-red-950/50 border border-[#2d3d56] hover:border-red-700/60 text-xs font-medium text-slate-200 hover:text-red-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Content</span>
            </button>

            <button
              type="button"
              onClick={handleRestoreOriginal}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore Original</span>
            </button>

            <button
              type="button"
              onClick={() =>
                void handleCopyText(
                  buildPreviewSourceHtml(
                    previewDisplayTitle,
                    sanitizeArticleHtml(previewHtml, settings.allowEmbedIframes)
                  ),
                  'Preview HTML'
                )
              }
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy HTML</span>
            </button>

            <button
              type="button"
              onClick={() =>
                void handleCopyText(extractPlainText(resolvedSource.html), 'Preview text')
              }
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <ClipboardCopy className="w-3.5 h-3.5" />
              <span>Copy Preview Text</span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleDownloadHtml(
                  `${sanitizeFilename(activeArticle.name)}.html`,
                  previewTitle,
                  resolvedSource.html
                )
              }
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download HTML</span>
            </button>
          </div>
        </section>

        {/* THIRD SECTION: Shortcode Buttons */}
        <ShortcodeBar
          shortcodes={settings.shortcodeConfigs}
          onInsert={handleInsertShortcode}
          onUpdateToken={handleUpdateShortcodeToken}
          onResetTokens={handleResetShortcodes}
        />

        {/* BULK URLS & BULK KEYWORDS */}
        <BulkUrlsPanel
          value={bulkLinks}
          onChange={handleBulkLinksChange}
          open={bulkPanelOpen}
          onToggleOpen={() => setBulkPanelOpen((prev) => !prev)}
          onImportToProfiles={handleImportBulkToProfiles}
          onShufflePlacement={handleShufflePlacement}
          onClear={handleClearBulkLists}
        />

        {/* MAIN WORKSPACE: Two-column HTML Editor + Live Article Preview */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          <HtmlCodeEditor
            ref={editorRef}
            value={editorValue}
            onChange={handleEditorChange}
            issues={validationIssues}
            stats={stats}
            isShowingProcessed={isShowingProcessed}
            onToggleViewSource={setIsShowingProcessed}
            hasProcessedOutput={activeArticle.hasProcessedOutput}
          />

          <LivePreviewPanel
            title={previewDisplayTitle}
            slug={activeSlug}
            html={previewHtml}
            viewport={viewport}
            onViewportChange={setViewport}
            refreshKey={previewRefreshKey}
            onRefresh={handleUpdatePreview}
            allowEmbedIframes={settings.allowEmbedIframes}
            replacedShortcodes={previewReplacedCount}
            bulkAssignedCount={bulkBatch.entries.length > 0 ? bulkBatch.entries.length : targetBatch.entries.length}
            bulkCurrentBatch={bulkBatch.entries.length > 0 ? bulkBatch.currentBatch : targetBatch.currentBatch}
            bulkTotalBatches={bulkBatch.entries.length > 0 ? bulkBatch.totalBatches : targetBatch.totalBatches}
            onPrevBulkBatch={() => {
              if (bulkBatch.entries.length > 0) {
                handleBulkLinksChange({
                  ...bulkLinks,
                  batchIndex:
                    (bulkBatch.currentBatch - 1 + bulkBatch.totalBatches) % bulkBatch.totalBatches,
                });
              } else {
                updateActiveArticle((prev) => ({
                  ...prev,
                  targetLinkSettings: {
                    ...(prev.targetLinkSettings ?? DEFAULT_TARGET_LINK_SETTINGS),
                    batchIndex:
                      (targetBatch.currentBatch - 1 + targetBatch.totalBatches) %
                      targetBatch.totalBatches,
                  },
                }));
              }
            }}
            onNextBulkBatch={() => {
              if (bulkBatch.entries.length > 0) {
                handleBulkLinksChange({
                  ...bulkLinks,
                  batchIndex: (bulkBatch.currentBatch + 1) % bulkBatch.totalBatches,
                });
              } else {
                updateActiveArticle((prev) => ({
                  ...prev,
                  targetLinkSettings: {
                    ...(prev.targetLinkSettings ?? DEFAULT_TARGET_LINK_SETTINGS),
                    batchIndex: (targetBatch.currentBatch + 1) % targetBatch.totalBatches,
                  },
                }));
              }
            }}
            spintaxOrder={spintaxOrder}
            sequenceIndex={sequenceIndex}
            sequenceTotal={sequenceTotal}
            onPrevSequence={() => handleStepSequence(-1)}
            onNextSequence={() => handleStepSequence(1)}
            onCopySource={(sourceCode) => void handleCopyText(sourceCode, 'Preview source code')}
            onCopySlug={(slugText) => void handleCopyText(slugText, 'H1 slug')}
            onCopyNotify={(label) => showBanner('success', `${label} copied to clipboard.`)}
          />
        </section>

        {/* BOTTOM SECTION: Collapsible tabbed workspace */}
        <section
          ref={bottomSectionRef}
          className="bg-[#111827] border border-[#1e293b] rounded-xl overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#131c2e] border-b border-[#1e293b]">
            <div className="flex flex-wrap items-center gap-1" role="tablist">
              {(
                [
                  { id: 'links', label: `Target URLs (${activeArticle.targetUrls.length})` },
                  {
                    id: 'validation',
                    label:
                      errorCount > 0
                        ? `Validation (${validationIssues.length} · ${errorCount} err)`
                        : `Stats & Validation (${validationIssues.length})`,
                  },
                  { id: 'spintax', label: `Spintax & Variations (${activeArticle.variations.length})` },
                  { id: 'translation', label: 'Translation' },
                  { id: 'settings', label: 'Advanced Settings' },
                ] as Array<{ id: BottomTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={bottomTab === tab.id}
                  onClick={() => {
                    setBottomTab(tab.id);
                    setBottomOpen(true);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    bottomTab === tab.id && bottomOpen
                      ? 'bg-[#2563eb] text-white'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-[#1e293b]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setBottomOpen((prev) => !prev)}
              aria-label={bottomOpen ? 'Collapse bottom panel' : 'Expand bottom panel'}
              className="flex items-center gap-1 px-2 py-1 rounded-md text-xs text-slate-400 hover:text-white hover:bg-[#1e293b] transition-colors"
            >
              <span>{bottomOpen ? 'Collapse' : 'Expand'}</span>
              {bottomOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {bottomOpen && (
            <div className="p-4">
              {bottomTab === 'links' && (
                <TargetUrlManager
                  entries={activeArticle.targetUrls}
                  articleHtml={editorValue}
                  detectedLinks={detectedLinks}
                  siteBaseDomain={activeArticle.siteBaseDomain}
                  placementMode={bulkLinks.placementMode ?? 'random'}
                  targetLinkSettings={targetLinkSettings}
                  targetBatch={targetBatch}
                  onTargetLinkSettingsChange={(patch) => {
                    updateActiveArticle((prev) => ({
                      ...prev,
                      targetLinkSettings: {
                        ...(prev.targetLinkSettings ?? DEFAULT_TARGET_LINK_SETTINGS),
                        ...patch,
                      },
                    }));
                    setManualPreviewSnapshot(null);
                    setPreviewRefreshKey((k) => k + 1);
                  }}
                  onApplyRelToAll={(rel: RelOption) => {
                    updateActiveArticle((prev) => ({
                      ...prev,
                      targetLinkSettings: {
                        ...(prev.targetLinkSettings ?? DEFAULT_TARGET_LINK_SETTINGS),
                        defaultRel: rel,
                      },
                      targetUrls: prev.targetUrls.map((u) => ({ ...u, rel })),
                    }));
                    setManualPreviewSnapshot(null);
                    setPreviewRefreshKey((k) => k + 1);
                    showBanner('success', `Applied rel="${rel}" to all target URL profiles.`);
                  }}
                  onPlacementModeChange={(mode) =>
                    handleBulkLinksChange({ ...bulkLinks, placementMode: mode })
                  }
                  onShufflePlacement={handleShufflePlacement}
                  onSiteBaseDomainChange={(domain) =>
                    updateActiveArticle((prev) => ({ ...prev, siteBaseDomain: domain }))
                  }
                  onChange={(nextUrls: TargetUrlEntry[]) => {
                    updateActiveArticle((prev) => ({ ...prev, targetUrls: nextUrls }));
                    setManualPreviewSnapshot(null);
                  }}
                  onJumpToLine={handleJumpToLine}
                />
              )}

              {bottomTab === 'validation' && (
                <QualityValidationPanel
                  stats={stats}
                  issues={validationIssues}
                  onJumpToLine={handleJumpToLine}
                />
              )}

              {bottomTab === 'spintax' && (
                <VariationsPanel
                  originalTitle={activeArticle.title}
                  originalHtml={activeArticle.originalHtml}
                  variations={activeArticle.variations}
                  variationCount={variationCount}
                  spintaxOrder={spintaxOrder}
                  onSpintaxOrderChange={(order) => {
                    setSpintaxOrder(order);
                    setSequenceIndex(0);
                  }}
                  onVariationCountChange={setVariationCount}
                  onGenerateSpintaxVariations={handleGenerateSpintaxVariations}
                  onGenerateAiVariations={() => void handleGenerateAiVariations()}
                  onDownloadAllZip={() => void handleDownloadAllZip()}
                  onApplyVariation={handleApplyVariation}
                  onCopyText={(txt, lbl) => void handleCopyText(txt, lbl)}
                  onDownloadHtml={handleDownloadHtml}
                  isBusy={isSpinning}
                  aiConfigured={aiStatus.aiConfigured}
                />
              )}

              {bottomTab === 'translation' && (
                <TranslationPanel
                  translation={activeArticle.lastTranslation}
                  targetLanguage={effectiveLanguage}
                  translateAnchors={translateAnchors}
                  onTranslateAnchorsChange={setTranslateAnchors}
                  onTranslateFull={() => void runTranslation(false)}
                  onTranslateSelection={() => void runTranslation(true)}
                  onApplyTranslation={handleApplyTranslation}
                  onCopyText={(txt, lbl) => void handleCopyText(txt, lbl)}
                  aiConfigured={aiStatus.aiConfigured}
                  isBusy={isTranslating}
                />
              )}

              {bottomTab === 'settings' && (
                <div className="space-y-4 max-w-2xl">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      Workspace &amp; Preview Settings
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Control preview sanitization, auto-refresh behavior, and local snapshots.
                    </p>
                  </div>

                  <div className="space-y-3 divide-y divide-[#1e293b]">
                    <label className="flex items-start justify-between gap-4 pt-2">
                      <div>
                        <div className="text-xs font-medium text-slate-200">
                          Auto-update live preview while typing
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Turn off for extremely large HTML files to update only when clicking Update Preview.
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={settings.autoUpdatePreview}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            autoUpdatePreview: e.target.checked,
                          }))
                        }
                        className="mt-1 accent-[#2563eb]"
                      />
                    </label>

                    <label className="flex items-start justify-between gap-4 pt-3">
                      <div>
                        <div className="text-xs font-medium text-slate-200">
                          Allow HTTPS iframe embeds in preview
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Renders video and embed shortcodes inside a restricted nested sandbox. Scripts remain disabled at the preview frame level.
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={settings.allowEmbedIframes}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            allowEmbedIframes: e.target.checked,
                          }))
                        }
                        className="mt-1 accent-[#2563eb]"
                      />
                    </label>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
                      <div>
                        <div className="text-xs font-medium text-slate-200">
                          Default Title Value
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Stored title restored when clicking Default Title Value.
                        </div>
                      </div>
                      <input
                        type="text"
                        value={activeArticle.defaultTitle}
                        onChange={(e) =>
                          updateActiveArticle((prev) => ({
                            ...prev,
                            defaultTitle: e.target.value,
                          }))
                        }
                        className="w-full sm:w-80 px-3 py-1.5 rounded-lg bg-[#0e1526] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          appendSnapshot('Manual snapshot');
                          showBanner('success', 'Version snapshot saved locally.');
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] text-xs font-medium text-slate-200"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Save Version Snapshot</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDrawerOpen(true)}
                        className="px-3 py-1.5 rounded-lg bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] text-xs font-medium text-slate-200"
                      >
                        Open Articles &amp; History
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      {/* Multi-Article & Version History Drawer */}
      <ArticleManagerDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        articles={articles}
        activeArticleId={activeArticle.id}
        onSelectArticle={(id) => {
          setActiveArticleId(id);
          setIsShowingProcessed(false);
          setManualPreviewSnapshot(null);
          setDrawerOpen(false);
        }}
        onAddArticle={handleAddArticle}
        onDuplicateArticle={handleDuplicateArticle}
        onDeleteArticle={handleDeleteArticle}
        onRenameArticle={handleRenameArticle}
        onSaveVersionSnapshot={() => {
          appendSnapshot('Manual snapshot');
          showBanner('success', 'Snapshot saved.');
        }}
        onRestoreVersion={handleRestoreVersion}
        onImportHtmlFile={handleImportHtmlFile}
        onExportArticleHtml={handleExportArticleHtml}
      />

      {/* Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(confirmState?.open)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        danger={confirmState?.danger}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
