#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { render } from 'ink';
import { App } from './App.tsx';
import { createQuiz, DEFAULT_MODEL } from './quiz.ts';
import { actionsRunUrl, postToSlack, toSlackMessage } from './slack.ts';
import { collectSources, type SourceOptions } from './sources.ts';
import { writeAnswers } from './summary.ts';

const USAGE = `Usage: vocaraptor [options]

Makes five English vocabulary questions out of the READMEs of repositories you
starred and repositories that are trending, and asks them in the terminal.
With --slack, posts them to Slack instead.

  --keyword <text>   Only use trending repositories that match this search text
  --language <name>  Only use trending repositories in this programming language
  --stars <login>    Use the stars of this GitHub user (default: your own)
  --model <id>       Claude model that writes the questions (default: ${DEFAULT_MODEL})
  --slack            Post the questions to the webhook in SLACK_WEBHOOK_URL. The
                     answers go to the GitHub Actions job summary, or to stdout
                     outside GitHub Actions
  --help             Show this message

Environment variables:
  ANTHROPIC_API_KEY  Claude API key
  SLACK_WEBHOOK_URL  Slack incoming webhook, for --slack`;

const OPTIONS = {
  keyword: { type: 'string' },
  language: { type: 'string' },
  stars: { type: 'string' },
  model: { type: 'string' },
  slack: { type: 'boolean' },
  help: { type: 'boolean' },
} as const;

type Options = SourceOptions & { model?: string; slack?: boolean; help?: boolean };

const fail: (message: string) => never = (message) => {
  console.error(message);
  process.exit(1);
};

const readOptions = (): Options => {
  try {
    return parseArgs({ options: OPTIONS }).values;
  } catch (error) {
    return fail(`${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
  }
};

const { help, slack, model, ...sourceOptions } = readOptions();
if (help) {
  console.log(USAGE);
  process.exit();
}

const { SLACK_WEBHOOK_URL = '', GITHUB_STEP_SUMMARY } = process.env;
if (slack && !URL.canParse(SLACK_WEBHOOK_URL)) {
  fail('Set SLACK_WEBHOOK_URL to the URL of a Slack incoming webhook.');
}
if (!slack && !(process.stdin.isTTY && process.stdout.isTTY)) {
  fail('The quiz needs an interactive terminal. Use --slack to post the questions to Slack instead.');
}

console.error('Loading READMEs from GitHub…');
const quiz = await collectSources(sourceOptions).andThen((sources) => {
  console.error('Asking Claude for questions…');
  return createQuiz(sources, model || DEFAULT_MODEL);
});
if (quiz.isErr()) fail(quiz.error.message);

const { questions, droppedCount } = quiz.value;
if (droppedCount > 0) console.error(`Skipped ${droppedCount} unusable question(s) from Claude.`);

if (slack) {
  const posted = await writeAnswers(questions, GITHUB_STEP_SUMMARY).andThen(() =>
    postToSlack(SLACK_WEBHOOK_URL, toSlackMessage(questions, actionsRunUrl(process.env))),
  );
  if (posted.isErr()) fail(posted.error.message);
} else {
  await render(<App questions={questions} />).waitUntilExit();
}
