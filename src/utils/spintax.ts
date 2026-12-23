/**
 * HTML-safe nested spintax engine.
 * Only evaluates {option1|option2} tokens outside HTML tags and attributes
 * (and outside <script>/<style> blocks) so markup and attributes are never modified.
 */

import type { SpintaxOrder } from '../types';

export interface SpintaxAnalysis {
  groupCount: number;
  hasSpintax: boolean;
  estimatedVariations: number;
  unbalancedLines: number[];
  maxOptions: number;
}

function splitHtmlAndText(input: string): Array<{ type: 'tag' | 'text'; value: string }> {
  const segments: Array<{ type: 'tag' | 'text'; value: string }> = [];
  // Matches HTML comments, CDATA, or tags while handling quoted attributes containing '>'
  const tagRegex = /(<!--[\s\S]*?-->|<\/?[a-zA-Z][^"'>]*(?:"[^"]*"[^"'>]*|'[^']*'[^"'>]*)*>)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: input.slice(lastIndex, match.index) });
    }
    segments.push({ type: 'tag', value: match[0] });
    lastIndex = tagRegex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({ type: 'text', value: input.slice(lastIndex) });
  }

  return segments;
}

function isOpeningTagNamed(tag: string, name: string): boolean {
  const re = new RegExp(`^<${name}(?:\\s|>)`, 'i');
  return re.test(tag);
}

function isClosingTagNamed(tag: string, name: string): boolean {
  const re = new RegExp(`^<\\/${name}\\s*>`, 'i');
  return re.test(tag);
}

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function spinTextSegment(text: string, rng: () => number): string {
  // Resolve innermost {a|b|c} groups repeatedly to support nested spintax
  let current = text;
  const innermostRegex = /\{([^{}]*\|[^{}]*)\}/g;
  let safety = 0;

  while (innermostRegex.test(current) && safety < 50) {
    innermostRegex.lastIndex = 0;
    current = current.replace(innermostRegex, (_full, body: string) => {
      const options = body.split('|');
      const idx = Math.floor(rng() * options.length);
      return options[idx] ?? '';
    });
    safety += 1;
  }

  return current;
}

function splitTopLevelOptions(body: string): string[] {
  const options: string[] = [];
  let depth = 0;
  let start = 0;

  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      if (depth > 0) depth -= 1;
    } else if (ch === '|' && depth === 0) {
      options.push(body.slice(start, i));
      start = i + 1;
    }
  }
  options.push(body.slice(start));
  return options;
}

function spinTextSegmentInSequence(text: string, sequenceIndex: number): string {
  const safeIndex = Math.max(Math.floor(sequenceIndex) || 0, 0);
  let output = '';
  let i = 0;

  while (i < text.length) {
    if (text[i] === '{') {
      let depth = 1;
      let j = i + 1;
      while (j < text.length && depth > 0) {
        if (text[j] === '{') depth += 1;
        else if (text[j] === '}') depth -= 1;
        j += 1;
      }

      if (depth === 0) {
        const inner = text.slice(i + 1, j - 1);
        const options = splitTopLevelOptions(inner);
        if (options.length > 1) {
          const pickedIdx = safeIndex % options.length;
          const nestedIndex = Math.floor(safeIndex / options.length);
          output += spinTextSegmentInSequence(options[pickedIdx] ?? '', nestedIndex);
          i = j;
          continue;
        }
        // Not a multi-option group; preserve braces while checking inside
        output += `{${spinTextSegmentInSequence(inner, safeIndex)}}`;
        i = j;
        continue;
      }
    }

    output += text[i];
    i += 1;
  }

  return output;
}

function mapHtmlSafeText(input: string, transform: (text: string) => string): string {
  if (!input) return '';
  const segments = splitHtmlAndText(input);
  let insideRaw = false;
  let rawTagName = '';

  return segments
    .map((seg) => {
      if (seg.type === 'tag') {
        if (!insideRaw && (isOpeningTagNamed(seg.value, 'script') || isOpeningTagNamed(seg.value, 'style'))) {
          insideRaw = true;
          rawTagName = isOpeningTagNamed(seg.value, 'script') ? 'script' : 'style';
        } else if (insideRaw && isClosingTagNamed(seg.value, rawTagName)) {
          insideRaw = false;
          rawTagName = '';
        }
        return seg.value;
      }

      if (insideRaw) {
        return seg.value;
      }
      return transform(seg.value);
    })
    .join('');
}

export function spinSpintaxHtmlSafe(input: string, rng: () => number = Math.random): string {
  return mapHtmlSafeText(input, (text) => spinTextSegment(text, rng));
}

export function spinSpintaxInSequence(input: string, sequenceIndex: number): string {
  return mapHtmlSafeText(input, (text) => spinTextSegmentInSequence(text, sequenceIndex));
}

function getMaxOptionsInText(text: string): number {
  let max = 1;
  let i = 0;

  while (i < text.length) {
    if (text[i] === '{') {
      let depth = 1;
      let j = i + 1;
      while (j < text.length && depth > 0) {
        if (text[j] === '{') depth += 1;
        else if (text[j] === '}') depth -= 1;
        j += 1;
      }

      if (depth === 0) {
        const inner = text.slice(i + 1, j - 1);
        const options = splitTopLevelOptions(inner);
        if (options.length > 1) {
          let nestedMax = 1;
          for (const opt of options) {
            nestedMax = Math.max(nestedMax, getMaxOptionsInText(opt));
          }
          max = Math.max(max, options.length * nestedMax);
        } else {
          max = Math.max(max, getMaxOptionsInText(inner));
        }
        i = j;
        continue;
      }
    }
    i += 1;
  }

  return max;
}

export function getMaxGroupOptionCount(input: string): number {
  if (!input) return 1;
  const segments = splitHtmlAndText(input);
  let insideRaw = false;
  let rawTagName = '';
  let maxOptions = 1;

  for (const seg of segments) {
    if (seg.type === 'tag') {
      if (!insideRaw && (isOpeningTagNamed(seg.value, 'script') || isOpeningTagNamed(seg.value, 'style'))) {
        insideRaw = true;
        rawTagName = isOpeningTagNamed(seg.value, 'script') ? 'script' : 'style';
      } else if (insideRaw && isClosingTagNamed(seg.value, rawTagName)) {
        insideRaw = false;
        rawTagName = '';
      }
      continue;
    }
    if (!insideRaw) {
      maxOptions = Math.max(maxOptions, getMaxOptionsInText(seg.value));
    }
  }

  return maxOptions;
}

export function analyzeSpintax(input: string): SpintaxAnalysis {
  if (!input) {
    return {
      groupCount: 0,
      hasSpintax: false,
      estimatedVariations: 1,
      unbalancedLines: [],
      maxOptions: 1,
    };
  }

  const segments = splitHtmlAndText(input);
  let groupCount = 0;
  let estimatedVariations = 1;
  const unbalancedLines: number[] = [];
  let insideRaw = false;
  let rawTagName = '';

  let currentOffset = 0;
  const getLineNumber = (offset: number): number => {
    let line = 1;
    for (let i = 0; i < offset && i < input.length; i += 1) {
      if (input[i] === '\n') line += 1;
    }
    return line;
  };

  for (const seg of segments) {
    if (seg.type === 'tag') {
      if (!insideRaw && (isOpeningTagNamed(seg.value, 'script') || isOpeningTagNamed(seg.value, 'style'))) {
        insideRaw = true;
        rawTagName = isOpeningTagNamed(seg.value, 'script') ? 'script' : 'style';
      } else if (insideRaw && isClosingTagNamed(seg.value, rawTagName)) {
        insideRaw = false;
        rawTagName = '';
      }
      currentOffset += seg.value.length;
      continue;
    }

    if (insideRaw) {
      currentOffset += seg.value.length;
      continue;
    }

    // Track braces to catch unbalanced spintax without tripping on normal code tags
    let depth = 0;
    let openOffset = -1;
    const text = seg.value;

    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (ch === '{') {
        if (depth === 0) openOffset = currentOffset + i;
        depth += 1;
      } else if (ch === '}') {
        if (depth === 0) {
          const line = getLineNumber(currentOffset + i);
          if (!unbalancedLines.includes(line)) unbalancedLines.push(line);
        } else {
          depth -= 1;
        }
      }
    }

    if (depth > 0 && openOffset !== -1) {
      const line = getLineNumber(openOffset);
      if (!unbalancedLines.includes(line)) unbalancedLines.push(line);
    }

    // Count valid spintax groups containing '|'
    const groupMatches = text.match(/\{[^{}]*\|[^{}]*\}/g);
    if (groupMatches) {
      for (const m of groupMatches) {
        groupCount += 1;
        const choices = m.slice(1, -1).split('|').length;
        estimatedVariations = Math.min(estimatedVariations * Math.max(choices, 1), 1_000_000);
      }
    }

    currentOffset += seg.value.length;
  }

  return {
    groupCount,
    hasSpintax: groupCount > 0,
    estimatedVariations: groupCount > 0 ? estimatedVariations : 1,
    unbalancedLines,
    maxOptions: groupCount > 0 ? getMaxGroupOptionCount(input) : 1,
  };
}

export function generateSpintaxVariations(
  title: string,
  html: string,
  count: number,
  order: SpintaxOrder = 'sequence'
): Array<{ title: string; html: string }> {
  const safeCount = Math.min(Math.max(Math.floor(count) || 1, 1), 50);

  if (order === 'sequence') {
    const results: Array<{ title: string; html: string }> = [];
    for (let i = 0; i < safeCount; i += 1) {
      results.push({
        title: spinSpintaxInSequence(title, i),
        html: spinSpintaxInSequence(html, i),
      });
    }
    return results;
  }

  const results: Array<{ title: string; html: string }> = [];
  const seen = new Set<string>();
  const maxAttempts = safeCount * 8;

  for (let attempt = 0; attempt < maxAttempts && results.length < safeCount; attempt += 1) {
    const spunTitle = spinSpintaxHtmlSafe(title);
    const spunHtml = spinSpintaxHtmlSafe(html);
    const signature = `${spunTitle}|||${spunHtml}`;
    if (!seen.has(signature) || attempt >= maxAttempts - (safeCount - results.length)) {
      seen.add(signature);
      results.push({ title: spunTitle, html: spunHtml });
    }
  }

  return results;
}
