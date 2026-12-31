import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQuiz, type Question, type RawQuestion, toQuestions } from './quiz.ts';
import type { Source } from './sources.ts';

const REPO_A = { fullName: 'acme/alpha', url: 'https://github.com/acme/alpha' };
const REPO_B = { fullName: 'acme/beta', url: 'https://github.com/acme/beta' };

// 番号は出題元をまたいで続く。alpha の文が 0 と 1、beta の文が 2 になる。
const SOURCES: Source[] = [
  { repo: REPO_A, sentences: ['The recount is slow.', 'Bots count, but drafts do not (count).'] },
  { repo: REPO_B, sentences: ['Requests fall back to C++ workers.'] },
];

const raw = (overrides: Partial<RawQuestion> = {}): RawQuestion => ({
  sentenceId: 1,
  word: 'count',
  correctMeaning: '数に入る',
  wrongMeaning1: '数える',
  wrongMeaning2: '伯爵',
  explanation: '自動詞の count は「数に入る」という意味になる。',
  ...overrides,
});

const textOf = ({ before, word, after }: Question): string => `${before}${word}${after}`;

describe('toQuestions', () => {
  describe('正常系', () => {
    it('番号の指す文を、語の前後で分けて持つこと', () => {
      const [question] = toQuestions([raw()], SOURCES);
      expect(question).toMatchObject({
        repo: REPO_A,
        before: 'Bots ',
        word: 'count',
        after: ', but drafts do not (count).',
      });
    });

    it('前後と語をつなぐと原文に戻ること', () => {
      const questions = toQuestions([raw(), raw({ sentenceId: 2, word: 'fall back' })], SOURCES);
      expect(questions.map(textOf)).toEqual(['Bots count, but drafts do not (count).', 'Requests fall back to C++ workers.']);
    });

    it('記号を含む語も見つけること', () => {
      const [question] = toQuestions([raw({ sentenceId: 2, word: 'C++' })], SOURCES);
      expect(question?.after).toBe(' workers.');
    });

    it('並べ替えた選択肢の中で、正解の位置を指すこと', () => {
      const [question] = toQuestions([raw()], SOURCES);
      expect(question?.choices[question.answerIndex]).toBe('数に入る');
    });

    it('選択肢に 3 つの意味をすべて入れること', () => {
      const [question] = toQuestions([raw()], SOURCES);
      expect(question?.choices.toSorted()).toEqual(['数える', '数に入る', '伯爵'].toSorted());
    });

    it('Claude の文から制御文字と改行を落とすこと', () => {
      const [question] = toQuestions([raw({ explanation: '\u001b[31m赤い\n# 見出し' })], SOURCES);
      expect(question?.explanation).toBe('[31m赤い # 見出し');
    });
  });

  describe('異常系', () => {
    it.each([
      ['存在しない文の番号', { sentenceId: 3 }],
      ['文にない語', { word: 'evict' }],
      ['別の語の一部としてだけ現れる語', { sentenceId: 0, word: 'count' }],
      ['空の語', { word: '' }],
      ['重複した意味', { wrongMeaning1: ' 数に入る ' }],
      ['空の意味', { wrongMeaning2: '' }],
    ])('%sを持つ問題を捨てること', (_, overrides) => {
      expect(toQuestions([raw(overrides)], SOURCES)).toEqual([]);
    });

    it('同じ repo の問題は最初の 1 問だけ残すこと', () => {
      const questions = toQuestions([raw(), raw({ word: 'drafts' })], SOURCES);
      expect(questions.map(({ word }) => word)).toEqual(['count']);
    });
  });
});

describe('createQuiz', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const answer = (stopReason: string, text?: string): void => {
    fetchMock.mockImplementation(async () =>
      Response.json({
        id: 'msg_1',
        type: 'message',
        role: 'assistant',
        model: 'claude-test',
        content: text === undefined ? [] : [{ type: 'text', text }],
        stop_reason: stopReason,
        usage: { input_tokens: 1, output_tokens: 1 },
      }),
    );
  };

  const sentBody = (): unknown => JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
  const errorMessage = async (): Promise<string> => (await createQuiz(SOURCES, 'claude-test'))._unsafeUnwrapErr().message;

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  describe('正常系', () => {
    it('使えない問題を捨て、その数を返すこと', async () => {
      answer('end_turn', JSON.stringify({ questions: [raw(), raw({ sentenceId: 99 })] }));
      const quiz = (await createQuiz(SOURCES, 'claude-test'))._unsafeUnwrap();
      expect({ words: quiz.questions.map(({ word }) => word), droppedCount: quiz.droppedCount }).toEqual({
        words: ['count'],
        droppedCount: 1,
      });
    });

    it('README の文を、通し番号の付いた資料として送ること', async () => {
      answer('end_turn', JSON.stringify({ questions: [raw()] }));
      await createQuiz(SOURCES, 'claude-test');
      const material = JSON.stringify([
        {
          readme: 'acme/alpha',
          sentences: [
            { id: 0, text: 'The recount is slow.' },
            { id: 1, text: 'Bots count, but drafts do not (count).' },
          ],
        },
        { readme: 'acme/beta', sentences: [{ id: 2, text: 'Requests fall back to C++ workers.' }] },
      ]);
      expect(sentBody()).toMatchObject({ model: 'claude-test', messages: [{ role: 'user', content: material }] });
    });
  });

  describe('異常系', () => {
    it.each(['refusal', 'schema_enforcement_failed', 'max_tokens'])('%s で止まったら、答えの形が正しくても使わず、理由を伝えること', async (reason) => {
      answer(reason, JSON.stringify({ questions: [raw()] }));
      expect(await errorMessage()).toContain(reason);
    });

    it('JSON が途中で切れていたら失敗すること', async () => {
      answer('max_tokens', '{"questions":[{"sentenceId":1,');
      expect(await errorMessage()).toMatch(/cut off/);
    });

    it('使える問題が 1 つもなければ失敗すること', async () => {
      answer('end_turn', JSON.stringify({ questions: [raw({ word: 'evict' })] }));
      expect(await errorMessage()).toMatch(/no usable questions/);
    });

    it('認証に失敗したら ANTHROPIC_API_KEY を設定するよう伝えること', async () => {
      const body = { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } };
      fetchMock.mockImplementation(async () => Response.json(body, { status: 401 }));
      expect(await errorMessage()).toMatch(/Set ANTHROPIC_API_KEY/);
    });

    it('認証情報がなければ ANTHROPIC_API_KEY を設定するよう伝えること', async () => {
      vi.stubEnv('ANTHROPIC_API_KEY', '');
      vi.stubEnv('HOME', '/nonexistent');
      expect(await errorMessage()).toMatch(/Set ANTHROPIC_API_KEY/);
    });
  });
});
