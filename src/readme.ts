const MIN_WORDS = 6;
const MAX_CHARACTERS = 240;

// shortcut: 先頭の 5 万文字だけを読む。下の正規表現は、崩れた入力だと長さの 2 乗の時間がかかる。その先の文も使いたくなったら、Markdown パーサーに替える。
const MAX_MARKDOWN_CHARACTERS = 50_000;

const SENTENCE_SEGMENTER = new Intl.Segmenter('en', { granularity: 'sentence' });

const COMPLETE_SENTENCE = /^[A-Z].*[.!?]$/;
const NON_LATIN_LETTER = /[^\p{Script=Latin}\P{L}]/u;

// 他人が書いた文や Claude の応答に制御文字や書字方向の指定が残ると、端末の表示を書き換えられてしまう。
const CONTROL_CHARACTERS = /[\p{Cc}\p{Cf}]/gu;

export const toPlainLine = (text: string): string => text.replace(/\s+/g, ' ').replace(CONTROL_CHARACTERS, '').trim();

const isUsable = (sentence: string): boolean =>
  COMPLETE_SENTENCE.test(sentence) &&
  sentence.split(' ').length >= MIN_WORDS &&
  sentence.length <= MAX_CHARACTERS &&
  !NON_LATIN_LETTER.test(sentence);

const FRONT_MATTER = /^---\n[\s\S]*?\n---\n/;
const CODE_FENCE = /^[ \t>]*(`{3,}|~{3,})[\s\S]*?^[ \t>]*\1.*$/gm;
const HTML_COMMENT = /<!--[\s\S]*?-->/g;
const HTML_NON_PROSE = /<(pre|table|svg|script|style)\b[\s\S]*?<\/\1>/gi;
const HTML_BLOCK_TAG = /<\/?(p|div|br|li|h\d|td|tr|summary|details)\b[^>]*>/gi;
const HTML_INLINE_TAG = /<[^>\n]+>/g;
const IMAGE = /!\[[^\]]*\](\([^)]*\)|\[[^\]]*\])/g;
const LINK = /\[([^\]]*)\](\([^)]*\)|\[[^\]]*\])/g;
const BARE_URL = /https?:\/\/\S+/g;
const ALERT_LABEL = /\[!\w+\]/g;
const HEADING_OR_LINK_DEFINITION = /^[ \t]*(#|\[[^\]]+\]:).*$/gm;
const LIST_MARKER = /^[ \t]*([-*+]|\d+[.)])\s+/gm;
const QUOTE_MARKER = /^[ \t]*>\s?/gm;
const TABLE_DIVIDER = /\|/g;
const EMPHASIS_OR_CODE_MARK = /\*+|`+|~~/g;

const toBlocks = (markdown: string): string[] =>
  markdown
    .slice(0, MAX_MARKDOWN_CHARACTERS)
    .replace(/\r/g, '')
    .replace(FRONT_MATTER, '')
    .replace(CODE_FENCE, '\n\n')
    .replace(HTML_COMMENT, '')
    .replace(HTML_NON_PROSE, '\n\n')
    .replace(HTML_BLOCK_TAG, '\n\n')
    .replace(HTML_INLINE_TAG, '')
    .replace(IMAGE, '')
    .replace(LINK, '$1')
    .replace(BARE_URL, '')
    .replace(ALERT_LABEL, '\n\n')
    .replace(HEADING_OR_LINK_DEFINITION, '\n')
    .replace(LIST_MARKER, '\n\n')
    .replace(QUOTE_MARKER, '')
    .replace(TABLE_DIVIDER, '\n\n')
    .replace(EMPHASIS_OR_CODE_MARK, '')
    .split(/\n\s*\n/);

export const toSentences = (markdown: string): string[] =>
  toBlocks(markdown)
    .flatMap((block) => [...SENTENCE_SEGMENTER.segment(toPlainLine(block))].map(({ segment }) => segment.trim()))
    .filter(isUsable);
