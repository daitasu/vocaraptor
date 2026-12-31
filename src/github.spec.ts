import { describe, expect, it } from 'vitest';
import { trendQuery } from './github.ts';

const NEW_YEARS_EVE = new Date('2026-12-31T12:00:00Z');

describe('trendQuery', () => {
  describe('正常系', () => {
    it('キーワードと言語に、30 日以内の作成と 50 を超える star を加えること', () => {
      expect(trendQuery({ keyword: 'agent cli', language: 'Jupyter Notebook' }, NEW_YEARS_EVE)).toBe(
        'agent cli language:"Jupyter Notebook" created:>=2026-12-01 stars:>50',
      );
    });

    it('指定のない条件を検索式に入れないこと', () => {
      expect(trendQuery({}, NEW_YEARS_EVE)).toBe('created:>=2026-12-01 stars:>50');
    });

    it('空文字の条件は指定なしとして扱うこと', () => {
      expect(trendQuery({ keyword: '', language: '' }, NEW_YEARS_EVE)).toBe('created:>=2026-12-01 stars:>50');
    });
  });
});
