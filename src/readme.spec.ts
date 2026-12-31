import { describe, expect, it } from 'vitest';
import { toPlainLine, toSentences } from './readme.ts';

const SENTENCE = 'This library lets you spawn workers without blocking the main thread.';

describe('toSentences', () => {
  describe('正常系', () => {
    it('段落を 1 文ずつに分けること', () => {
      const markdown = `${SENTENCE} It falls back to a single process when the runtime\nlacks thread support.`;
      expect(toSentences(markdown)).toEqual([
        SENTENCE,
        'It falls back to a single process when the runtime lacks thread support.',
      ]);
    });

    it('リンクの文字、強調、インラインコードの中身は文に残すこと', () => {
      const markdown = 'The [scheduler](https://example.test/docs) **evicts** stale entries from the `cache` every minute.';
      expect(toSentences(markdown)).toEqual(['The scheduler evicts stale entries from the cache every minute.']);
    });

    it('箇条書きと引用の記号を外すこと', () => {
      const markdown = `- ${SENTENCE}\n> The parser tolerates trailing commas in every config file.`;
      expect(toSentences(markdown)).toEqual([SENTENCE, 'The parser tolerates trailing commas in every config file.']);
    });

    it('Markdown の表のセルにある文を残すこと', () => {
      const markdown = `| Option | Description |\n| --- | --- |\n| \`--jobs\` | ${SENTENCE} |`;
      expect(toSentences(markdown)).toEqual([SENTENCE]);
    });

    it('GitHub の囲みの種別を文に混ぜないこと', () => {
      expect(toSentences(`> [!NOTE]\n> ${SENTENCE}`)).toEqual([SENTENCE]);
    });
  });

  describe('異常系', () => {
    it.each([
      ['コードブロック', '```sh\nThis comment inside the fence is a complete sentence.\n```'],
      ['HTML の表', '<table><tr><td>This cell inside the table is a complete sentence.</td></tr></table>'],
      ['HTML のコメント', '<!-- This hidden comment is also a complete sentence. -->'],
      ['画像の代替テキスト', '![This alternative text is also a complete sentence.](logo.png)'],
      ['見出し', '# This heading happens to be a complete sentence.'],
    ])('%sの中の文を除くこと', (_, markdown) => {
      expect(toSentences(`${markdown}\n\n${SENTENCE}`)).toEqual([SENTENCE]);
    });

    it('HTML のタグと URL だけを文から落とすこと', () => {
      const markdown = 'Read the <a href="https://example.test">full guide</a> before you deploy https://example.test/x to production.';
      expect(toSentences(markdown)).toEqual(['Read the full guide before you deploy to production.']);
    });

    it('英語でない文を除くこと', () => {
      const markdown = `このライブラリは、メインスレッドを止めずにワーカーを起動します。\n\nThis plugin supports 中文 documents and other formats too.\n\n${SENTENCE}`;
      expect(toSentences(markdown)).toEqual([SENTENCE]);
    });

    it('短すぎる文と、文として終わっていない行を除くこと', () => {
      expect(toSentences('It just works.\n\nA fast and tiny scheduler for modern runtimes')).toEqual([]);
    });

    it('空行を挟んだ引用を、前の段落とつなげないこと', () => {
      expect(toSentences(`User guide\n\n> ${SENTENCE}`)).toEqual([SENTENCE]);
    });

    it('わざと崩した長い README でも、制限時間のうちに終わること', () => {
      const lineCount = 100_000;
      expect(toSentences(' \n'.repeat(lineCount))).toEqual([]);
    });

    it('端末の制御文字と書字方向の指定を落とすこと', () => {
      const markdown = 'This library \u001b]8;;lets you spawn \u202eworkers without blocking\u0007 the main thread.';
      expect(toSentences(markdown)).toEqual(['This library ]8;;lets you spawn workers without blocking the main thread.']);
    });
  });
});

describe('toPlainLine', () => {
  it('改行を空白に替えて 1 行にすること', () => {
    expect(toPlainLine(' 意味\n# 見出し\t続き ')).toBe('意味 # 見出し 続き');
  });
});
