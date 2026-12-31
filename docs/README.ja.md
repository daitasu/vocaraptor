# vocaraptor

**自分が star を付けたリポジトリと trend のリポジトリの README から、英単語の問題を作る。**

[English](../README.md) | 日本語

vocaraptor は README を 5 つ選び、それぞれに出てくる単語の問題を 1 問ずつ Claude に作らせる。
問題には、README の原文 1 文と、日本語の意味の選択肢が 3 つ付く。
ターミナルで答えるほか、GitHub Actions から毎朝 Slack に送ることもできる。

## 出題元

| 出題元 | 選ぶリポジトリ |
| --- | --- |
| star | 自分が star を付けた最新 100 件のうち 2 つ |
| trend | 30 日以内に作られ、star が 50 を超えるリポジトリのうち 3 つ。キーワードと言語で絞り込める |

リポジトリは毎回ランダムに選ぶ。
片方が足りないときは、もう片方で補う。
private リポジトリと、出題に使える英文が 5 文に満たない README は使わない。

## ターミナルで使う

次の 3 つが必要。

- Node.js 22 以上
- 認証済みの [gh](https://cli.github.com/)
- 環境変数 `ANTHROPIC_API_KEY` に入れた [Claude の API キー](https://platform.claude.com/settings/keys)

```sh
npx vocaraptor                                         # インストールせずに実行する
npm i -g vocaraptor                                    # コマンドとしてインストールする
vocaraptor --keyword agent --language typescript       # trend を条件で絞り込む
```

| オプション | 内容 |
| --- | --- |
| `--keyword <text>` | trend をこの語で検索する。`agent cli` は両方の語、`agent OR cli` はどちらかの語に一致する |
| `--language <name>` | trend をこのプログラミング言語に絞る |
| `--stars <login>` | この GitHub ユーザーの star を使う。省略すると自分の star を使う |
| `--model <id>` | 問題を作る Claude のモデル。省略すると `claude-opus-5-6` を使う |
| `--slack` | `SLACK_WEBHOOK_URL` の webhook に問題を送る。答えはターミナルに出る |

| キー | 動作 |
| --- | --- |
| `1` `2` `3` | 答える |
| `q` / `Ctrl+C` | 終了 |

答えるたびに、正しい意味、短い解説、リポジトリの URL が出る。

## 毎朝 Slack に送る

1. 問題を送りたいチャンネルの [Incoming Webhook を作る](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks)。
2. GitHub のリポジトリで **Settings** > **Secrets and variables** > **Actions** を開き、webhook の URL を `SLACK_WEBHOOK_URL`、Claude の API キーを `ANTHROPIC_API_KEY` という名前で登録する。
3. 次の内容を `.github/workflows/vocaraptor.yml` に置く。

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

毎時 0 分に予約した実行は、混雑で遅れたり実行されなかったりすることがある。
そのため、例では 7 時 17 分にしている。

Slack のメッセージに答えは載らない。
末尾の「答えを見る」から workflow の実行ページを開くと、job summary に答えがある。

| 入力 | 必須 | 内容 |
| --- | --- | --- |
| `anthropic-api-key` | 必須 | Claude の API キー |
| `slack-webhook-url` | 必須 | Slack の Incoming Webhook の URL |
| `keyword` | 任意 | `--keyword` と同じ |
| `language` | 任意 | `--language` と同じ |
| `stars` | 任意 | この GitHub ユーザーの star を使う。省略すると、workflow を動かすリポジトリの所有者の star を使う |
| `model` | 任意 | `--model` と同じ |

## 費用

Claude API の料金は、使う人が払う。
API の呼び出しは 1 回の実行につき 1 回である。
1 日 1 回動かすと、Claude Opus 5.6 で月 2.7 ドル前後、Claude Haiku 5.5（`claude-haiku-5-5`）で月 0.07 ドル前後になる見込みである。
これは 1 回の入力を 7,500 トークン、出力を 3,000 トークンと仮定した試算で、実際の料金はまだ測っていない。

## 制限

- README の英文を Claude API に送る。
- star は最新の 100 件だけを使う。
- 出題の履歴を保存しないので、同じ単語がまた出ることがある。
- organization には star がないので、organization のリポジトリで動かすときは `stars` にユーザー名を指定する。
- public リポジトリに 60 日間動きがないと、GitHub が定期実行を止める。
  - 止まったら、**Actions** タブから有効に戻せる。
- 意味と解説は Claude が書くので、間違っていることがある。

## 開発

```sh
pnpm install
pnpm start --keyword agent --language typescript
pnpm typecheck
pnpm test
```

## ライセンス

[MIT](../LICENSE)
