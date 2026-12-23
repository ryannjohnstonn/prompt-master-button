import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const BAND = {
  plugin: 'prompt-master',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

const USAGE = {
  input_tokens: 1,
  output_tokens: 1,
  cache_creation_input_tokens: 0,
  cache_read_input_tokens: 0,
}

/** A fake app: a text box, a model that answers `reply`, and the toasts. */
const app = (on: On, draft: string, reply: string | null, during?: () => string) => {
  const seen = { box: draft, toasts: [] as string[], asked: [] as string[] }
  on('session.messages', () => ({ value: [{ role: 'user', text: 'my site is acme', toolUses: [] }] }))
  on('prompt.read', () => ({ value: { text: seen.box, cursor: 0 } }))
  on('prompt.fill', (_, e) => {
    seen.box = e.text
    return { isFilled: true }
  })
  on('ui.toast', (_, e) => {
    seen.toasts.push(String(e.text))
    return { value: undefined }
  })
  on('model.complete', (_, e) => {
    seen.asked.push(e.prompt)
    if (during) seen.box = during()
    return {
      value:
        reply === null
          ? { isAnswered: false, reason: 'aborted', usage: USAGE }
          : { isAnswered: true, text: reply, usage: USAGE },
    }
  })
  return seen
}

for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
  test(`one press rewrites the box and undo restores it: ${surface}`, async ($, on) => {
    const seen = app(on, 'fix site', 'Fix the bug on my site.')
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await ui.find({ key: 'undo' })).toBeUndefined()
    await ui.press({ key: 'improve' })
    expect(seen.box).toBe('Fix the bug on my site.')
    expect(seen.asked[0]).toContain('<rough_prompt>\nfix site\n</rough_prompt>')
    expect(seen.asked[0]).toContain('my site is acme')
    await ui.press({ key: 'undo' })
    expect(seen.box).toBe('fix site')
    await ui.unmount()
  })
}

test('an empty box or a slash command asks no model', async ($, on) => {
  const seen = app(on, '  ', 'x')
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'improve' })
  seen.box = '/clear'
  await ui.press({ key: 'improve' })
  expect(seen.asked.length).toBe(0)
  expect(seen.toasts.length).toBe(2)
  await ui.unmount()
})

test('typing during the rewrite is never overwritten', async ($, on) => {
  const seen = app(on, 'fix site', 'Better.', () => 'fix site now')
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'improve' })
  expect(seen.box).toBe('fix site now')
  await ui.unmount()
})

test('a failed call leaves the box alone and the button usable', async ($, on) => {
  const seen = app(on, 'fix site', null)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'improve' })
  expect(seen.box).toBe('fix site')
  expect(seen.toasts.length).toBe(1)
  expect(await ui.find({ key: 'improve' })).toBeDefined()
  await ui.unmount()
})

test('a rewrite that loses an attachment is refused', async ($, on) => {
  const seen = app(on, 'copy [Image #1]', 'Copy the picture.')
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'improve' })
  expect(seen.box).toBe('copy [Image #1]')
  await ui.unmount()
})

const send = { wait: false, origin: { kind: 'sdk' } } as const

/** Stands for the engine taking the prompt, and records what entered. */
const inbox = (on: On) => {
  const sent: { text: string; context: readonly string[] }[] = []
  on('prompt.submit', (_, e) => {
    sent.push({ text: e.text, context: e.context ?? [] })
    return { text: e.text }
  })
  return sent
}

test('a message opening with pm: is rewritten as it is sent', async ($, on) => {
  const seen = app(on, '', 'Fix the bug on my site.')
  const sent = inbox(on)
  await $.prompt.submit({ ...send, text: 'Pm: fix site' })
  expect(seen.asked[0]).toContain('<rough_prompt>\nfix site\n</rough_prompt>')
  expect(sent[0]?.text).toBe('Fix the bug on my site.')
  expect(sent[0]?.context[0]).toContain('Prompt Master sent:')
})

test('any other message goes out untouched', async ($, on) => {
  const seen = app(on, '', 'x')
  const sent = inbox(on)
  await $.prompt.submit({ ...send, text: 'meet at 3 pm: ok?' })
  expect(sent[0]).toEqual({ text: 'meet at 3 pm: ok?', context: [] })
  expect(seen.asked.length).toBe(0)
})

test('a failed rewrite still sends the original, without pm:', async ($, on) => {
  app(on, '', null)
  const sent = inbox(on)
  await $.prompt.submit({ ...send, text: 'pm: fix site' })
  expect(sent[0]?.text).toBe('fix site')
  expect(sent[0]?.context[0]).toContain('could not rewrite')
})
