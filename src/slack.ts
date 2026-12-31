import { err, ok, ResultAsync } from 'neverthrow';
import type { Question } from './quiz.ts';

const TIMEOUT_MS = 10_000;

type TextObject = { type: 'mrkdwn'; text: string; verbatim: true };
type SectionBlock = { type: 'section'; text: TextObject };
export type SlackMessage = { text: string; blocks: SectionBlock[] };

const escapeMrkdwn = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// verbatim を付けないと、Slack が #name や URL を自動でリンクに変える。
const toBlock = (text: string): SectionBlock => ({ type: 'section', text: { type: 'mrkdwn', text, verbatim: true } });

const toQuestionText = ({ repo, before, word, after, choices }: Question, index: number): string =>
  [
    `*${index + 1}.* <${escapeMrkdwn(repo.url)}|${escapeMrkdwn(repo.fullName)}>`,
    `> ${escapeMrkdwn(before)}*${escapeMrkdwn(word)}*${escapeMrkdwn(after)}`,
    `「${escapeMrkdwn(word)}」の意味は？`,
    ...choices.map((choice, choiceIndex) => `${choiceIndex + 1}. ${escapeMrkdwn(choice)}`),
  ].join('\n');

export const actionsRunUrl = (env: NodeJS.ProcessEnv): string | undefined =>
  env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID
    ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`
    : undefined;

export const toSlackMessage = (questions: Question[], answersUrl?: string): SlackMessage => ({
  text: `今日の英単語 ${questions.length} 問`,
  blocks: [
    ...questions.map((question, index) => toBlock(toQuestionText(question, index))),
    ...(answersUrl ? [toBlock(`<${answersUrl}|答えを見る>`)] : []),
  ],
});

export const postToSlack = (webhookUrl: string, message: SlackMessage): ResultAsync<void, Error> =>
  ResultAsync.fromPromise(
    fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).then(async (response) => ({ status: response.status, body: await response.text() })),
    // fetch の例外の message には webhook の URL が入ることがあるので、種類だけを出す。
    (error) => new Error(`Could not reach Slack (${error instanceof Error ? error.name : 'unknown error'}). Check SLACK_WEBHOOK_URL.`),
  ).andThen(({ status, body }) =>
    status === 200 ? ok(undefined) : err(new Error(`Slack returned HTTP ${status}: ${body}`)),
  );
