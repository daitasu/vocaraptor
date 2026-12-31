import { beforeEach, describe, expect, it, vi } from 'vitest';
import { collectSources, type Source } from './sources.ts';

type Done = (error: Error | null, result?: { stdout: string }) => void;

const gh = vi.hoisted(() => vi.fn<(args: string[]) => string | Error>());

vi.mock('node:child_process', () => ({
  execFile: (_command: string, args: string[], _options: object, done: Done): void => {
    const output = gh(args);
    return output instanceof Error ? done(output) : done(null, { stdout: output });
  },
}));

const ENGLISH_README = Array.from({ length: 50 }, (_, index) => `The worker number ${index} retries every failed job.`).join('\n\n');
const SHORT_README = 'The worker retries every failed job.';
const NOT_FOUND = Object.assign(new Error('Command failed'), { stderr: 'gh: Not Found (HTTP 404)\n' });
const SERVER_ERROR = Object.assign(new Error('Command failed'), { stderr: 'gh: Server Error (HTTP 500)\n' });

type GitHub = {
  stars?: string[];
  privateStars?: string[];
  trends?: string[];
  readmes?: Record<string, string | Error>;
};

const toResponse = (names: string[], isPrivate = false): object[] =>
  names.map((name) => ({ full_name: name, html_url: `https://github.com/${name}`, private: isPrivate }));

const serve = ({ stars = [], privateStars = [], trends = [], readmes = {} }: GitHub): void => {
  gh.mockImplementation((args) => {
    if (args.some((arg) => arg.includes('/starred'))) {
      return JSON.stringify([...toResponse(stars), ...toResponse(privateStars, true)]);
    }
    if (args.includes('search/repositories')) return JSON.stringify(toResponse(trends));
    const name = args.map((arg) => /^repos\/(.+)\/readme$/.exec(arg)?.[1]).find(Boolean);
    return (name && readmes[name]) ?? ENGLISH_README;
  });
};

const namesOf = (sources: Source[]): string[] => sources.map(({ repo }) => repo.fullName).toSorted();
const collect = async (): Promise<Source[]> => (await collectSources({}))._unsafeUnwrap();
const collectError = async (): Promise<string> => (await collectSources({}))._unsafeUnwrapErr().message;

describe('collectSources', () => {
  beforeEach(() => {
    gh.mockReset();
  });

  describe('正常系', () => {
    it('star から 2 つ、trend から 3 つ選ぶこと', async () => {
      serve({ stars: ['s/1', 's/2', 's/3', 's/4'], trends: ['t/1', 't/2', 't/3', 't/4', 't/5'] });
      const owners = (await collect()).map(({ repo }) => repo.fullName[0]);
      expect(owners).toEqual(['s', 's', 't', 't', 't']);
    });

    it('trend が足りないときは残りの star で埋めること', async () => {
      serve({ stars: ['s/1', 's/2', 's/3', 's/4'], trends: ['t/1'] });
      expect(namesOf(await collect())).toEqual(['s/1', 's/2', 's/3', 's/4', 't/1']);
    });

    it('star がなければすべて trend から選ぶこと', async () => {
      serve({ trends: ['t/1', 't/2', 't/3', 't/4', 't/5'] });
      expect(namesOf(await collect())).toEqual(['t/1', 't/2', 't/3', 't/4', 't/5']);
    });

    it('README がない repo と英文の少ない repo を飛ばし、次の候補で補うこと', async () => {
      serve({
        trends: ['t/1', 't/2', 't/3', 't/4', 't/5', 't/none', 't/short'],
        readmes: { 't/none': NOT_FOUND, 't/short': SHORT_README },
      });
      expect(namesOf(await collect())).toEqual(['t/1', 't/2', 't/3', 't/4', 't/5']);
    });

    it('star と trend の両方にある repo を 1 回だけ使うこと', async () => {
      serve({ stars: ['x/both'], trends: ['x/both', 't/1'] });
      expect(namesOf(await collect())).toEqual(['t/1', 'x/both']);
    });

    it('private repo を出題元にしないこと', async () => {
      serve({ stars: ['s/public'], privateStars: ['s/secret'], trends: ['t/1'] });
      expect(namesOf(await collect())).toEqual(['s/public', 't/1']);
    });

    it('1 つの README から先頭の 40 文までを使うこと', async () => {
      serve({ trends: ['t/1'] });
      const [source] = await collect();
      expect(source?.sentences).toHaveLength(40);
    });

    it('指定した利用者の star を読むこと', async () => {
      serve({ trends: ['t/1'] });
      await collectSources({ stars: 'octocat' });
      expect(gh).toHaveBeenCalledWith(['api', 'users/octocat/starred?per_page=100']);
    });
  });

  describe('異常系', () => {
    it('trend が 0 件なら条件を広げるよう伝えること', async () => {
      serve({ stars: ['s/1'] });
      expect(await collectError()).toMatch(/broader --keyword or --language/);
    });

    it('使える README が 1 つもなければ失敗すること', async () => {
      serve({ trends: ['t/short'], readmes: { 't/short': SHORT_README } });
      expect(await collectError()).toMatch(/enough English sentences/);
    });

    it('404 以外で README を読めなければ、gh の理由を返すこと', async () => {
      serve({ trends: ['t/1'], readmes: { 't/1': SERVER_ERROR } });
      expect(await collectError()).toBe('gh: Server Error (HTTP 500)');
    });

    it('gh がなければ入れ方を案内すること', async () => {
      gh.mockReturnValue(new Error('spawn gh ENOENT'));
      expect(await collectError()).toMatch(/https:\/\/cli\.github\.com/);
    });

    it('存在しない利用者を指定したら、その名前を伝えること', async () => {
      gh.mockReturnValue(NOT_FOUND);
      const result = await collectSources({ stars: 'nobody' });
      expect(result._unsafeUnwrapErr().message).toBe('GitHub user "nobody" not found.');
    });
  });
});
