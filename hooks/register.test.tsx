import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

type On = Parameters<TestBody>[1]
type Sent = { text: string; context?: string[] }
const LONG = Array.from({ length: 120 }, (_, i) => `word${i}`).join(' ')
const CLEAN = '**Goal**: Fix the page.'

// Every $ call the mod makes is answered here: no real model, no real storage.
function fake(on: On, reply: object, store: Record<string, unknown> = {}) {
  const sent: Sent[] = []
  const calls = { model: 0 }
  on('session.start', async ($, e) => ({ cwd: e.cwd }) as never)
  on('command.register', async () => ({ value: undefined }) as never)
  on('store.get', async ($, e) => ({ value: store[(e as { key: string }).key] }) as never)
  on('store.set', async () => ({ value: undefined }) as never)
  on('model.complete', async () => { calls.model += 1; return { value: reply } as never })
  on('prompt.submit', async ($, e) => { sent.push(e as unknown as Sent); return { text: e.text } as never })
  return { sent, calls }
}

async function send($: Parameters<TestBody>[0], on: On, text: string) {
  const clock = mock.clock(on, { now: Date.UTC(2026, 11, 31) })
  await $.session.start({ source: 'startup', cwd: '/tmp/demo', surface: 'terminal', isInteractive: true } as never)
  await $.prompt.submit({ text, wait: false, origin: { kind: 'composer' } } as never)
  await clock.settle()
}

const ok = { isAnswered: true, text: CLEAN, usage: {} }

test('a long prompt is rewritten and the original travels along', async ($, on) => {
  const w = fake(on, ok)
  await send($, on, LONG)
  expect(w.sent[0].text, 'rewritten').toBe(CLEAN)
  expect((w.sent[0].context ?? []).join('\n'), 'original kept').toContain(LONG)
})

test('a short prompt is left alone', async ($, on) => {
  const w = fake(on, ok)
  await send($, on, 'fix the title')
  expect(w.sent[0].text, 'unchanged').toBe('fix the title')
  expect(w.calls.model, 'no Haiku call').toBe(0)
})

test('when Haiku fails, the prompt goes through unchanged', async ($, on) => {
  const w = fake(on, { isAnswered: false, reason: 'timeout' })
  await send($, on, LONG)
  expect(w.calls.model, 'Haiku was asked').toBe(1)
  expect(w.sent[0].text, 'unchanged').toBe(LONG)
})

test('confirm mode tells Claude to wait', async ($, on) => {
  const w = fake(on, ok, { mode: 'confirm' })
  await send($, on, LONG)
  expect((w.sent[0].context ?? []).join('\n'), 'wait instruction').toContain('wait for their go')
})
