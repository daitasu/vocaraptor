import { err, ok, okAsync, ResultAsync, safeTry } from 'neverthrow';
import { fetchReadme, fetchStars, fetchTrends, type Repo, type TrendOptions } from './github.ts';
import { toSentences } from './readme.ts';
import { shuffle } from './shuffle.ts';

const SOURCE_COUNT = 5;
const STAR_COUNT = 2;
const MIN_SENTENCES = 5;
const MAX_SENTENCES = 40;

export type Source = { repo: Repo; sentences: string[] };
export type SourceOptions = TrendOptions & { stars?: string | undefined };

type Picked = { sources: Source[]; unused: Repo[] };

const readSource = (repo: Repo): ResultAsync<Source, Error> =>
  fetchReadme(repo).map((readme) => ({ repo, sentences: toSentences(readme).slice(0, MAX_SENTENCES) }));

const pickSources = (candidates: Repo[], count: number): ResultAsync<Picked, Error> => {
  const batch = candidates.slice(0, count);
  if (batch.length === 0) return okAsync({ sources: [], unused: candidates });

  return ResultAsync.combine(batch.map(readSource)).andThen((read) => {
    const usable = read.filter(({ sentences }) => sentences.length >= MIN_SENTENCES);
    return pickSources(candidates.slice(count), count - usable.length).map(({ sources, unused }) => ({
      sources: [...usable, ...sources],
      unused,
    }));
  });
};

export const collectSources = (options: SourceOptions): ResultAsync<Source[], Error> =>
  safeTry(async function* () {
    const [stars, trends] = yield* ResultAsync.combine([fetchStars(options.stars), fetchTrends(options)]);
    const starNames = new Set(stars.map(({ fullName }) => fullName));
    const newTrends = trends.filter(({ fullName }) => !starNames.has(fullName));

    const fromStars = yield* pickSources(shuffle(stars), STAR_COUNT);
    const fromTrends = yield* pickSources(shuffle(newTrends), SOURCE_COUNT - fromStars.sources.length);
    const picked = [...fromStars.sources, ...fromTrends.sources];
    const filler = yield* pickSources(fromStars.unused, SOURCE_COUNT - picked.length);

    const sources = [...picked, ...filler.sources];
    return sources.length > 0
      ? ok(sources)
      : err(new Error('None of the repositories has a README with enough English sentences.'));
  });
