import { PassThrough } from 'node:stream';
import { setTimeout as sleep } from 'node:timers/promises';
import { render } from 'ink';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App.tsx';
import type { Question } from './quiz.ts';

const QUESTIONS: Question[] = [
  {
    repo: { fullName: 'acme/alpha', url: 'https://example.test/acme/alpha' },
    before: 'Bots ',
    word: 'count',
    after: ' toward the limit.',
    choices: ['数える', '数に入る', '伯爵'],
    answerIndex: 1,
    explanation: 'ここでは自動詞。',
  },
  {
    repo: { fullName: 'acme/beta', url: 'https://example.test/acme/beta' },
    before: 'The cache ',
    word: 'evicts',
    after: ' stale entries.',
    choices: ['追い出す', '集める', '複製する'],
    answerIndex: 0,
    explanation: 'キャッシュから消すこと。',
  },
];

const INK_RENDER_WAIT_MS = 40;

type Session = { screen: () => string; isExited: () => boolean; press: (...keys: string[]) => Promise<void> };

const cleanups = new Set<() => void>();

const start = async (): Promise<Session> => {
  const noop = (): void => {};
  const stdin = Object.assign(new PassThrough(), { isTTY: true, setRawMode: noop, ref: noop, unref: noop });
  const stdout = Object.assign(new PassThrough(), { columns: 100, rows: 40 });
  const frames: string[] = [];
  const exits: true[] = [];
  stdout.on('data', (chunk) => frames.push(String(chunk)));
  const app = render(<App questions={QUESTIONS} />, { stdin, stdout, debug: true, patchConsole: false });
  cleanups.add(app.unmount);
  void app.waitUntilExit().then(() => exits.push(true));
  await sleep(INK_RENDER_WAIT_MS);
  return {
    screen: () => frames.findLast((frame) => frame.trim() !== '') ?? '',
    isExited: () => exits.length > 0,
    press: async (...keys) => {
      for (const key of keys) {
        stdin.write(key);
        await sleep(INK_RENDER_WAIT_MS);
      }
    },
  };
};

describe('App', () => {
  afterEach(() => {
    cleanups.forEach((unmount) => unmount());
    cleanups.clear();
  });

  describe('正常系', () => {
    it('最初の問題の文と選択肢を出すこと', async () => {
      const app = await start();
      expect(app.screen()).toMatch(/1\/2\nBots count toward the limit\.\n「count」の意味は？\n1\. 数える\n2\. 数に入る\n3\. 伯爵/);
    });

    it('答えるまで解説を出さないこと', async () => {
      const app = await start();
      expect(app.screen()).not.toContain('ここでは自動詞。');
    });

    it('正しい番号を押すと、正解と意味、解説、repo の URL を出すこと', async () => {
      const app = await start();
      await app.press('2');
      expect(app.screen()).toMatch(/○ 正解.*数に入る\nここでは自動詞。\nhttps:\/\/example\.test\/acme\/alpha/);
    });

    it('違う番号を押すと、不正解と正しい意味を出すこと', async () => {
      const app = await start();
      await app.press('1');
      expect(app.screen()).toMatch(/× 不正解.*数に入る/);
    });

    it('答えると次の問題に進むこと', async () => {
      const app = await start();
      await app.press('2');
      expect(app.screen()).toMatch(/2\/2\nThe cache evicts stale entries\./);
    });

    it('最後の問題に答えると、正解数を出すこと', async () => {
      const app = await start();
      await app.press('1', '1');
      expect(app.screen()).toContain('2 問中 1 問正解');
    });

    it('最後の問題に答えると、自分で終了すること', async () => {
      const app = await start();
      await app.press('2', '1');
      expect(app.isExited()).toBe(true);
    });

    it('q で途中でも終了すること', async () => {
      const app = await start();
      await app.press('q');
      expect(app.isExited()).toBe(true);
    });
  });

  describe('異常系', () => {
    it('選択肢にないキーでは先に進まないこと', async () => {
      const app = await start();
      await app.press('0', '4', 'x', ' ', '\r');
      expect({ isFirst: app.screen().includes('1/2'), isExited: app.isExited() }).toEqual({ isFirst: true, isExited: false });
    });
  });
});
