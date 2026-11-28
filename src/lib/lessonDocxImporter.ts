/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import JSZip from 'jszip';

export const MAX_LESSON_DOCX_BYTES = 5 * 1024 * 1024; // 5 MB

export interface DocxFileValidationResult {
  valid: boolean;
  error?: string;
}

export interface ImportedDocxLessonResult {
  html: string;
  detectedPassage: string | null;
  paragraphCount: number;
  numberedListCount: number;
  bulletListCount: number;
  skippedImages: number;
  skippedTables: number;
  skippedHeaders: number;
  skippedFooters: number;
}

type AlignType = 'left' | 'center' | 'right' | 'justify';

interface NumberingLevelDef {
  numFmt: string;
  start: number;
  lvlText: string;
}

interface NumberingNumDef {
  abstractNumId: string;
  overrides: Map<number, { startOverride?: number; lvlDef?: NumberingLevelDef }>;
}

interface StyleInfo {
  basedOn?: string;
  numId?: string;
  ilvl?: number;
  align?: AlignType;
  firstLineIndent?: boolean;
}

interface ResolvedStyleInfo {
  numId?: string;
  ilvl?: number;
  align?: AlignType;
  firstLineIndent?: boolean;
}

interface ParsedParagraphBlock {
  kind: 'paragraph' | 'blank' | 'list';
  innerHtml: string;
  plainText: string;
  align?: AlignType;
  firstLineIndent?: boolean;
  manualListPrefix?: boolean;
  // List fields
  numId?: string;
  ilvl?: number;
  listTag?: 'ol' | 'ul';
  listType?: '1' | 'a' | 'A' | 'i' | 'I';
  listNumber?: number;
}

interface HtmlListNode {
  tag: 'ol' | 'ul';
  type?: '1' | 'a' | 'A' | 'i' | 'I';
  start: number;
  numId: string;
  ilvl: number;
  items: HtmlListItem[];
}

interface HtmlListItem {
  innerHtml: string;
  align?: AlignType;
  children: HtmlListNode[];
}

export function validateLessonDocxFile(file: File): DocxFileValidationResult {
  const fileName = (file.name || '').trim();
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.doc')) {
    return {
      valid: false,
      error: 'Please save the file as .docx and try again.'
    };
  }

  if (!lower.endsWith('.docx')) {
    return {
      valid: false,
      error: 'Only Word (.docx) files are supported. Please select a .docx file and try again.'
    };
  }

  if (file.size === 0) {
    return {
      valid: false,
      error: 'This file is empty. Please choose a valid .docx lesson file.'
    };
  }

  if (file.size > MAX_LESSON_DOCX_BYTES) {
    return {
      valid: false,
      error: 'This file is larger than 5 MB. Please upload a .docx file up to 5 MB.'
    };
  }

  return { valid: true };
}

function localName(node: Node | null | undefined): string {
  if (!node) return '';
  if (node.nodeType === Node.ELEMENT_NODE) {
    const el = node as Element;
    return el.localName || el.nodeName.split(':').pop() || '';
  }
  return '';
}

function getWAttr(el: Element | null | undefined, attrLocal: string): string | null {
  if (!el) return null;
  return (
    el.getAttribute(`w:${attrLocal}`) ??
    el.getAttribute(attrLocal) ??
    null
  );
}

function findDirectChild(parent: Element, targetLocal: string): Element | null {
  for (let i = 0; i < parent.childNodes.length; i++) {
    const child = parent.childNodes[i];
    if (child.nodeType === Node.ELEMENT_NODE && localName(child) === targetLocal) {
      return child as Element;
    }
  }
  return null;
}

function findDirectChildren(parent: Element, targetLocal: string): Element[] {
  const result: Element[] = [];
  for (let i = 0; i < parent.childNodes.length; i++) {
    const child = parent.childNodes[i];
    if (child.nodeType === Node.ELEMENT_NODE && localName(child) === targetLocal) {
      result.push(child as Element);
    }
  }
  return result;
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function mapWordAlign(jcVal: string | null): AlignType | undefined {
  if (!jcVal) return undefined;
  const v = jcVal.trim().toLowerCase();
  if (v === 'center') return 'center';
  if (v === 'right' || v === 'end') return 'right';
  if (v === 'left' || v === 'start') return 'left';
  if (v === 'both' || v === 'distribute') return 'justify';
  return undefined;
}

function parseLvlElement(lvlEl: Element): NumberingLevelDef {
  const numFmtEl = findDirectChild(lvlEl, 'numFmt');
  const startEl = findDirectChild(lvlEl, 'start');
  const lvlTextEl = findDirectChild(lvlEl, 'lvlText');

  const rawFmt = (getWAttr(numFmtEl, 'val') || 'decimal').trim();
  const rawStart = parseInt(getWAttr(startEl, 'val') || '1', 10);
  const start = Number.isNaN(rawStart) ? 1 : Math.max(1, rawStart);
  const lvlText = getWAttr(lvlTextEl, 'val') || '';

  return {
    numFmt: rawFmt,
    start,
    lvlText
  };
}

function parseNumberingXml(xmlStr: string): {
  abstractNums: Map<string, Map<number, NumberingLevelDef>>;
  nums: Map<string, NumberingNumDef>;
} {
  const abstractNums = new Map<string, Map<number, NumberingLevelDef>>();
  const nums = new Map<string, NumberingNumDef>();

  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlStr, 'application/xml');
  if (doc.getElementsByTagName('parsererror')[0]) {
    return { abstractNums, nums };
  }

  const root = doc.documentElement;
  if (!root) return { abstractNums, nums };

  for (const absEl of findDirectChildren(root, 'abstractNum')) {
    const absId = getWAttr(absEl, 'abstractNumId');
    if (!absId) continue;

    const lvls = new Map<number, NumberingLevelDef>();
    for (const lvlEl of findDirectChildren(absEl, 'lvl')) {
      const ilvlStr = getWAttr(lvlEl, 'ilvl') || '0';
      const ilvl = parseInt(ilvlStr, 10);
      if (!Number.isNaN(ilvl)) {
        lvls.set(ilvl, parseLvlElement(lvlEl));
      }
    }
    abstractNums.set(absId, lvls);
  }

  for (const numEl of findDirectChildren(root, 'num')) {
    const numId = getWAttr(numEl, 'numId');
    if (!numId) continue;

    const absRefEl = findDirectChild(numEl, 'abstractNumId');
    const abstractNumId = getWAttr(absRefEl, 'val') || '';
    const overrides = new Map<number, { startOverride?: number; lvlDef?: NumberingLevelDef }>();

    for (const ovEl of findDirectChildren(numEl, 'lvlOverride')) {
      const ilvlStr = getWAttr(ovEl, 'ilvl') || '0';
      const ilvl = parseInt(ilvlStr, 10);
      if (Number.isNaN(ilvl)) continue;

      const startOvEl = findDirectChild(ovEl, 'startOverride');
      const rawStartOv = startOvEl ? parseInt(getWAttr(startOvEl, 'val') || '', 10) : NaN;
      const lvlEl = findDirectChild(ovEl, 'lvl');

      overrides.set(ilvl, {
        startOverride: Number.isNaN(rawStartOv) ? undefined : Math.max(1, rawStartOv),
        lvlDef: lvlEl ? parseLvlElement(lvlEl) : undefined
      });
    }

    nums.set(numId, { abstractNumId, overrides });
  }

  return { abstractNums, nums };
}

function parseStylesXml(xmlStr: string): Map<string, StyleInfo> {
  const styles = new Map<string, StyleInfo>();
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlStr, 'application/xml');
  if (doc.getElementsByTagName('parsererror')[0] || !doc.documentElement) {
    return styles;
  }

  for (const styleEl of findDirectChildren(doc.documentElement, 'style')) {
    const type = getWAttr(styleEl, 'type');
    const styleId = getWAttr(styleEl, 'styleId');
    if (!styleId || (type && type !== 'paragraph')) continue;

    const basedOnEl = findDirectChild(styleEl, 'basedOn');
    const basedOn = getWAttr(basedOnEl, 'val') || undefined;

    const pPrEl = findDirectChild(styleEl, 'pPr');
    let numId: string | undefined;
    let ilvl: number | undefined;
    let align: AlignType | undefined;
    let firstLineIndent: boolean | undefined;

    if (pPrEl) {
      const numPrEl = findDirectChild(pPrEl, 'numPr');
      if (numPrEl) {
        const numIdEl = findDirectChild(numPrEl, 'numId');
        const ilvlEl = findDirectChild(numPrEl, 'ilvl');
        const nVal = getWAttr(numIdEl, 'val');
        if (nVal) numId = nVal;
        const iVal = getWAttr(ilvlEl, 'val');
        if (iVal !== null) {
          const parsedIlvl = parseInt(iVal, 10);
          if (!Number.isNaN(parsedIlvl)) ilvl = parsedIlvl;
        }
      }

      // Only preserve non-Normal style explicit alignment so default Normal doesn't override Lesson Maker alignment
      if (styleId.toLowerCase() !== 'normal') {
        const jcEl = findDirectChild(pPrEl, 'jc');
        align = mapWordAlign(getWAttr(jcEl, 'val'));
      }

      const indEl = findDirectChild(pPrEl, 'ind');
      if (indEl) {
        const firstLine = parseInt(getWAttr(indEl, 'firstLine') || '0', 10);
        if (!Number.isNaN(firstLine) && firstLine > 0) {
          firstLineIndent = true;
        }
      }
    }

    styles.set(styleId, { basedOn, numId, ilvl, align, firstLineIndent });
  }

  return styles;
}

function resolveStyle(styles: Map<string, StyleInfo>, styleId: string | null): ResolvedStyleInfo {
  if (!styleId) return {};
  const chain: StyleInfo[] = [];
  const visited = new Set<string>();
  let currId: string | undefined = styleId;

  while (currId && !visited.has(currId) && chain.length < 12) {
    visited.add(currId);
    const info = styles.get(currId);
    if (!info) break;
    chain.unshift(info);
    currId = info.basedOn;
  }

  const resolved: ResolvedStyleInfo = {};
  for (const s of chain) {
    if (s.numId !== undefined) resolved.numId = s.numId;
    if (s.ilvl !== undefined) resolved.ilvl = s.ilvl;
    if (s.align !== undefined) resolved.align = s.align;
    if (s.firstLineIndent !== undefined) resolved.firstLineIndent = s.firstLineIndent;
  }
  return resolved;
}

function mapNumFmtToListKind(numFmt: string, lvlText: string): {
  isList: boolean;
  tag: 'ol' | 'ul';
  type?: '1' | 'a' | 'A' | 'i' | 'I';
} {
  const fmt = (numFmt || '').trim();
  if (fmt === 'none') {
    return { isList: false, tag: 'ul' };
  }
  if (fmt === 'bullet') {
    return { isList: true, tag: 'ul' };
  }
  if (fmt === 'lowerLetter') {
    return { isList: true, tag: 'ol', type: 'a' };
  }
  if (fmt === 'upperLetter') {
    return { isList: true, tag: 'ol', type: 'A' };
  }
  if (fmt === 'lowerRoman') {
    return { isList: true, tag: 'ol', type: 'i' };
  }
  if (fmt === 'upperRoman') {
    return { isList: true, tag: 'ol', type: 'I' };
  }
  if (fmt === 'decimal' || fmt === 'decimalZero') {
    return { isList: true, tag: 'ol', type: '1' };
  }
  // Fallback: if lvlText has no % placeholder and uses a bullet glyph, treat as bullet list
  if (lvlText && !/%\d/.test(lvlText)) {
    return { isList: true, tag: 'ul' };
  }
  return { isList: true, tag: 'ol', type: '1' };
}

function isWordBoolOn(el: Element | null): boolean {
  if (!el) return false;
  const val = getWAttr(el, 'val');
  if (val === null) return true;
  const lower = val.trim().toLowerCase();
  return lower !== '0' && lower !== 'false' && lower !== 'off';
}

function isWordUnderlineOn(el: Element | null): boolean {
  if (!el) return false;
  const val = getWAttr(el, 'val');
  if (val === null) return true;
  const lower = val.trim().toLowerCase();
  return lower !== 'none' && lower !== '0' && lower !== 'false';
}

function hasHeaderOrFooterContent(xmlStr: string): boolean {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlStr, 'application/xml');
  if (doc.getElementsByTagName('parsererror')[0] || !doc.documentElement) {
    return false;
  }
  const textEls = doc.getElementsByTagNameNS('*', 't');
  for (let i = 0; i < textEls.length; i++) {
    if ((textEls[i].textContent || '').trim().length > 0) {
      return true;
    }
  }
  if (
    doc.getElementsByTagNameNS('*', 'drawing').length > 0 ||
    doc.getElementsByTagNameNS('*', 'pict').length > 0 ||
    doc.getElementsByTagNameNS('*', 'tbl').length > 0
  ) {
    return true;
  }
  return false;
}

const BIBLE_BOOKS_PATTERN = [
  'Genesis', 'Gen',
  'Exodus', 'Exod', 'Ex',
  'Leviticus', 'Lev',
  'Numbers', 'Num',
  'Deuteronomy', 'Deut', 'Dt',
  'Joshua', 'Josh',
  'Judges', 'Judg', 'Jdg',
  'Ruth',
  '1\\s*Samuel', '2\\s*Samuel', '1\\s*Sam', '2\\s*Sam', '1\\s*Sa', '2\\s*Sa',
  '1\\s*Kings', '2\\s*Kings', '1\\s*Kgs', '2\\s*Kgs', '1\\s*Ki', '2\\s*Ki',
  '1\\s*Chronicles', '2\\s*Chronicles', '1\\s*Chron', '2\\s*Chron', '1\\s*Chr', '2\\s*Chr',
  'Ezra',
  'Nehemiah', 'Neh',
  'Esther', 'Esth', 'Est',
  'Job',
  'Psalms', 'Psalm', 'Psa', 'Ps',
  'Proverbs', 'Prov', 'Pro', 'Pr',
  'Ecclesiastes', 'Eccl', 'Ecc',
  'Song\\s+of\\s+Solomon', 'Song\\s+of\\s+Songs', 'Song', 'SOS',
  'Isaiah', 'Isa',
  'Jeremiah', 'Jer',
  'Lamentations', 'Lam',
  'Ezekiel', 'Ezek', 'Eze',
  'Daniel', 'Dan',
  'Hosea', 'Hos',
  'Joel',
  'Amos',
  'Obadiah', 'Obad', 'Ob',
  'Jonah', 'Jon',
  'Micah', 'Mic',
  'Nahum', 'Nah',
  'Habakkuk', 'Hab',
  'Zephaniah', 'Zeph', 'Zep',
  'Haggai', 'Hag',
  'Zechariah', 'Zech', 'Zec',
  'Malachi', 'Mal',
  'Matthew', 'Matt', 'Mat', 'Mt',
  'Mark', 'Mk',
  'Luke', 'Lk',
  'John', 'Jn',
  'Acts',
  'Romans', 'Rom', 'Ro',
  '1\\s*Corinthians', '2\\s*Corinthians', '1\\s*Cor', '2\\s*Cor', '1\\s*Co', '2\\s*Co',
  'Galatians', 'Gal',
  'Ephesians', 'Eph',
  'Philippians', 'Phil', 'Php',
  'Colossians', 'Col',
  '1\\s*Thessalonians', '2\\s*Thessalonians', '1\\s*Thess', '2\\s*Thess', '1\\s*Th', '2\\s*Th',
  '1\\s*Timothy', '2\\s*Timothy', '1\\s*Tim', '2\\s*Tim', '1\\s*Ti', '2\\s*Ti',
  'Titus', 'Tit',
  'Philemon', 'Phlm', 'Phm',
  'Hebrews', 'Heb',
  'James', 'Jas',
  '1\\s*Peter', '2\\s*Peter', '1\\s*Pet', '2\\s*Pet', '1\\s*Pe', '2\\s*Pe', '1\\s*Pt', '2\\s*Pt',
  '1\\s*John', '2\\s*John', '3\\s*John', '1\\s*Jn', '2\\s*Jn', '3\\s*Jn',
  'Jude',
  'Revelation', 'Rev', 'Re'
].join('|');

const PASSAGE_LINE_REGEX = new RegExp(
  `^(?:(?:Passage|Scripture(?:\\s+Reading)?|Text)\\s*:\\s*)?((?:${BIBLE_BOOKS_PATTERN})\\.?\\s+\\d{1,3}(?::\\d{1,3}(?:\\s*[-–—]\\s*(?:\\d{1,3}:)?\\d{1,3})?)?(?:\\s*[,;]\\s*(?:\\d{1,3}(?::\\d{1,3})?(?:\\s*[-–—]\\s*(?:\\d{1,3}:)?\\d{1,3})?))*)$`,
  'i'
);

export function detectBiblePassageReference(rawLine: string): string | null {
  const cleaned = (rawLine || '')
    .replace(/\u00a0/g, ' ')
    .trim()
    .replace(/^[(["'“‘]+|[)\]"'”’]+$/g, '')
    .trim();

  if (!cleaned || cleaned.length > 80) return null;

  const match = PASSAGE_LINE_REGEX.exec(cleaned);
  if (!match || !match[1]) return null;

  return match[1].replace(/\s+/g, ' ').trim();
}

const HAND_TYPED_LIST_PREFIX_REGEX = /^\s*(?:[0-9]+[.)]|[a-zA-Z][.)]|•|\*|-)\s+\S/;

/**
 * Parses a Word (.docx) lesson entirely in the browser using JSZip + XML DOMParser.
 */
export async function importDocxLesson(file: File): Promise<ImportedDocxLessonResult> {
  const validation = validateLessonDocxFile(file);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid .docx file.');
  }

  let zip: JSZip;
  try {
    const arrayBuffer = await file.arrayBuffer();
    zip = await JSZip.loadAsync(arrayBuffer);
  } catch {
    throw new Error('Could not open this file. Please make sure it is a valid Word (.docx) document.');
  }

  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('This file is not a valid Word (.docx) document (missing word/document.xml).');
  }

  const docXmlStr = await docFile.async('text');
  const parser = new DOMParser();
  const doc = parser.parseFromString(docXmlStr, 'application/xml');
  if (doc.getElementsByTagName('parsererror')[0]) {
    throw new Error('Could not read the document XML inside this .docx file.');
  }

  const bodyEl = findDirectChild(doc.documentElement, 'body');
  if (!bodyEl) {
    throw new Error('This .docx file does not contain a readable document body.');
  }

  // Parse numbering definitions if present
  let abstractNums = new Map<string, Map<number, NumberingLevelDef>>();
  let nums = new Map<string, NumberingNumDef>();
  const numberingFile = zip.file('word/numbering.xml');
  if (numberingFile) {
    const numberingXmlStr = await numberingFile.async('text');
    const parsedNum = parseNumberingXml(numberingXmlStr);
    abstractNums = parsedNum.abstractNums;
    nums = parsedNum.nums;
  }

  // Parse paragraph styles if present (only for numbering/alignment/firstLine indent)
  let styles = new Map<string, StyleInfo>();
  const stylesFile = zip.file('word/styles.xml');
  if (stylesFile) {
    const stylesXmlStr = await stylesFile.async('text');
    styles = parseStylesXml(stylesXmlStr);
  }

  // Count non-empty headers & footers skipped
  let skippedHeaders = 0;
  let skippedFooters = 0;
  const zipEntryNames = Object.keys(zip.files);
  for (const entryName of zipEntryNames) {
    if (/^word\/header\d*\.xml$/i.test(entryName)) {
      const f = zip.file(entryName);
      if (f) {
        const xml = await f.async('text');
        if (hasHeaderOrFooterContent(xml)) skippedHeaders++;
      }
    } else if (/^word\/footer\d*\.xml$/i.test(entryName)) {
      const f = zip.file(entryName);
      if (f) {
        const xml = await f.async('text');
        if (hasHeaderOrFooterContent(xml)) skippedFooters++;
      }
    }
  }

  let skippedImages = 0;
  let skippedTables = 0;

  // Track counters per (numId -> ilvl -> nextNumber)
  const listCounters = new Map<string, Map<number, number>>();
  const parsedBlocks: ParsedParagraphBlock[] = [];

  function processRunElement(
    runEl: Element,
    state: {
      isList: boolean;
      hasVisibleOrBreak: boolean;
      firstLineIndentFromTab: boolean;
      parts: string[];
      plainParts: string[];
    }
  ) {
    const rPrEl = findDirectChild(runEl, 'rPr');
    const bold = isWordBoolOn(rPrEl ? findDirectChild(rPrEl, 'b') : null);
    const italic = isWordBoolOn(rPrEl ? findDirectChild(rPrEl, 'i') : null);
    const underline = isWordUnderlineOn(rPrEl ? findDirectChild(rPrEl, 'u') : null);

    const wrapInline = (escapedHtml: string): string => {
      if (!escapedHtml) return '';
      let res = escapedHtml;
      if (underline) res = `<u>${res}</u>`;
      if (italic) res = `<em>${res}</em>`;
      if (bold) res = `<strong>${res}</strong>`;
      return res;
    };

    for (let i = 0; i < runEl.childNodes.length; i++) {
      const child = runEl.childNodes[i];
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const el = child as Element;
      const name = localName(el);

      if (name === 'rPr') continue;

      if (name === 'drawing' || name === 'pict' || name === 'object') {
        skippedImages++;
        continue;
      }

      if (name === 't' || name === 'delText') {
        if (name === 'delText') continue;
        const text = el.textContent || '';
        if (text) {
          if (text.trim().length > 0) {
            state.hasVisibleOrBreak = true;
          }
          state.plainParts.push(text);
          state.parts.push(wrapInline(escapeHtmlText(text)));
        }
        continue;
      }

      if (name === 'br' || name === 'cr') {
        const brType = (getWAttr(el, 'type') || '').toLowerCase();
        if (brType === 'page' || brType === 'column') {
          // Drop page/column break settings
          continue;
        }
        state.hasVisibleOrBreak = true;
        state.plainParts.push('\n');
        state.parts.push('<br>');
        continue;
      }

      if (name === 'tab') {
        if (!state.isList && !state.hasVisibleOrBreak && state.plainParts.join('').trim() === '') {
          state.firstLineIndentFromTab = true;
        } else {
          state.plainParts.push(' ');
          state.parts.push(' ');
        }
        continue;
      }

      if (name === 'noBreakHyphen') {
        state.hasVisibleOrBreak = true;
        state.plainParts.push('-');
        state.parts.push(wrapInline('-'));
        continue;
      }
    }
  }

  function processParagraphInlineContainer(
    container: Element,
    state: {
      isList: boolean;
      hasVisibleOrBreak: boolean;
      firstLineIndentFromTab: boolean;
      parts: string[];
      plainParts: string[];
    }
  ) {
    for (let i = 0; i < container.childNodes.length; i++) {
      const child = container.childNodes[i];
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const el = child as Element;
      const name = localName(el);

      if (name === 'r') {
        processRunElement(el, state);
      } else if (name === 'hyperlink' || name === 'ins' || name === 'smartTag' || name === 'fldSimple') {
        processParagraphInlineContainer(el, state);
      } else if (name === 'sdt') {
        const sdtContent = findDirectChild(el, 'sdtContent');
        if (sdtContent) processParagraphInlineContainer(sdtContent, state);
      }
      // Skip pPr, del, moveFrom, bookmarkStart, bookmarkEnd, proofErr, etc.
    }
  }

  function processParagraph(pEl: Element) {
    const pPrEl = findDirectChild(pEl, 'pPr');
    const pStyleEl = pPrEl ? findDirectChild(pPrEl, 'pStyle') : null;
    const styleId = getWAttr(pStyleEl, 'val');
    const styleInfo = resolveStyle(styles, styleId);

    // Alignment
    const jcEl = pPrEl ? findDirectChild(pPrEl, 'jc') : null;
    const align = mapWordAlign(getWAttr(jcEl, 'val')) ?? styleInfo.align;

    // Numbering
    const numPrEl = pPrEl ? findDirectChild(pPrEl, 'numPr') : null;
    const numIdEl = numPrEl ? findDirectChild(numPrEl, 'numId') : null;
    const ilvlEl = numPrEl ? findDirectChild(numPrEl, 'ilvl') : null;

    const rawNumId = getWAttr(numIdEl, 'val') ?? styleInfo.numId;
    const rawIlvlStr = getWAttr(ilvlEl, 'val');
    const rawIlvl = rawIlvlStr !== null ? parseInt(rawIlvlStr, 10) : (styleInfo.ilvl ?? 0);
    const actualIlvl = Number.isNaN(rawIlvl) ? 0 : Math.max(0, rawIlvl);
    const clampedIlvl = Math.min(2, actualIlvl);

    let isRealList = false;
    let listTag: 'ol' | 'ul' = 'ol';
    let listType: '1' | 'a' | 'A' | 'i' | 'I' | undefined;
    let listNumber = 1;

    if (rawNumId && rawNumId !== '0' && nums.has(rawNumId)) {
      const numDef = nums.get(rawNumId)!;
      const absLevels = abstractNums.get(numDef.abstractNumId);
      const override = numDef.overrides.get(actualIlvl) || numDef.overrides.get(clampedIlvl);
      const absLvl = absLevels?.get(actualIlvl) || absLevels?.get(clampedIlvl) || absLevels?.get(0);
      const lvlDef = override?.lvlDef || absLvl;

      const fmt = lvlDef?.numFmt || 'decimal';
      const lvlText = lvlDef?.lvlText || '';
      const mapped = mapNumFmtToListKind(fmt, lvlText);

      if (mapped.isList) {
        isRealList = true;
        listTag = mapped.tag;
        listType = mapped.type;
        const startVal = override?.startOverride ?? lvlDef?.start ?? 1;

        let counters = listCounters.get(rawNumId);
        if (!counters) {
          counters = new Map<number, number>();
          listCounters.set(rawNumId, counters);
        }
        // Reset any deeper sub-levels when a parent level advances
        for (const existingLvl of Array.from(counters.keys())) {
          if (existingLvl > clampedIlvl) {
            counters.delete(existingLvl);
          }
        }
        listNumber = counters.has(clampedIlvl) ? counters.get(clampedIlvl)! : startVal;
        counters.set(clampedIlvl, listNumber + 1);
      }
    }

    // First-line indentation (for non-list paragraphs)
    let firstLineIndent = false;
    if (!isRealList) {
      const indEl = pPrEl ? findDirectChild(pPrEl, 'ind') : null;
      const firstLineVal = indEl ? parseInt(getWAttr(indEl, 'firstLine') || '0', 10) : 0;
      if ((!Number.isNaN(firstLineVal) && firstLineVal > 0) || styleInfo.firstLineIndent) {
        firstLineIndent = true;
      }
    }

    const prevSkippedImages = skippedImages;
    const runState = {
      isList: isRealList,
      hasVisibleOrBreak: false,
      firstLineIndentFromTab: false,
      parts: [] as string[],
      plainParts: [] as string[]
    };

    processParagraphInlineContainer(pEl, runState);

    if (runState.firstLineIndentFromTab && !isRealList) {
      firstLineIndent = true;
    }

    const innerHtml = runState.parts.join('').replace(/^(<br>)+|(<br>)+$/g, '').trim();
    const plainText = runState.plainParts.join('').replace(/\u00a0/g, ' ').trim();
    const onlySkippedImage = skippedImages > prevSkippedImages && !plainText && !innerHtml;

    if (onlySkippedImage) {
      return;
    }

    if (!plainText && !innerHtml) {
      if (!isRealList) {
        parsedBlocks.push({
          kind: 'blank',
          innerHtml: '',
          plainText: ''
        });
      }
      return;
    }

    if (isRealList && rawNumId) {
      parsedBlocks.push({
        kind: 'list',
        innerHtml,
        plainText,
        align,
        numId: rawNumId,
        ilvl: clampedIlvl,
        listTag,
        listType,
        listNumber
      });
      return;
    }

    const manualListPrefix = HAND_TYPED_LIST_PREFIX_REGEX.test(plainText);

    parsedBlocks.push({
      kind: 'paragraph',
      innerHtml,
      plainText,
      align,
      firstLineIndent,
      manualListPrefix
    });
  }

  function processBodyChildren(container: Element) {
    for (let i = 0; i < container.childNodes.length; i++) {
      const child = container.childNodes[i];
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const el = child as Element;
      const name = localName(el);

      if (name === 'p') {
        processParagraph(el);
      } else if (name === 'tbl') {
        skippedTables++;
      } else if (name === 'sdt') {
        const sdtContent = findDirectChild(el, 'sdtContent');
        if (sdtContent) processBodyChildren(sdtContent);
      }
    }
  }

  processBodyChildren(bodyEl);

  // Remove leading and trailing blank blocks
  while (parsedBlocks.length > 0 && parsedBlocks[0].kind === 'blank') {
    parsedBlocks.shift();
  }
  while (parsedBlocks.length > 0 && parsedBlocks[parsedBlocks.length - 1].kind === 'blank') {
    parsedBlocks.pop();
  }

  // Step 3: Check if the first non-empty line is a Bible passage reference
  let detectedPassage: string | null = null;
  if (parsedBlocks.length > 0 && parsedBlocks[0].kind === 'paragraph') {
    const firstBlock = parsedBlocks[0];
    const brIdx = firstBlock.innerHtml.toLowerCase().indexOf('<br>');
    const firstLinePlain = (firstBlock.plainText.split('\n')[0] || '').trim();
    const candidate = detectBiblePassageReference(firstLinePlain);

    if (candidate) {
      detectedPassage = candidate;
      if (brIdx !== -1) {
        const restHtml = firstBlock.innerHtml.slice(brIdx + 4).replace(/^(<br>)+/i, '').trim();
        const restPlain = firstBlock.plainText.split('\n').slice(1).join('\n').trim();
        if (restPlain) {
          firstBlock.innerHtml = restHtml;
          firstBlock.plainText = restPlain;
        } else {
          parsedBlocks.shift();
        }
      } else {
        parsedBlocks.shift();
      }
      // Trim any leading blank spacing block right after the extracted passage line
      while (parsedBlocks.length > 0 && (parsedBlocks[0] as ParsedParagraphBlock).kind === 'blank') {
        parsedBlocks.shift();
      }
    }
  }

  // Build clean structured HTML (grouping lists with nested levels up to 3, restarts & start values)
  const htmlSegments: string[] = [];
  let listStack: HtmlListNode[] = [];
  let paragraphCount = 0;
  let numberedListCount = 0;
  let bulletListCount = 0;

  function serializeListNode(node: HtmlListNode): string {
    const attrs: string[] = [];
    if (node.tag === 'ol') {
      if (node.type && node.type !== '1') {
        attrs.push(`type="${node.type}"`);
      }
      if (node.start > 1) {
        attrs.push(`start="${node.start}"`);
      }
    }
    const attrStr = attrs.length > 0 ? ' ' + attrs.join(' ') : '';
    const itemsHtml = node.items
      .map((item) => {
        const liAttr = item.align ? ` style="text-align: ${item.align};" data-docx-align="${item.align}"` : '';
        const childrenHtml = item.children.map(serializeListNode).join('');
        return `<li${liAttr}>${item.innerHtml}${childrenHtml}</li>`;
      })
      .join('');
    return `<${node.tag}${attrStr}>${itemsHtml}</${node.tag}>`;
  }

  function flushListStack() {
    if (listStack.length === 0) return;
    const rootList = listStack[0];
    if (rootList.tag === 'ol') numberedListCount++;
    else bulletListCount++;
    htmlSegments.push(serializeListNode(rootList));
    listStack = [];
  }

  for (const block of parsedBlocks) {
    if (block.kind === 'blank') {
      flushListStack();
      htmlSegments.push('<p><br></p>');
      continue;
    }

    if (block.kind === 'paragraph') {
      flushListStack();
      paragraphCount++;
      const attrs: string[] = [];
      const stylesList: string[] = [];
      const classes: string[] = [];

      if (block.align) {
        stylesList.push(`text-align: ${block.align};`);
        attrs.push(`data-docx-align="${block.align}"`);
      }
      if (block.firstLineIndent) {
        classes.push('indent');
        attrs.push('data-indent="true"');
        stylesList.push('text-indent: 1.5em;');
      }
      if (block.manualListPrefix) {
        attrs.push('data-manual-list="true"');
      }
      if (classes.length > 0) {
        attrs.unshift(`class="${classes.join(' ')}"`);
      }
      if (stylesList.length > 0) {
        attrs.push(`style="${stylesList.join(' ')}"`);
      }

      const attrStr = attrs.length > 0 ? ' ' + attrs.join(' ') : '';
      htmlSegments.push(`<p${attrStr}>${block.innerHtml}</p>`);
      continue;
    }

    // List item block
    paragraphCount++;
    const numId = block.numId!;
    const ilvl = block.ilvl ?? 0;
    const tag = block.listTag || 'ol';
    const type = block.listType;
    const start = block.listNumber || 1;

    // Separate list (different numId) restarts cleanly
    if (listStack.length > 0 && listStack[0].numId !== numId) {
      flushListStack();
    }

    // Pop down to target level
    while (listStack.length > 0 && listStack[listStack.length - 1].ilvl > ilvl) {
      listStack.pop();
    }

    // If same level changed tag/type (e.g. bullet vs decimal override), flush/split
    if (
      listStack.length > 0 &&
      listStack[listStack.length - 1].ilvl === ilvl &&
      (listStack[listStack.length - 1].tag !== tag || listStack[listStack.length - 1].type !== type)
    ) {
      if (listStack.length === 1) {
        flushListStack();
      } else {
        listStack.pop();
      }
    }

    const newItem: HtmlListItem = {
      innerHtml: block.innerHtml,
      align: block.align,
      children: []
    };

    if (listStack.length === 0) {
      const rootNode: HtmlListNode = {
        tag,
        type,
        start,
        numId,
        ilvl,
        items: [newItem]
      };
      listStack.push(rootNode);
    } else {
      const top = listStack[listStack.length - 1];
      if (top.ilvl === ilvl) {
        top.items.push(newItem);
      } else {
        // Deeper level -> attach nested list inside the last item of `top`
        const childNode: HtmlListNode = {
          tag,
          type,
          start,
          numId,
          ilvl,
          items: [newItem]
        };
        if (top.items.length > 0) {
          top.items[top.items.length - 1].children.push(childNode);
        } else {
          top.items.push(newItem);
        }
        listStack.push(childNode);
      }
    }
  }

  flushListStack();

  return {
    html: htmlSegments.join('') || '<p></p>',
    detectedPassage,
    paragraphCount,
    numberedListCount,
    bulletListCount,
    skippedImages,
    skippedTables,
    skippedHeaders,
    skippedFooters
  };
}
