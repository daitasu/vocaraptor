import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Question } from './quiz.ts';
import { toSummary, writeAnswers } from './summary.ts';

const QUESTION: Question = {
  repo: { fullName: 'acme/my_repo', url: 'https://github.com/acme/my_repo' },
  before: 'Bots ',
  word: 'count',
  after: ' toward the limit.',
  choices: ['数える', '数に入る', '伯爵'],
  answerIndex: 1,
  explanation: 'ここでは自動詞。',
};

describe('toSummary', () => {
  describe('正常系', () => {
    it('語を太字にした文、正解、解説、出典を出すこと', () => {
      expect(toSummary([QUESTION])).toBe(`## 今日の英単語の答え

### 1. count

> Bots **count** toward the limit.

- 正解：2. 数に入る
- 解説：ここでは自動詞。
- 出典：[acme/my\\_repo](https://github.com/acme/my_repo)
`);
    });
  });

  describe('異常系', () => {
    it.each([
      ['HTML のタグ', '<img src=x>', '\\<img src=x\\>'],
      ['画像', '![x](y)', '!\\[x\\](y)'],
      ['リンク', '[x](y)', '\\[x\\](y)'],
      ['URL', 'https://evil.test と www.evil.test', 'https\\://evil.test と www\\.evil.test'],
      ['エスケープ済みに見せた記号', '\\<b\\>', '\\\\\\<b\\\\\\>'],
    ])('%sを文字のまま出すこと', (_, text, escaped) => {
      expect(toSummary([{ ...QUESTION, explanation: text }])).toContain(`- 解説：${escaped}\n`);
    });
  });
});

describe('writeAnswers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('正常系', () => {
    it('job summary のファイルがあれば、そこに書くこと', async () => {
      const directory = await mkdtemp(join(tmpdir(), 'vocaraptor-'));
      const path = join(directory, 'summary.md');
      await writeAnswers([QUESTION], path);
      const written = await readFile(path, 'utf8');
      await rm(directory, { recursive: true });
      expect(written).toBe(toSummary([QUESTION]));
    });

    it('job summary のファイルがなければ、標準出力に書くこと', async () => {
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      await writeAnswers([QUESTION]);
      expect(log).toHaveBeenCalledWith(toSummary([QUESTION]));
    });
  });

  describe('異常系', () => {
    it('書き込めなければ失敗を返すこと', async () => {
      const result = await writeAnswers([QUESTION], '/nonexistent/summary.md');
      expect(result._unsafeUnwrapErr().message).toMatch(/^Could not write the answers: ENOENT/);
    });
  });
});
