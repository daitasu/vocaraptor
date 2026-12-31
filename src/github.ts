import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { err, errAsync, ok, Result, ResultAsync } from 'neverthrow';
import { z } from 'zod';

const DAY_MS = 24 * 60 * 60 * 1000;
const TREND_DAYS = 30;
const TREND_MIN_STARS = 50;
const PER_PAGE = 100;
const MAX_BUFFER_BYTES = 64 * 1024 * 1024;

export type Repo = { fullName: string; url: string };
export type TrendOptions = { keyword?: string | undefined; language?: string | undefined };

const REPOS_RESPONSE = z.array(z.object({ full_name: z.string(), html_url: z.string(), private: z.boolean() }));

// gh の失敗理由は、例外の message ではなく stderr に入る。
const toGhError = (error: unknown): Error => {
  if (!(error instanceof Error)) return new Error(String(error));
  if (error.message === 'spawn gh ENOENT') {
    return new Error('GitHub CLI (gh) not found. Install it from https://cli.github.com/, then run: gh auth login');
  }
  return 'stderr' in error && error.stderr ? new Error(String(error.stderr).trim()) : error;
};

const isNotFound = (error: Error): boolean => error.message.includes('(HTTP 404)');

const ghApi = (...args: string[]): ResultAsync<string, Error> =>
  ResultAsync.fromPromise(
    promisify(execFile)('gh', ['api', ...args], { maxBuffer: MAX_BUFFER_BYTES }),
    toGhError,
  ).map(({ stdout }) => stdout);

// star にも検索結果にも、自分だけが見える private repo が混ざりうる。README を外に送らないよう、必ずここで除く。
const parseRepos = Result.fromThrowable(
  (json: string): Repo[] =>
    REPOS_RESPONSE.parse(JSON.parse(json))
      .filter((repo) => !repo.private)
      .map((repo) => ({ fullName: repo.full_name, url: repo.html_url })),
  () => new Error('GitHub returned a list of repositories in an unexpected format.'),
);

// shortcut: 新しい順に 100 件の star だけを見る。古い star からも出題したくなったら、ページを順に取る。
export const fetchStars = (login?: string): ResultAsync<Repo[], Error> =>
  ghApi(`${login ? `users/${encodeURIComponent(login)}` : 'user'}/starred?per_page=${PER_PAGE}`)
    .mapErr((error) => (login && isNotFound(error) ? new Error(`GitHub user "${login}" not found.`) : error))
    .andThen(parseRepos);

export const trendQuery = ({ keyword, language }: TrendOptions, now: Date): string => {
  const createdAfter = new Date(now.getTime() - TREND_DAYS * DAY_MS).toISOString().slice(0, 'YYYY-MM-DD'.length);
  return [
    keyword,
    language && `language:"${language}"`,
    `created:>=${createdAfter}`,
    `stars:>${TREND_MIN_STARS}`,
  ]
    .filter(Boolean)
    .join(' ');
};

export const fetchTrends = (options: TrendOptions): ResultAsync<Repo[], Error> =>
  ghApi(
    '--method', 'GET', 'search/repositories',
    '-f', `q=${trendQuery(options, new Date())}`,
    '-f', 'sort=stars',
    '-f', `per_page=${PER_PAGE}`,
    '--jq', '.items',
  )
    .andThen(parseRepos)
    .andThen((repos) =>
      repos.length > 0
        ? ok(repos)
        : err(new Error('No trending repositories matched. Try a broader --keyword or --language.')),
    );

export const fetchReadme = ({ fullName }: Repo): ResultAsync<string, Error> =>
  ghApi(`repos/${fullName}/readme`, '-H', 'Accept: application/vnd.github.raw')
    // README が無い repo は、空の README と同じく出題に使えないだけで、失敗ではない。
    .orElse((error) => (isNotFound(error) ? ok('') : errAsync(error)));
