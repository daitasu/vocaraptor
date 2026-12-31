import { Box, Static, Text, useApp, useInput } from 'ink';
import { type ReactElement, useEffect, useState } from 'react';
import type { Question } from './quiz.ts';

type SentenceProps = { question: Question };

const Sentence = ({ question: { before, word, after } }: SentenceProps): ReactElement => (
  <Text>
    {before}
    <Text bold underline color="cyan">
      {word}
    </Text>
    {after}
  </Text>
);

type AnsweredQuestionProps = { question: Question; isCorrect: boolean };

const AnsweredQuestion = ({ question, isCorrect }: AnsweredQuestionProps): ReactElement => (
  <Box flexDirection="column" marginBottom={1}>
    <Sentence question={question} />
    <Text>
      {isCorrect ? <Text color="green">○ 正解</Text> : <Text color="red">× 不正解</Text>}
      {`　${question.word}：${question.choices[question.answerIndex]}`}
    </Text>
    <Text>{question.explanation}</Text>
    <Text dimColor>{question.repo.url}</Text>
  </Box>
);

type AppProps = { questions: Question[] };

export const App = ({ questions }: AppProps): ReactElement => {
  const { exit } = useApp();
  const [answers, setAnswers] = useState<number[]>([]);

  const current = questions[answers.length];
  const isCorrect = (question: Question, index: number): boolean => question.answerIndex === answers[index];

  useInput((input) => {
    if (input === 'q') return exit();
    const choiceIndex = Number(input) - 1;
    if (current?.choices[choiceIndex]) setAnswers((previous) => [...previous, choiceIndex]);
  });

  // キー入力の処理の中で終えると、最後の答え合わせが描かれない。
  useEffect(() => {
    if (!current) exit();
  }, [current, exit]);

  return (
    <>
      <Static items={questions.slice(0, answers.length)}>
        {(question, index) => (
          <AnsweredQuestion key={question.repo.url} question={question} isCorrect={isCorrect(question, index)} />
        )}
      </Static>
      {current ? (
        <Box flexDirection="column">
          <Text dimColor>
            {answers.length + 1}/{questions.length}
          </Text>
          <Sentence question={current} />
          <Text>「{current.word}」の意味は？</Text>
          {current.choices.map((choice, index) => (
            <Text key={choice}>
              {index + 1}. {choice}
            </Text>
          ))}
          <Text dimColor>1〜{current.choices.length} で答える　q で終了</Text>
        </Box>
      ) : (
        <Text bold>
          {questions.length} 問中 {questions.filter(isCorrect).length} 問正解
        </Text>
      )}
    </>
  );
};
