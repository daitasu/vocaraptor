# vocaraptor

**English vocabulary quizzes made from the READMEs of repositories you starred and repositories that are trending.**

English | [日本語](docs/README.ja.md)

vocaraptor picks five READMEs and asks Claude to write one question about a word in each of them. Every question shows the original sentence and three meanings in Japanese. You can answer in the terminal, or have GitHub Actions post the questions to Slack every morning.

## Where the questions come from

| Source | Repositories |
| --- | --- |
| Stars | Two of the latest 100 repositories you starred |
| Trending | Three repositories created in the last 30 days with more than 50 stars. You can narrow them down by keyword and language. |

The repositories are picked at random. When one source runs short, the other fills the gap. vocaraptor skips private repositories and READMEs with fewer than five usable English sentences.

## Use it in the terminal

You need the following:

- Node.js 22 or later
- An authenticated [gh](https://cli.github.com/)
- A [Claude API key](https://platform.claude.com/settings/keys) in `ANTHROPIC_API_KEY`

```sh
npx vocaraptor                                         # run without installing
npm i -g vocaraptor                                    # or install the command
vocaraptor --keyword agent --language typescript       # only matching trending repositories
```

| Option | Description |
| --- | --- |
| `--keyword <text>` | Only use trending repositories that match this search text. `agent cli` matches both words, and `agent OR cli` matches either. |
| `--language <name>` | Only use trending repositories in this programming language. |
| `--stars <login>` | Use the stars of this GitHub user. The default is your own account. |
| `--model <id>` | Claude model that writes the questions. The default is `claude-opus-5-6`. |
| `--slack` | Post the questions to the webhook in `SLACK_WEBHOOK_URL`. The terminal prints the answers. |

| Key | Action |
| --- | --- |
| `1` `2` `3` | Answer |
| `q` / `Ctrl+C` | Quit |

After each answer, you see the correct meaning, a short explanation, and the URL of the repository.

## Post to Slack every morning

1. [Create an incoming webhook](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks) for the channel that receives the questions.
2. In your GitHub repository, open **Settings** > **Secrets and variables** > **Actions**. Add the webhook URL as `SLACK_WEBHOOK_URL` and your Claude API key as `ANTHROPIC_API_KEY`.
3. Add this file as `.github/workflows/vocaraptor.yml`.

```yaml
on:
  schedule:
    - cron: "17 7 * * 1-5"
      timezone: "Asia/Tokyo"
  workflow_dispatch:
permissions: {}
jobs:
  quiz:
    runs-on: ubuntu-24.04
    steps:
      - uses: daitasu/vocaraptor@v0
        with:
          keyword: agent
          language: typescript
          anthropic-api-key: ${{ secrets.ANTHROPIC_API_KEY }}
          slack-webhook-url: ${{ secrets.SLACK_WEBHOOK_URL }}
```

GitHub may delay or skip runs scheduled at the start of an hour, so the example uses 7:17.

The Slack message does not contain the answers. It ends with a link named `答えを見る` (see the answers), which opens the workflow run. The answers are in the job summary there.

| Input | Required | Description |
| --- | --- | --- |
| `anthropic-api-key` | Yes | Claude API key. |
| `slack-webhook-url` | Yes | URL of the Slack incoming webhook. |
| `keyword` | No | Same as `--keyword`. |
| `language` | No | Same as `--language`. |
| `stars` | No | GitHub user whose stars are used. The default is the owner of the repository that runs the workflow. |
| `model` | No | Same as `--model`. |

## Cost

You pay for the Claude API calls. One run makes one call. At one run a day, we estimate about $2.70 per month with Claude Opus 5.6 and $0.07 with Claude Haiku 5.5 (`claude-haiku-5-5`). The estimate assumes 7,500 input tokens and 3,000 output tokens per run. Nobody has measured the real cost yet.

## Limitations

- vocaraptor sends sentences from the READMEs to the Claude API.
- Only the latest 100 stars are used.
- vocaraptor keeps no history, so the same word can come up again.
- Organizations have no stars. If an organization owns the repository that runs the workflow, set `stars` to a user name.
- GitHub disables scheduled workflows in a public repository after 60 days without activity. You can enable them again on the **Actions** tab.
- Claude writes the meanings and explanations, and they can be wrong.

## Development

```sh
pnpm install
pnpm start --keyword agent --language typescript
pnpm typecheck
pnpm test
```

## License

[MIT](LICENSE)
