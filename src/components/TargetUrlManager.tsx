import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Plus,
  Shuffle,
  Trash2,
} from 'lucide-react';
import type {
  AnchorPlacementMode,
  DetectedLink,
  LinkType,
  RelOption,
  TargetBehavior,
  TargetUrlEntry,
} from '../types';

interface TargetUrlManagerProps {
  entries: TargetUrlEntry[];
  detectedLinks: DetectedLink[];
  siteBaseDomain: string;
  placementMode: AnchorPlacementMode;
  onPlacementModeChange: (mode: AnchorPlacementMode) => void;
  onShufflePlacement: () => void;
  onSiteBaseDomainChange: (domain: string) => void;
  onChange: (entries: TargetUrlEntry[]) => void;
  onJumpToLine: (line: number) => void;
}

function createEmptyEntry(): TargetUrlEntry {
  return {
    id: `url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    url: '',
    primaryAnchor: '',
    genericAnchor: 'read more',
    brandedAnchor: '',
    partialAnchor: '',
    plainUrl: '',
    additionalKeywords: '',
    mediaUrl: '',
    linkType: 'contextual',
    rel: 'dofollow',
    target: '_blank',
  };
}

export const TargetUrlManager: React.FC<TargetUrlManagerProps> = ({
  entries,
  detectedLinks,
  siteBaseDomain,
  placementMode,
  onPlacementModeChange,
  onShufflePlacement,
  onSiteBaseDomainChange,
  onChange,
  onJumpToLine,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(entries[0]?.id ?? null);

  const handleAdd = () => {
    const fresh = createEmptyEntry();
    onChange([...entries, fresh]);
    setExpandedId(fresh.id);
  };

  const handleUpdate = (id: string, patch: Partial<TargetUrlEntry>) => {
    onChange(entries.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
  };

  const handleRemove = (id: string) => {
    onChange(entries.filter((entry) => entry.id !== id));
    if (expandedId === id) setExpandedId(null);
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= entries.length) return;
    const copy = [...entries];
    const [item] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, item);
    onChange(copy);
  };

  const handleImportDetected = (link: DetectedLink) => {
    if (!link.href || link.isInvalid) return;
    if (entries.some((e) => e.url.trim().toLowerCase() === link.href.toLowerCase())) return;
    const relVal: RelOption = link.rel.includes('sponsored')
      ? 'sponsored'
      : link.rel.includes('ugc')
        ? 'ugc'
        : link.rel.includes('nofollow')
          ? 'nofollow'
          : 'dofollow';
    const imported: TargetUrlEntry = {
      id: `url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      url: link.href,
      primaryAnchor: link.anchorText,
      genericAnchor: 'learn more',
      brandedAnchor: '',
      partialAnchor: link.anchorText,
      plainUrl: link.href,
      additionalKeywords: '',
      mediaUrl: '',
      linkType: 'contextual',
      rel: relVal,
      target: link.target === '_blank' ? '_blank' : '_self',
    };
    onChange([...entries, imported]);
    setExpandedId(imported.id);
  };

  return (
    <div className="space-y-5">
      {/* Header & Base Domain */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            Target URL &amp; Anchor Profiles ({entries.length})
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Shortcodes cycle through entries in order, so multiple links distribute across target URLs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-slate-400">
            <span className="whitespace-nowrap">Placement:</span>
            <select
              value={placementMode}
              onChange={(e) => onPlacementModeChange(e.target.value as AnchorPlacementMode)}
              className="px-2.5 py-1.5 rounded-lg bg-[#0e1526] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
            >
              <option value="random">Random in article</option>
              <option value="bottom">End of article</option>
            </select>
          </label>
          <button
            type="button"
            disabled={entries.filter((e) => e.url.trim()).length === 0}
            onClick={onShufflePlacement}
            title="Shuffle random anchor positions in preview"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#162138] hover:bg-[#1f3154] border border-[#2d3d56] disabled:opacity-40 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Shuffle</span>
          </button>
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <span className="whitespace-nowrap">Internal domain:</span>
            <input
              type="text"
              value={siteBaseDomain}
              onChange={(e) => onSiteBaseDomainChange(e.target.value)}
              placeholder="yourdomain.com"
              className="w-36 px-2.5 py-1.5 rounded-lg bg-[#0e1526] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
            />
          </label>
          <button
            type="button"
            onClick={handleAdd}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Target URL</span>
          </button>
        </div>
      </div>

      {/* URL Entries */}
      {entries.length === 0 ? (
        <div className="p-6 text-center bg-[#0e1526] border border-dashed border-[#2d3d56] rounded-xl">
          <p className="text-sm text-slate-300 font-medium">No target URLs configured yet</p>
          <p className="text-xs text-slate-400 mt-1">
            Add one or more URLs with anchor variations to automatically replace shortcodes like [primary] and [branded].
          </p>
          <button
            type="button"
            onClick={handleAdd}
            className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] text-xs font-medium text-white transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add First URL</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {entries.map((entry, idx) => {
            const isExpanded = expandedId === entry.id;
            return (
              <div
                key={entry.id}
                className="bg-[#0e1526] border border-[#1e293b] rounded-xl overflow-hidden"
              >
                {/* Row summary */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#131c2e]">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                    className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                  >
                    <span className="font-mono text-xs text-slate-400 tabular-nums w-5 shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-100 truncate">
                        {entry.url || 'Untitled Target URL'}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        Primary: {entry.primaryAnchor || '—'} · {entry.rel} ·{' '}
                        {entry.target === '_blank' ? 'New tab' : 'Same tab'}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMove(idx, -1)}
                      title="Move up"
                      className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#1e293b] disabled:opacity-30 transition-colors"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === entries.length - 1}
                      onClick={() => handleMove(idx, 1)}
                      title="Move down"
                      className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#1e293b] disabled:opacity-30 transition-colors"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(entry.id)}
                      title="Remove URL entry"
                      className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-[#1e293b] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                      title={isExpanded ? 'Collapse' : 'Edit details'}
                      className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#1e293b] transition-colors"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Full edit grid */}
                {isExpanded && (
                  <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 border-t border-[#1e293b]">
                    <label className="flex flex-col gap-1 md:col-span-2">
                      <span className="text-[11px] font-medium text-slate-400">Target URL</span>
                      <input
                        type="url"
                        value={entry.url}
                        onChange={(e) => handleUpdate(entry.id, { url: e.target.value })}
                        placeholder="https://example.com/landing-page"
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100 font-mono"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-400">Plain URL Display</span>
                      <input
                        type="text"
                        value={entry.plainUrl}
                        onChange={(e) => handleUpdate(entry.id, { plainUrl: e.target.value })}
                        placeholder="Defaults to Target URL"
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100 font-mono"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-400">Primary Anchor</span>
                      <input
                        type="text"
                        value={entry.primaryAnchor}
                        onChange={(e) => handleUpdate(entry.id, { primaryAnchor: e.target.value })}
                        placeholder="e.g. technical SEO services"
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-400">Generic Anchor</span>
                      <input
                        type="text"
                        value={entry.genericAnchor}
                        onChange={(e) => handleUpdate(entry.id, { genericAnchor: e.target.value })}
                        placeholder="e.g. read more, click here"
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-400">Branded Anchor</span>
                      <input
                        type="text"
                        value={entry.brandedAnchor}
                        onChange={(e) => handleUpdate(entry.id, { brandedAnchor: e.target.value })}
                        placeholder="e.g. Acme Digital"
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-400">Partial-Match Anchor</span>
                      <input
                        type="text"
                        value={entry.partialAnchor}
                        onChange={(e) => handleUpdate(entry.id, { partialAnchor: e.target.value })}
                        placeholder="e.g. proven SEO checklist"
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                      />
                    </label>

                    <label className="flex flex-col gap-1 md:col-span-2">
                      <span className="text-[11px] font-medium text-slate-400">
                        Additional Keywords (comma-separated for [any_keyword])
                      </span>
                      <input
                        type="text"
                        value={entry.additionalKeywords}
                        onChange={(e) => handleUpdate(entry.id, { additionalKeywords: e.target.value })}
                        placeholder="crawl audit, site speed, schema guide"
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-400">
                        Media / Embed URL (for [image], [video], [embed])
                      </span>
                      <input
                        type="url"
                        value={entry.mediaUrl}
                        onChange={(e) => handleUpdate(entry.id, { mediaUrl: e.target.value })}
                        placeholder="https://... (image, mp4, or YouTube)"
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100 font-mono"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-400">Link Type</span>
                      <select
                        value={entry.linkType}
                        onChange={(e) => handleUpdate(entry.id, { linkType: e.target.value as LinkType })}
                        className="px-3 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                      >
                        <option value="contextual">Contextual</option>
                        <option value="branded">Branded</option>
                        <option value="generic">Generic</option>
                        <option value="naked">Naked URL</option>
                        <option value="media">Media / Embed</option>
                      </select>
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-slate-400">Rel Attribute</span>
                        <select
                          value={entry.rel}
                          onChange={(e) => handleUpdate(entry.id, { rel: e.target.value as RelOption })}
                          className="px-2.5 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                        >
                          <option value="dofollow">Dofollow</option>
                          <option value="nofollow">Nofollow</option>
                          <option value="sponsored">Sponsored</option>
                          <option value="ugc">UGC</option>
                        </select>
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-slate-400">Target</span>
                        <select
                          value={entry.target}
                          onChange={(e) =>
                            handleUpdate(entry.id, { target: e.target.value as TargetBehavior })
                          }
                          className="px-2.5 py-2 rounded-lg bg-[#111827] border border-[#2d3d56] focus:border-[#3b82f6] focus:outline-none text-xs text-slate-100"
                        >
                          <option value="_blank">New Tab</option>
                          <option value="_self">Same Tab</option>
                        </select>
                      </label>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Auto-detected existing links */}
      <div className="pt-4 border-t border-[#1e293b]">
        <h4 className="text-xs font-semibold text-slate-200 mb-2">
          Existing Links Detected in Article ({detectedLinks.length})
        </h4>
        {detectedLinks.length === 0 ? (
          <p className="text-xs text-slate-500">
            No &lt;a&gt; tags detected in the current editor content.
          </p>
        ) : (
          <div className="overflow-x-auto border border-[#1e293b] rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#131c2e] text-slate-400 border-b border-[#1e293b]">
                  <th className="py-2 px-3 font-medium">Line</th>
                  <th className="py-2 px-3 font-medium">Anchor Text</th>
                  <th className="py-2 px-3 font-medium">Destination URL</th>
                  <th className="py-2 px-3 font-medium">Type</th>
                  <th className="py-2 px-3 font-medium">Rel / Target</th>
                  <th className="py-2 px-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e293b]">
                {detectedLinks.map((link) => {
                  const alreadyAdded = entries.some(
                    (e) => e.url.trim().toLowerCase() === link.href.toLowerCase()
                  );
                  return (
                    <tr key={link.id} className="hover:bg-[#131c2e]/60">
                      <td className="py-2 px-3 tabular-nums">
                        <button
                          type="button"
                          onClick={() => onJumpToLine(link.line)}
                          className="text-blue-400 hover:text-blue-300 underline font-mono"
                        >
                          L{link.line}
                        </button>
                      </td>
                      <td className="py-2 px-3 text-slate-200 max-w-[200px] truncate">
                        {link.isEmptyAnchor ? (
                          <span className="text-amber-400">Empty anchor</span>
                        ) : (
                          link.anchorText
                        )}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-300 max-w-[280px] truncate">
                        {link.isInvalid ? (
                          <span className="text-red-400">{link.href || '(missing href)'}</span>
                        ) : (
                          link.href
                        )}
                      </td>
                      <td className="py-2 px-3 text-slate-400">
                        {link.isExternal ? 'External' : 'Internal'}
                      </td>
                      <td className="py-2 px-3 text-slate-400 whitespace-nowrap">
                        {link.rel || 'dofollow'} · {link.target || '_self'}
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        {!link.isInvalid && !alreadyAdded ? (
                          <button
                            type="button"
                            onClick={() => handleImportDetected(link)}
                            className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 font-medium"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Import</span>
                          </button>
                        ) : (
                          <span className="text-slate-500">{alreadyAdded ? 'In manager' : '—'}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
