import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Question } from './quiz.ts';
import { actionsRunUrl, postToSlack, toSlackMessage } from './slack.ts';

const WEBHOOK_URL = 'https://hooks.slack.test/services/T000/B000/secret-token';
const RUN_URL = 'https://github.com/me/quiz/actions/runs/42';

const QUESTION: Question = {
  repo: { fullName: 'acme/alpha', url: 'https://github.com/acme/alpha' },
  before: 'Tom & <!channel> ',
  word: 'count',
  after: ' toward <https://evil.test|this>.',
  choices: ['数える', '<@U123> 数に入る', '伯爵'],
  answerIndex: 1,
  explanation: '自動詞の用法。',
};

const textsOf = (questions: Question[], answersUrl?: string): string[] =>
  toSlackMessage(questions, answersUrl).blocks.map(({ text }) => text.text);

describe('toSlackMessage', () => {
  describe('正常系', () => {
    it('repo、語を太字にした文、番号付きの選択肢を出すこと', () => {
      expect(textsOf([{ ...QUESTION, before: 'Bots ', after: ' too.', choices: ['数える', '数に入る', '伯爵'] }])).toEqual([
        [
          '*1.* <https://github.com/acme/alpha|acme/alpha>',
          '> Bots *count* too.',
          '「count」の意味は？',
          '1. 数える',
          '2. 数に入る',
          '3. 伯爵',
        ].join('\n'),
      ]);
    });

    it('答えのページがあれば、最後にリンクを付けること', () => {
      expect(textsOf([QUESTION], RUN_URL).at(-1)).toBe(`<${RUN_URL}|答えを見る>`);
    });

    it('答えのページがなければ、リンクを付けないこと', () => {
      expect(textsOf([QUESTION])).toHaveLength(1);
    });
  });

  describe('異常系', () => {
    it('README の文と選択肢に、Slack の呼び出しやリンクを作らせないこと', () => {
      const [text] = textsOf([QUESTION]);
      expect(text).toContain(
        '> Tom &amp; &lt;!channel&gt; *count* toward &lt;https://evil.test|this&gt;.\n「count」の意味は？\n1. 数える\n2. &lt;@U123&gt; 数に入る\n',
      );
    });

    it('解説を含めないこと', () => {
      expect(JSON.stringify(toSlackMessage([QUESTION], RUN_URL))).not.toContain(QUESTION.explanation);
    });

    it('正解がどれでも同じ内容になること', () => {
      expect(toSlackMessage([{ ...QUESTION, answerIndex: 0 }])).toEqual(toSlackMessage([{ ...QUESTION, answerIndex: 2 }]));
    });
  });
});

describe('actionsRunUrl', () => {
  it('GitHub Actions の中では、実行ページの URL を返すこと', () => {
    const env = { GITHUB_SERVER_URL: 'https://github.com', GITHUB_REPOSITORY: 'me/quiz', GITHUB_RUN_ID: '42' };
    expect(actionsRunUrl(env)).toBe(RUN_URL);
  });

  it('GitHub Actions の外では何も返さないこと', () => {
    expect(actionsRunUrl({})).toBeUndefined();
  });
});

describe('postToSlack', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const post = async (): Promise<string> =>
    (await postToSlack(WEBHOOK_URL, toSlackMessage([QUESTION]))).match(
      () => '成功',
      (error) => error.message,
    );

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('正常系', () => {
    it('Slack が 200 を返せば成功すること', async () => {
      fetchMock.mockResolvedValue(new Response('ok'));
      expect(await post()).toBe('成功');
    });
  });

  describe('異常系', () => {
    it('200 以外なら、状態コードと Slack の本文を伝えること', async () => {
      fetchMock.mockResolvedValue(new Response('no_service', { status: 404 }));
      expect(await post()).toBe('Slack returned HTTP 404: no_service');
    });

    it('通信に失敗しても、webhook の URL を出さないこと', async () => {
      fetchMock.mockRejectedValue(new TypeError(`Failed to parse URL from ${WEBHOOK_URL}`));
      expect(await post()).toBe('Could not reach Slack (TypeError). Check SLACK_WEBHOOK_URL.');
    });
  });
});
