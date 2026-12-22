import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import { EditorState } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  placeholder as cmPlaceholder,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab, redo, undo } from '@codemirror/commands';
import { search, searchKeymap, openSearchPanel } from '@codemirror/search';
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete';
import { html } from '@codemirror/lang-html';
import { HighlightStyle, bracketMatching, syntaxHighlighting } from '@codemirror/language';
import { setDiagnostics, type Diagnostic } from '@codemirror/lint';
import { tags } from '@lezer/highlight';
import { AlignLeft, Redo2, Search, Undo2 } from 'lucide-react';
import type { ArticleStats, ValidationIssue } from '../types';
import { formatHtmlIndent } from '../utils/htmlProcessor';

export interface HtmlCodeEditorHandle {
  insertAtCursor: (text: string) => void;
  goToLine: (line: number) => void;
  getSelectionText: () => string;
  triggerUndo: () => void;
  triggerRedo: () => void;
  triggerFind: () => void;
  focus: () => void;
}

interface HtmlCodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  issues: ValidationIssue[];
  stats: ArticleStats;
  isShowingProcessed: boolean;
  onToggleViewSource: (showProcessed: boolean) => void;
  hasProcessedOutput: boolean;
}

const darkSyntaxHighlight = HighlightStyle.define([
  { tag: tags.tagName, color: '#60a5fa' },
  { tag: tags.angleBracket, color: '#64748b' },
  { tag: tags.attributeName, color: '#38bdf8' },
  { tag: tags.attributeValue, color: '#fbbf24' },
  { tag: tags.string, color: '#fbbf24' },
  { tag: tags.comment, color: '#64748b', fontStyle: 'italic' },
  { tag: tags.keyword, color: '#c084fc' },
  { tag: tags.number, color: '#34d399' },
  { tag: tags.content, color: '#e2e8f0' },
  { tag: tags.invalid, color: '#f87171' },
]);

const darkEditorTheme = EditorView.theme(
  {
    '&': {
      color: '#e2e8f0',
      backgroundColor: '#0d1424',
      height: '100%',
    },
    '.cm-content': {
      caretColor: '#60a5fa',
      padding: '12px 0',
      fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#60a5fa',
      borderLeftWidth: '2px',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'rgba(37, 99, 235, 0.35)',
    },
    '.cm-matchingBracket': {
      backgroundColor: 'rgba(56, 189, 248, 0.2)',
      outline: '1px solid rgba(56, 189, 248, 0.45)',
    },
    '.cm-searchMatch': {
      backgroundColor: 'rgba(251, 191, 36, 0.28)',
      outline: '1px solid rgba(251, 191, 36, 0.6)',
    },
    '.cm-searchMatch.cm-searchMatch-selected': {
      backgroundColor: 'rgba(37, 99, 235, 0.55)',
    },
    '.cm-line': {
      padding: '0 14px',
    },
  },
  { dark: true }
);

export const HtmlCodeEditor = forwardRef<HtmlCodeEditorHandle, HtmlCodeEditorProps>(
  function HtmlCodeEditor(
    {
      value,
      onChange,
      issues,
      stats,
      isShowingProcessed,
      onToggleViewSource,
      hasProcessedOutput,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const viewRef = useRef<EditorView | null>(null);
    const onChangeRef = useRef(onChange);
    const isExternalSyncRef = useRef(false);

    onChangeRef.current = onChange;

    useEffect(() => {
      if (!containerRef.current) return;

      const state = EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          drawSelection(),
          history(),
          bracketMatching(),
          closeBrackets(),
          autocompletion(),
          search({ top: true }),
          html(),
          syntaxHighlighting(darkSyntaxHighlight),
          darkEditorTheme,
          EditorView.lineWrapping,
          cmPlaceholder('Paste HTML, plain text, spun articles, or spintax content here...'),
          keymap.of([
            indentWithTab,
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...searchKeymap,
            ...historyKeymap,
            ...completionKeymap,
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !isExternalSyncRef.current) {
              onChangeRef.current(update.state.doc.toString());
            }
          }),
        ],
      });

      const view = new EditorView({
        state,
        parent: containerRef.current,
      });

      viewRef.current = view;

      return () => {
        view.destroy();
        viewRef.current = null;
      };
      // Initialize editor once on mount; sync external changes below.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Sync external value updates (e.g., switching articles, restore original, clear)
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const currentDoc = view.state.doc.toString();
      if (currentDoc !== value) {
        isExternalSyncRef.current = true;
        view.dispatch({
          changes: { from: 0, to: currentDoc.length, insert: value },
        });
        isExternalSyncRef.current = false;
      }
    }, [value]);

    // Sync validation diagnostics inline inside CodeMirror
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const doc = view.state.doc;
      const diagnostics: Diagnostic[] = [];

      for (const issue of issues) {
        const lineNum = Math.min(Math.max(issue.line, 1), doc.lines);
        const lineInfo = doc.line(lineNum);
        const from = lineInfo.from;
        const to = Math.max(lineInfo.to, lineInfo.from);
        diagnostics.push({
          from,
          to,
          severity: issue.severity,
          message: issue.message,
        });
      }

      view.dispatch(setDiagnostics(view.state, diagnostics));
    }, [issues, value]);

    useImperativeHandle(ref, () => ({
      insertAtCursor(text: string) {
        const view = viewRef.current;
        if (!view) return;
        const { from, to } = view.state.selection.main;
        view.dispatch({
          changes: { from, to, insert: text },
          selection: { anchor: from + text.length },
          scrollIntoView: true,
        });
        view.focus();
      },
      goToLine(line: number) {
        const view = viewRef.current;
        if (!view) return;
        const safeLine = Math.min(Math.max(line, 1), view.state.doc.lines);
        const lineInfo = view.state.doc.line(safeLine);
        view.dispatch({
          selection: { anchor: lineInfo.from, head: lineInfo.to },
          effects: EditorView.scrollIntoView(lineInfo.from, { y: 'center' }),
        });
        view.focus();
      },
      getSelectionText() {
        const view = viewRef.current;
        if (!view) return '';
        const { from, to } = view.state.selection.main;
        if (from === to) return '';
        return view.state.sliceDoc(from, to);
      },
      triggerUndo() {
        if (viewRef.current) {
          undo(viewRef.current);
          viewRef.current.focus();
        }
      },
      triggerRedo() {
        if (viewRef.current) {
          redo(viewRef.current);
          viewRef.current.focus();
        }
      },
      triggerFind() {
        if (viewRef.current) {
          openSearchPanel(viewRef.current);
        }
      },
      focus() {
        viewRef.current?.focus();
      },
    }));

    const handleFormat = () => {
      const formatted = formatHtmlIndent(value);
      if (formatted && formatted !== value) {
        onChange(formatted);
      }
    };

    return (
      <div className="flex flex-col h-full bg-[#111827] border border-[#1e293b] rounded-xl overflow-hidden">
        {/* Editor panel header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-[#131c2e] border-b border-[#1e293b]">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="text-sm font-semibold text-slate-100 whitespace-nowrap shrink-0">
              Article HTML Body
            </h2>
            {hasProcessedOutput && (
              <div className="flex items-center p-0.5 bg-[#0b1120] border border-[#1e293b] rounded-md">
                <button
                  type="button"
                  onClick={() => onToggleViewSource(false)}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    !isShowingProcessed
                      ? 'bg-[#2563eb] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Original
                </button>
                <button
                  type="button"
                  onClick={() => onToggleViewSource(true)}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    isShowingProcessed
                      ? 'bg-[#2563eb] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Processed
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => viewRef.current && undo(viewRef.current)}
              title="Undo (Ctrl/Cmd+Z)"
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-[#1e293b] transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => viewRef.current && redo(viewRef.current)}
              title="Redo (Ctrl/Cmd+Shift+Z)"
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-[#1e293b] transition-colors"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => viewRef.current && openSearchPanel(viewRef.current)}
              title="Find & Replace (Ctrl/Cmd+F)"
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-[#1e293b] transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleFormat}
              title="Auto-indent HTML"
              className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-300 hover:text-white hover:bg-[#1e293b] transition-colors whitespace-nowrap shrink-0"
            >
              <AlignLeft className="w-3.5 h-3.5" />
              <span>Format</span>
            </button>
          </div>
        </div>

        {/* CodeMirror mount */}
        <div ref={containerRef} className="cm-host flex-1 min-h-[420px] max-h-[620px] overflow-hidden" />

        {/* Subtle live counter strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-[#0e1526] border-t border-[#1e293b] text-xs text-slate-400 tabular-nums">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span>
              <strong className="text-slate-200 font-medium">{stats.words}</strong> words
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              <strong className="text-slate-200 font-medium">{stats.characters}</strong> chars
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              <strong className="text-slate-200 font-medium">{stats.paragraphs}</strong> paragraphs
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              <strong className="text-slate-200 font-medium">{stats.headings}</strong> headings
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              <strong className="text-slate-200 font-medium">{stats.hyperlinks}</strong> links
            </span>
          </div>
          {issues.length > 0 && (
            <span
              className={`font-medium whitespace-nowrap ${
                issues.some((i) => i.severity === 'error') ? 'text-red-400' : 'text-amber-400'
              }`}
            >
              {issues.filter((i) => i.severity === 'error').length} error(s),{' '}
              {issues.filter((i) => i.severity === 'warning').length} warning(s)
            </span>
          )}
        </div>
      </div>
    );
  }
);
