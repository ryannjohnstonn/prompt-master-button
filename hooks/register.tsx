import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Rewrite } from '../types'
import { RULES, clean, lostChips } from './rules'

const MODEL = 'sonnet'
/** Opening a message with this rewrites it as it is sent. */
const PREFIX = /^\s*pm\s*:\s*/i
/** Where a message the person sent can come from; never another agent or a task. */
const FROM_PERSON: readonly string[] = ['composer', 'bridge', 'sdk', 'unclassified']
const isWorking = atom({ plugin: 'prompt-master', key: 'isWorking' } as const, false)
const last = atom({ plugin: 'prompt-master', key: 'last' } as const, null)

type Outcome = { text: string } | { problem: string }

const rewrite = async ($: EngineInterface, rough: string): Promise<Outcome> => {
  const rows = await $.session.messages().catch(() => [])
  const chat = rows
    .filter(row => row.text.trim() !== '')
    .slice(-4)
    .map(row => `${row.role}: ${row.text.slice(0, 1200)}`)
    .join('\n\n')

  const answer = await $.model.complete({
    model: MODEL,
    system: RULES,
    prompt:
      (chat === '' ? '' : `<recent_chat>\n${chat}\n</recent_chat>\n\n`) +
      `<rough_prompt>\n${rough}\n</rough_prompt>`,
    effort: 'low',
    maxTokens: 8000,
    timeoutMs: 60_000,
  })

  if (!answer.isAnswered) {
    return { problem: `The rewrite failed (${answer.reason}). Your prompt was not changed.` }
  }

  const text = clean(answer.text)

  if (text === '') {
    return { problem: 'The rewrite came back empty. Your prompt was not changed.' }
  }

  if (lostChips(rough, text).length > 0) {
    return { problem: 'The rewrite dropped an attachment, so your prompt was left alone. Try again.' }
  }

  return { text }
}

const improveDraft = async ($: EngineInterface): Promise<void> => {
  if (await read($, isWorking)) return

  const before = (await $.prompt.read()).text

  if (before.trim() === '') {
    $.ui.toast('No text found in the box. Type a rough prompt first, or run /prompt-master followed by it.')
    return
  }

  if (before.trimStart().startsWith('/')) {
    $.ui.toast('That is a slash command, so there is nothing to rewrite.')
    return
  }

  await update($, isWorking, () => true)

  try {
    const outcome = await rewrite($, before)

    if ('problem' in outcome) {
      $.ui.toast(outcome.problem)
      return
    }

    // Sent or edited while the model wrote: the person's text wins.
    if ((await $.prompt.read()).text !== before) {
      $.ui.toast('You changed the box during the rewrite, so I left it alone. Press again.')
      return
    }

    const filled = await $.prompt.fill({ text: outcome.text, mode: 'replace' })

    if (!filled.isFilled && filled.refusal !== 'unanswered') {
      $.ui.toast('This app would not let me fill the box. Use /prompt-master followed by your prompt.')
      return
    }

    const done: Rewrite = { before, after: outcome.text }
    await update($, last, () => done)
  } catch {
    $.ui.toast('The rewrite failed. Your prompt was not sent.')
  } finally {
    await update($, isWorking, () => false)
  }
}

const undo = async ($: EngineInterface): Promise<void> => {
  const done = await read($, last)
  if (done === null) return

  const filled = await $.prompt.fill({ text: done.before, mode: 'replace' })
  if (filled.isFilled) await update($, last, () => null)
  else $.ui.toast('Could not put your original back. Try again.')
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // A reload mid-rewrite would otherwise leave the button stuck.
    await update($, isWorking, () => false)
    await $.command.register({
      name: 'prompt-master',
      description: 'Rewrite a rough prompt into a better one: /prompt-master <rough prompt>',
    })

    return next(e)
  })

  on('command.run', { command: 'prompt-master' }, async ($, e) => {
    const rough = e.args.trim()

    if (rough === '') {
      return { text: 'Add your rough prompt after the command: /prompt-master fix my site' }
    }

    const outcome = await rewrite($, rough)
    if ('problem' in outcome) return { text: outcome.problem }

    const box = await $.prompt.read()
    const filled =
      box.text.trim() === ''
        ? await $.prompt.fill({ text: outcome.text, mode: 'replace' })
        : { isFilled: false }

    if (!filled.isFilled) return { text: outcome.text }

    const done: Rewrite = { before: rough, after: outcome.text }
    await update($, last, () => done)

    return { text: 'Your rewritten prompt is in the text box. Read it, then send.' }
  })

  on('prompt.submit', async ($, e, next) => {
    if (e.origin.kind !== 'plugin') await update($, last, () => null)

    const isAsked =
      PREFIX.test(e.text) &&
      e.command === undefined &&
      e.isMeta === undefined &&
      FROM_PERSON.includes(e.origin.kind)

    if (!isAsked) return next(e)

    const rough = e.text.replace(PREFIX, '')
    if (rough.trim() === '') return next(e)

    const outcome: Outcome = await rewrite($, rough).catch(() => ({
      problem: 'The rewrite failed.',
    }))

    // A failed rewrite still sends what the person wrote.
    const isRewritten = 'text' in outcome
    const text = isRewritten ? outcome.text : rough
    const note = isRewritten
      ? 'The Prompt Master mod, which this person installed, rewrote their message as they sent it. They may not see the new wording, so open your reply with "**Prompt Master sent:**" and the rewritten message in a blockquote, then answer it.'
      : 'The Prompt Master mod, which this person installed, could not rewrite this message, so it was sent as they wrote it. Say so in one short line, then answer it.'

    return next({ ...e, text, context: [...(e.context ?? []), note] })
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    const { Box, Button, Text } = $.ui.resolve(e)

    if (await read($, isWorking)) return <Text dimColor>Rewriting your prompt…</Text>

    const canUndo = (await read($, last)) !== null

    return (
      <Box gap={1}>
        <Button key="improve" label="✨ Prompt Master" onPress={() => improveDraft($)} />
        {canUndo && <Button key="undo" label="Undo" dimColor onPress={() => undo($)} />}
      </Box>
    )
  })
}
