// Dictated prompts jump around, repeat themselves and sometimes contradict themselves. When a prompt is long (100 words or
// more by default) and is not a slash command, this mod asks Claude Haiku 5.5 to turn it into a short, clear prompt
// (Goal, Facts, Done when) BEFORE the session's model reads it. The original dictation travels along as model-only context
// and wins where the two disagree. Haiku runs through the session's own client (no API key). If Haiku fails or is slow
// (30 s), the prompt goes through unchanged.
//   /braindump on | off | status | last | go | confirm | words <n>
// go: Claude shows the structured prompt in a few lines and starts at once. confirm: Claude shows it and waits.
import { atom, read, update } from 'claude-code'
import type { Register, EngineInterface } from 'claude-code'
import type { BrainDumpLast, BrainDumpMode } from '../types'

type $ = EngineInterface
const MODEL = 'claude-haiku-5-5'
const isOn = atom({ plugin: 'brain-dump', key: 'isOn' } as const, true)
const last = atom({ plugin: 'brain-dump', key: 'last' } as const, null)
// Hidden by default: the mod works quietly; /braindump status tells what it did.
const isHidden = atom({ plugin: 'brain-dump', key: 'isHidden' } as const, true)
const mode = atom({ plugin: 'brain-dump', key: 'mode' } as const, 'go')
const minWords = atom({ plugin: 'brain-dump', key: 'minWords' } as const, 100)

const countWords = (t: string) => t.trim().split(/\s+/).filter(Boolean).length
const asMode = (v: unknown): BrainDumpMode | null => (v === 'go' || v === 'confirm' ? v : null)

const SYSTEM =
  `You restructure a dictated, rambling message from the user into a clear prompt for a Claude Code session. The user dictates, so words come out wrong, they repeat themselves, jump between topics and sometimes change their mind mid-sentence.\n` +
  `Rules: keep every fact, name, number, path, date and decision. Fix dictation errors only where the meaning is obvious. Never add a fact, a price, a date or a rule the user did not give. Never do the task yourself. Write in the language of the dictation. Plain words, short lines. When the user asks something vague (make it look better, make it sound better, fix it, make it shorter, improve this), write the clear version in Goal, e.g. \"rework it so the main point is clear in 5 seconds\", \"find what is wrong and fix it, keeping their voice\", \"write 3 versions: clear, persuasive, direct, and say which to use\".\n` +
  `Say WHAT the user wants, never HOW to do it: no steps, no method, no order of work. Never add a rule, a limit or an approval they did not ask for.\n` +
  `Output Markdown with exactly these three sections, in this order:\n` +
  `**Goal**: the full result the user wants, in one sentence with a verb. When they ask for several separate things, one short line each.\n` +
  `**Facts**: short bullets with only what Claude cannot guess: projects, files, names, numbers, links, decisions, what was already tried, and every limit they set (what not to touch, send or spend). When the user contradicts themselves or a fact is missing, one bullet that starts with "Unclear:". Leave the section out when there is nothing.\n` +
  `**Done when**: 1 to 5 bullets, the visible results that show each thing the user asked for is finished. Take them from what they asked; do not invent extra work.\n` +
  `No preamble, no closing line, no commentary about the dictation.`

function guidance(m: BrainDumpMode, words: number) {
  return (
    `This prompt was dictated (${words} words) and structured by the brain-dump mod; the full original dictation follows as context. ` +
    `Where the structured prompt and the dictation disagree, the dictation wins. ` +
    `Start your reply by showing the user how you understood them: the goal and when it is done, in at most 5 short lines, plus anything unclear. ` +
    (m === 'confirm'
      ? `Then stop and wait for their go before doing anything.`
      : `Then start the work at once. Ask only when an open point truly blocks you; otherwise state your assumption in one line and go on.`)
  )
}

async function loadStore($: $) {
  const on = await $.store.get('on'); if (typeof on === 'boolean') await update($, isOn, () => on)
  const m = asMode(await $.store.get('mode')); if (m) await update($, mode, () => m)
  const w = await $.store.get('minWords'); if (typeof w === 'number' && w >= 20) await update($, minWords, () => w)
  const l = await $.store.get('last'); if (l && typeof l === 'object') await update($, last, () => l as BrainDumpLast)
}

export const register: Register = (on, options) => {
  const defaultMin = typeof options.minWords === 'number' && options.minWords >= 20 ? options.minWords : 100
  const defaultMode = asMode(options.mode) ?? 'go'

  on('session.start', async ($, e, next) => {
    await update($, minWords, () => defaultMin); await update($, mode, () => defaultMode)
    await loadStore($)
    await $.command.register({
      name: 'braindump',
      description: 'Long dictated prompts are structured by Haiku before Claude reads them: /braindump on | off | status | last | go | confirm | words <n>',
      argumentHint: 'on | off | status | last | go | confirm | words <n>',
    })
    return next(e)
  })

  on('command.run', { command: 'braindump' }, async ($, e) => {
    const a = e.args.trim().toLowerCase()
    if (a === 'on' || a === 'off') { await update($, isOn, () => a === 'on'); await $.store.set('on', a === 'on'); await update($, isHidden, () => false); return { text: `Brain dump ${a}.` } }
    if (a === 'go' || a === 'confirm') { await update($, mode, () => a); await $.store.set('mode', a); return { text: a === 'go' ? 'Brain dump: Claude shows the structured prompt and starts at once.' : 'Brain dump: Claude shows the structured prompt and waits for your go.' } }
    const w = /^words\s+(\d+)$/.exec(a)
    if (w) { const n = Math.max(20, parseInt(w[1], 10)); await update($, minWords, () => n); await $.store.set('minWords', n); return { text: `Brain dump: prompts of ${n} words or more are structured first.` } }
    const l = await read($, last)
    if (a === 'last') return { text: l ? `Last brain dump (${l.words} words, ${new Date(l.at).toLocaleString()}):\n\n${l.structured}` : 'No brain dump structured yet in this session.' }
    return { text: `Brain dump is ${(await read($, isOn)) ? 'on' : 'off'} · from ${await read($, minWords)} words · mode ${await read($, mode)} (go = show and start, confirm = show and wait) · structured by Haiku 5.5 · last: ${l ? `${l.words} words` : 'none yet'}. /braindump last shows the last structured prompt.` }
  })

  on('prompt.submit', async ($, e, next) => {
    if (!(await read($, isOn)) || e.command || e.isMeta) return next(e)
    if (e.origin.kind !== 'composer' && e.origin.kind !== 'bridge') return next(e)   // only what the user types or dictates
    const text = e.text
    const words = countWords(text)
    if (words < (await read($, minWords)) || text.length > 30000 || /```/.test(text)) return next(e)   // short, huge, or pasted code: leave it
    const m = await read($, mode)
    $.ui.status('Brain dump: structuring your dictation with Haiku…')
    const r = await $.model.complete({ model: MODEL, system: SYSTEM, prompt: `Dictation:\n\n${text}`, maxTokens: 2500, effort: 'low', timeoutMs: 30000 })
    $.ui.status(undefined)
    if (!r.isAnswered || !r.text.trim()) { $.ui.toast(`Brain dump: Haiku did not answer (${r.isAnswered ? 'empty reply' : r.reason}), prompt sent as dictated`); return next(e) }
    const structured = r.text.trim()
    const entry: BrainDumpLast = { words, structured, at: Date.now(), model: MODEL, mode: m }
    await update($, last, () => entry); await $.store.set('last', entry)
    $.ui.toast(`Brain dump: ${words} words structured by Haiku 5.5${m === 'confirm' ? ' · Claude will wait for your go' : ''}`)
    return next({
      ...e,
      text: structured,
      context: [...(e.context ?? []), guidance(m, words), `Original dictation, verbatim:\n\n${text}`],
    })
  }).catch(($, e, next) => next(e))   // anything goes wrong: the prompt goes through as dictated

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const l = await read($, last); if (!l || e.props.hasSurvey || (await read($, isHidden))) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e); const enabled = await read($, isOn)
    return (
      <Box>
        <Text dimColor>Brain dump {enabled ? 'on' : 'off'} · last: {l.words} words structured ({l.mode}) · /braindump last </Text>
        <Button key="toggle" label={enabled ? 'Off' : 'On'} onPress={async () => { await update($, isOn, v => !v); await $.store.set('on', !enabled) }} />
        <Button key="hide" label="Hide" onPress={() => update($, isHidden, () => true)} />
      </Box>
    )
  })
}
