import { appendFile } from 'node:fs/promises';
import { ResultAsync } from 'neverthrow';
import type { Question } from './quiz.ts';

// README や Claude の文に、HTML、リンク、画像、強調を作らせない。URL の :// と www. は、書いただけでリンクになる。
const escapeMarkdown = (text: string): string => text.replace(/[\\`*_~[\]<>&]|:(?=\/\/)|(?<=www)\./gi, '\\$&');

const toSection = (
  { repo, before, word, after, choices, answerIndex, explanation }: Question,
  index: number,
): string => `### ${index + 1}. ${escapeMarkdown(word)}

> ${escapeMarkdown(before)}**${escapeMarkdown(word)}**${escapeMarkdown(after)}

- 正解：${answerIndex + 1}. ${escapeMarkdown(choices[answerIndex] ?? '')}
- 解説：${escapeMarkdown(explanation)}
- 出典：[${escapeMarkdown(repo.fullName)}](${repo.url})
`;

export const toSummary = (questions: Question[]): string =>
  ['## 今日の英単語の答え\n', ...questions.map(toSection)].join('\n');

export const writeAnswers = ResultAsync.fromThrowable(
  async (questions: Question[], summaryPath?: string): Promise<void> =>
    summaryPath ? appendFile(summaryPath, toSummary(questions)) : console.log(toSummary(questions)),
  (error) => new Error(`Could not write the answers: ${error instanceof Error ? error.message : String(error)}`),
);
