#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { render } from 'ink';
import { App } from './App.tsx';
import { createQuiz, DEFAULT_MODEL } from './quiz.ts';
import { collectSources, type SourceOptions } from './sources.ts';

const USAGE = `Usage: vocaraptor [options]

Makes five English vocabulary questions out of the READMEs of repositories you
starred and repositories that are trending, and asks them in the terminal.

  --keyword <text>   Only use trending repositories that match this search text
  --language <name>  Only use trending repositories in this programming language
  --stars <login>    Use the stars of this GitHub user (default: your own)
  --model <id>       Claude model that writes the questions (default: ${DEFAULT_MODEL})
  --help             Show this message`;

const OPTIONS = {
  keyword: { type: 'string' },
  language: { type: 'string' },
  stars: { type: 'string' },
  model: { type: 'string' },
  help: { type: 'boolean' },
} as const;

type Options = SourceOptions & { model?: string | undefined; help?: boolean | undefined };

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

const { help, model, ...sourceOptions } = readOptions();
if (help) {
  console.log(USAGE);
  process.exit();
}
if (!process.stdin.isTTY || !process.stdout.isTTY) {
  fail('The quiz needs an interactive terminal.');
}

console.error('Loading READMEs from GitHub…');
const quiz = await collectSources(sourceOptions).andThen((sources) => {
  console.error('Asking Claude for questions…');
  return createQuiz(sources, model || DEFAULT_MODEL);
});
if (quiz.isErr()) fail(quiz.error.message);

const { questions, droppedCount } = quiz.value;
if (droppedCount > 0) console.error(`Skipped ${droppedCount} question(s) that did not match the READMEs.`);

await render(<App questions={questions} />).waitUntilExit();
