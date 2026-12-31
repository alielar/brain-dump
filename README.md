# brain-dump

A mod for Claude Code, for people who dictate their prompts.

Spoken prompts are long. They repeat themselves, jump between topics and change direction halfway. When you send a prompt of 100 words or more, brain-dump asks Claude Haiku 5.5 to rewrite it in three parts before your main model reads it:

- **Goal**: the result you want
- **Facts**: names, files, numbers, limits, and anything unclear
- **Done when**: how you can see it is finished

Your original words are sent along too. If the two versions disagree, Claude is told to follow your original words. If Haiku fails or takes more than 30 seconds, your prompt goes through unchanged.

Short prompts, slash commands, prompts that contain a code block and prompts over 30,000 characters are left alone.

## Install

You need a version of Claude Code that supports mods. This mod was tested with 2.1.309.

```bash
claude plugin marketplace add alielar/brain-dump
```

```bash
claude plugin install brain-dump@brain-dump
```

Then open a new chat.

## Commands

| Command | What it does |
|---|---|
| `/braindump on` or `off` | Turns it on or off |
| `/braindump status` | Shows the current settings |
| `/braindump last` | Shows the last rewritten prompt |
| `/braindump go` | Claude shows how it understood you, then starts (default) |
| `/braindump confirm` | Claude shows how it understood you, then waits |
| `/braindump words 150` | Changes the minimum length (20 or more) |

## Cost and privacy

Each long prompt makes one extra Haiku call through your own Claude Code session. It needs no separate API key, and it counts towards your usage. The mod contacts no other service. It keeps the last rewritten prompt in the plugin's own storage so `/braindump last` can show it.

## Test

```bash
claude plugin test .
```

## Credit

The idea comes from a Claude Code guide by [Ben AI](https://www.benai.co). This is a separate version, built with Claude Code.

## Licence

MIT
