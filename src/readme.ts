const MIN_WORDS = 6;
const MAX_CHARACTERS = 240;

// 記法を落とす正規表現は、わざと崩した長い README だと、長さの 2 乗の時間がかかる。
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

// Markdown の構文解析はせず、出題に使える文が残る程度に記法を落とす。
const toBlocks = (markdown: string): string[] =>
  markdown
    .slice(0, MAX_MARKDOWN_CHARACTERS)
    .replace(/\r/g, '')
    // front matter
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    // コードブロック
    .replace(/^[ \t>]*(`{3,}|~{3,})[\s\S]*?^[ \t>]*\1.*$/gm, '\n\n')
    // HTML
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(pre|table|svg|script|style)\b[\s\S]*?<\/\1>/gi, '\n\n')
    .replace(/<\/?(p|div|br|li|h\d|td|tr|summary|details)\b[^>]*>/gi, '\n\n')
    .replace(/<[^>\n]+>/g, '')
    // 画像、リンク、URL
    .replace(/!\[[^\]]*\](\([^)]*\)|\[[^\]]*\])/g, '')
    .replace(/\[([^\]]*)\](\([^)]*\)|\[[^\]]*\])/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    // [!NOTE] などの囲みの種別
    .replace(/\[!\w+\]/g, '\n\n')
    // 見出しとリンク定義
    .replace(/^[ \t]*(#|\[[^\]]+\]:).*$/gm, '\n')
    // 箇条書き、引用、表の区切り
    .replace(/^[ \t]*([-*+]|\d+[.)])\s+/gm, '\n\n')
    .replace(/^[ \t]*>\s?/gm, '')
    .replace(/\|/g, '\n\n')
    // 強調とインラインコードの記号
    .replace(/\*+|`+|~~/g, '')
    .split(/\n\s*\n/);

export const toSentences = (markdown: string): string[] =>
  toBlocks(markdown)
    .flatMap((block) => [...SENTENCE_SEGMENTER.segment(toPlainLine(block))].map(({ segment }) => segment.trim()))
    .filter(isUsable);
