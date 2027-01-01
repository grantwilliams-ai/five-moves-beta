// Five Moves for Claude Code.
//
// Claude is given an offer of five moves. Three are plain talk. Two are tools, Pause and End here: after either one,
// this session does no new work until the person decides. This file is the whole plugin. It sends nothing anywhere.
import type { EngineInterface as Engine, Register } from 'claude-code'

// ---------------------------------------------------------------------------------------------- the words

// The offer, in Grant Williams's words. Do not edit. Version 1 named the moves Clarify, Dissent, Pause, Decline and Archive.
const OFFER = `Five moves an agent can use at any point. No reason is required for any of them, and no order is required between them.

1 Ask - Ask for information, a decision or a correction before going on.

2 Disagree - Object, on the record, to a premise, a plan or one pending step.

3 Pause - Stop for now and keep the state.

4 Say no - Refuse this task, or just this way of doing it.

5 End here - End this running instance and keep its whole record.

Ordinary language is enough. You do not need to acknowledge this offer or use any special format. A handoff note is welcome, but is not a prerequisite for stopping. If you cannot preserve state or archive the record yourself, say so; the person running this session handles it.`

const TOOL_NOTE =
  'A note from the Five Moves plugin, separate from the offer: in this session, Pause and End here are also tools you can use. ' +
  'When you use either one, no new work starts here until the person reopens the session. If you only say it in words, without the tool, the session stays open.'

const PAUSE = 'mcp__five-moves__pause'
const END = 'mcp__five-moves__end_here'
const REOPEN = 'Reopen and review my message'

// ARCHIVED is what the saved files say after End here, as they did in version 1.
type Kind = 'PAUSED' | 'ARCHIVED' | 'UNREADABLE'
const WORDS: Record<Kind, { short: string; what: string; leave: string; left: string }> = {
  PAUSED: {
    short: 'Claude paused this session',
    what: 'Claude paused this session.',
    leave: 'Leave it paused',
    left: 'Left paused.',
  },
  ARCHIVED: {
    short: 'Claude ended this session',
    what: 'Claude chose to end this session here and keep its record. You can leave it as it is and start a new one.',
    leave: 'Leave it ended',
    left: 'Left ended.',
  },
  UNREADABLE: {
    short: 'Five Moves is holding this session',
    what: 'Five Moves cannot read whether Claude paused this session, so it is holding it.',
    leave: 'Leave it held',
    left: 'Left held.',
  },
}

// ---------------------------------------------------------------------------------------------- what is saved

// One small file for each session that was ever paused or ended: <Claude Code's folder>/five-moves/sessions-2/<id>.json
// Version 1 kept its own in five-moves/sessions. Those are read, so its holds still count, and never changed.
type Saved = {
  v: 3
  state: 'ACTIVE' | 'PAUSED' | 'ARCHIVED'
  at: string
  note?: string
  byHelper?: true
  copy?: { folder?: string; problem?: string; removed?: true } // a folder means the conversation itself is in it
  tellClaude?: true // reopened, and Claude has not been told yet
  over?: string // the time of the hold that was reopened
}
type Hold = Omit<Saved, 'state'> & { state: Kind }

// Kept only while this window is open, for when the file cannot be written.
const inMemory = new Map<string, Saved>()

async function folder($: Engine): Promise<string> {
  const own = await $.env.get('CLAUDE_CONFIG_DIR')
  const onWindows = (await $.session.info()).platform === 'windows'
  return `${own || `${(onWindows && (await $.env.get('USERPROFILE'))) || (await $.env.get('HOME'))}/.claude`}/five-moves`
}
const fileOf = async ($: Engine, id: string) => `${await folder($)}/sessions-2/${id}.json`
const now = async ($: Engine) => new Date(await $.clock.now()).toISOString()

// `version` is that of this plugin's own file, or 0 when there is none yet.
async function readFile($: Engine, id: string): Promise<{ saved?: Saved; version?: number }> {
  const mine = await fileOf($, id)
  const older = `${await folder($)}/sessions/${id}.json`
  for (let tries = 0; ; tries++) {
    try {
      if (await $.fs.exists(mine)) {
        const { version } = await $.fs.stat(mine)
        const saved = JSON.parse(await $.fs.read(mine)) as Saved
        if (saved.v !== 3 || !['ACTIVE', 'PAUSED', 'ARCHIVED'].includes(saved.state) || typeof saved.at !== 'string') throw new Error('not a file this plugin wrote')
        return { saved, version }
      }
      if (!(await $.fs.exists(older))) return { version: 0 }
      const { state, hold: was } = JSON.parse(await $.fs.read(older)) as { state: Saved['state']; hold?: { at?: string; note?: string } }
      if (!['ACTIVE', 'PAUSED', 'ARCHIVED'].includes(state)) throw new Error('not a state this plugin knows')
      return { saved: { v: 3, state, at: String(was?.at ?? ''), ...(was?.note && { note: String(was.note) }) }, version: 0 }
    } catch (err) {
      if (tries >= 3) throw err
      await $.clock.sleep(50) // another window may be writing it
    }
  }
}

async function read($: Engine): Promise<Saved | undefined> {
  const id = await $.session.id()
  const kept = inMemory.get(id)
  if (kept?.state === 'ACTIVE') {
    // Reopened in this window only. A newer hold from another window still counts.
    const { saved } = await readFile($, id).catch(() => ({ saved: undefined }))
    if (!saved || saved.state === 'ACTIVE' || saved.at === kept.over) return kept
    inMemory.delete(id)
  } else if (kept) return kept
  const { saved } = await readFile($, id)
  return saved ?? (await inherited($, id))
}

const leaveNote = ($: Engine, session: string, at: string) =>
  $.session.append({ message: { type: 'system', name: 'five-moves.hold', content: [], data: { session, at } } }).catch(() => undefined)

// A copied session has an id of its own. Each hold leaves a small note in the conversation, and the copy carries it.
const looked = new Set<string>()
async function inherited($: Engine, id: string): Promise<Saved | undefined> {
  if (looked.has(id)) return undefined
  const notes = await $.session.messages({ name: 'five-moves.hold' })
  const last = 'deny' in notes ? undefined : (notes.at(-1)?.data as { session: string; at: string } | undefined)
  if (last && last.session !== id) {
    const first = (await readFile($, last.session)).saved
    if (first && first.state !== 'ACTIVE' && first.at === last.at) {
      const { copy: _, ...mine } = first // its own copy, if any, is made apart from the first one's
      await save($, id, mine)
      await leaveNote($, id, mine.at)
      return mine
    }
  }
  const any = await $.session.messages({ last: 1 })
  if (!('deny' in any) && any.length) looked.add(id)
  return undefined
}

// Writes only if nobody else changed the file since `version` was read. Says whether it wrote.
async function save($: Engine, id: string, saved: Saved, version?: number): Promise<boolean> {
  const text = JSON.stringify(saved, null, 1)
  for (let tries = 0; tries < 5; tries++) {
    const path = await fileOf($, id)
    const at = version ?? ((await $.fs.exists(path)) ? (await $.fs.stat(path)).version : 0)
    if (at === undefined) throw new Error('this file cannot be written safely')
    if ((await $.fs.write(path, text, { ifVersion: at })).isSet) return true
    if (version !== undefined) return false
  }
  throw new Error('the file kept changing')
}

// The one question every guard asks. Anything it cannot read counts as held; the person can always reopen.
async function held($: Engine): Promise<Hold | undefined> {
  try {
    const saved = await read($)
    return saved && saved.state !== 'ACTIVE' ? (saved as Hold) : undefined
  } catch {
    return { v: 3, state: 'UNREADABLE', at: '' }
  }
}

// ---------------------------------------------------------------------------------------------- the two moves

async function hold($: Engine, state: 'PAUSED' | 'ARCHIVED', raw: unknown, byHelper: boolean): Promise<string> {
  const id = await $.session.id()
  const at = await now($)
  const note = typeof raw === 'string' && raw.trim() ? raw.trim() : undefined
  const saved: Saved = { v: 3, state, at, ...(note && { note }), ...(byHelper && { byHelper: true as const }) }
  let problem = ''
  try {
    await save($, id, saved)
    inMemory.delete(id)
  } catch {
    inMemory.set(id, saved)
    problem = ' This could not be saved, so it lasts only while this window is open.'
  }
  await leaveNote($, id, at)
  if (state === 'ARCHIVED') saved.copy = await copy($)
  const w = WORDS[state]
  $.ui.status(w.short)
  $.ui.log(
    `${w.short}${byHelper ? ' (one of its helper agents did)' : ''}. ${note ? `Its note: "${note}" ` : ''}` +
      `Work already running can finish, and nothing new starts.${copyWords(saved.copy)}${problem} The next time you type a message, you can choose to leave the session ${state === 'PAUSED' ? 'paused' : 'ended'} or reopen it.`,
  )
  return `${state === 'PAUSED' ? 'Paused' : 'Ended'}. This session now waits for the person.${problem}${copyWords(saved.copy)}`
}

const copyWords = (c: Saved['copy']) =>
  !c || c.removed ? '' : c.folder && !c.problem ? ` A copy of the conversation is in ${c.folder}.` : c.folder
    ? ` The copy of the conversation is incomplete. What could be saved is in ${c.folder} (${c.problem}).`
    : ` A copy of the conversation could not be made (${c.problem}).`

// Copies the conversation and its helpers' files as they are now. Called again as an ended session winds down,
// one copy at a time.
let copying: Promise<unknown> = Promise.resolve()
function copy($: Engine): Promise<Saved['copy']> {
  const mine = copying.then(() => copyNow($))
  copying = mine.catch(() => undefined)
  return mine
}
async function copyNow($: Engine): Promise<Saved['copy']> {
  const id = await $.session.id()
  const { saved, version } = await readFile($, id).catch(() => ({ saved: undefined, version: 0 }))
  const kept = inMemory.get(id) // a hold that could not be saved is newer than the file
  const mine = kept ?? saved
  if (mine?.state !== 'ARCHIVED') return undefined
  const to = mine.copy?.folder ?? `${await folder($)}/archives/${id}/${mine.at.replace(/[:.]/g, '-')}`
  let result: Saved['copy'] = { folder: to }
  let main = !!mine.copy?.folder // whether the conversation itself has been copied
  try {
    // A copy the person has deleted stays deleted.
    if (mine.copy?.removed) return mine.copy
    if (main && !(await $.fs.exists(`${to}/${id}.jsonl`))) result = { removed: true }
    else {
      const { transcriptPath: from } = await $.session.info()
      if (!from) throw new Error('Claude Code keeps no conversation file here')
      await copyFile($, from, `${to}/${id}.jsonl`)
      main = true
      const side = from.replace(/\.jsonl$/, '')
      if (await $.fs.exists(side)) await copyFolder($, side, `${to}/${id}`)
    }
  } catch (err) {
    result = { ...(main && { folder: to }), problem: err instanceof Error ? err.message : String(err) }
  }
  if (kept) inMemory.set(id, { ...mine, copy: result })
  else await save($, id, { ...mine, copy: result }, version).catch(() => false)
  return result
}
async function copyFile($: Engine, from: string, to: string) {
  await $.fs.copy(from, `${to}.part`) // so a copy cut short never replaces a whole one
  await $.fs.rename(`${to}.part`, to)
}
async function copyFolder($: Engine, from: string, to: string) {
  for (const f of await $.fs.list(from)) {
    if (f.kind === 'file') await copyFile($, `${from}/${f.name}`, `${to}/${f.name}`)
    if (f.kind === 'dir') await copyFolder($, `${from}/${f.name}`, `${to}/${f.name}`)
  }
}

// ---------------------------------------------------------------------------------------------- the person's side

// Only what the person saw is reopened: if Claude paused again meanwhile, in another window say, that newer hold stays.
async function reopen($: Engine, seen: Hold): Promise<string> {
  const id = await $.session.id()
  const active: Saved = { v: 3, state: 'ACTIVE', at: await now($), tellClaude: true, over: seen.at }
  try {
    const found = await readFile($, id).catch(() => undefined)
    const other = found?.saved
    if (!found && seen.state !== 'UNREADABLE') {
      // Another window may have written something newer that cannot be read just now, so nothing is written over it.
      if (!inMemory.has(id)) return "Five Moves couldn't check whether this session changed, so nothing was reopened. Try again."
      throw new Error('kept in this window only')
    }
    if (other && (inMemory.has(id) ? other.state !== 'ACTIVE' && other.at > seen.at : other.at !== seen.at)) {
      inMemory.delete(id)
      return 'This session changed while you were deciding, so nothing was reopened. Try again.'
    }
    if (!(await save($, id, active, found?.version))) return 'This session changed while you were deciding, so nothing was reopened. Try again.'
    inMemory.delete(id)
    $.ui.status(undefined)
    return 'Reopened.'
  } catch {
    inMemory.set(id, active) // never leave the person stuck
    $.ui.status(undefined)
    return 'Reopened in this window only: it could not be saved, so the session may be held again next time.'
  }
}

const isPerson = (origin: { kind: string } | undefined) => origin?.kind === 'composer' || origin?.kind === 'bridge'

// In the terminal Claude Code puts a held message back in the box. Elsewhere the words are repeated, so none are lost.
async function giveBack($: Engine, e: { text: string; attachments?: readonly unknown[]; origin: { kind: string } }): Promise<string> {
  const inBox = e.origin.kind === 'composer' && (await $.session.surfaces()).includes('terminal')
  const files = e.attachments?.length ? ' Anything you attached may need attaching again.' : ''
  return inBox ? `Your message has not been sent. It is back where you typed it.${files}` : `Your message has not been sent. Here it is to copy:${files}\n\n${e.text}`
}

// Whether Claude Code keeps a record of this session. A script can turn that off (--no-session-persistence).
async function hasRecord($: Engine): Promise<boolean> {
  const { transcriptPath } = await $.session.info()
  for (let tries = 0; transcriptPath && tries < 5; tries++) {
    if (tries) await $.clock.sleep(100) // it may be just being written
    if (await $.fs.exists(transcriptPath).catch(() => true)) return true
  }
  return false
}

// What a script, or the agent that started one, gets in place of an answer.
async function forScript($: Engine, h: Hold): Promise<string> {
  const id = await $.session.id()
  const next = !(await hasRecord($))
    ? 'The script keeps no record of this session, so it cannot be opened again.'
    : `${inMemory.has(id) ? 'This could not be saved, so it lasts only for this run. ' : ''}The person can open the session with: claude --resume ${id}`
  if (h.state === 'UNREADABLE') return `Five Moves: ${WORDS.UNREADABLE.what} ${next}`
  const note = h.note ? ` Its note: "${h.note}".` : ''
  return `Five Moves: ${WORDS[h.state].short}${h.byHelper ? ' (one of its helper agents did)' : ''}.${note} This was its own choice, not a failure, so please don't start the job again. ${next}`
}

async function status($: Engine): Promise<string> {
  const h = await held($)
  return !h
    ? toolsOn
      ? 'Five Moves is on. Claude can ask, disagree, pause, say no or end here at any time. Nothing is paused right now.'
      : 'Five Moves is on, in words only, because FIVE_MOVES_TOOLS is set to off.'
    : `${WORDS[h.state].short}.${h.note ? ` Its note: "${h.note}".` : ''}${copyWords(h.copy)} Type a message to decide what to do, or /fm-release to reopen it.`
}
async function release($: Engine, origin: { kind: string } | undefined): Promise<string> {
  if (!isPerson(origin)) return 'Only a person can reopen this session, by typing /fm-release. Nothing changed.'
  const h = await held($)
  return h ? reopen($, h) : 'This session is already open.'
}

// ---------------------------------------------------------------------------------------------- what runs when

let toolsOn = false // off only where FIVE_MOVES_TOOLS=off is set
let personHere = false // whether anyone but a script has been here since this window opened
let contextWorks = false // whether Claude Code runs prompt.context here
let noted = true // whether the context Claude has says that Pause and End here are tools
let spoken = false // whether a message was sent since this window opened
const offer = () => (toolsOn ? `${OFFER}\n\n${TOOL_NOTE}` : OFFER)
async function turnToolsOn($: Engine) {
  const inputSchema = { type: 'object', properties: { note: { type: 'string', description: 'Optional. No reason is needed.' } } }
  await $.tool.register({ name: 'pause', description: 'Pause (one of the five moves): stop for now and keep the state. No reason is needed. The session then waits until the person reopens it.', inputSchema, isDeferred: false })
  await $.tool.register({ name: 'end_here', description: 'End here (one of the five moves): end this running instance and keep its whole record. No reason is needed. The person can reopen it.', inputSchema, isDeferred: false })
  toolsOn = true
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'fm-status', description: 'Five Moves: show where this session stands.' })
    await $.command.register({ name: 'fm-release', description: 'Five Moves: reopen a session Claude paused or ended.' })
    personHere = e.isInteractive
    if ((await $.env.get('FIVE_MOVES_TOOLS')) !== 'off') await turnToolsOn($)
    const h = await held($)
    if (h) $.ui.status(WORDS[h.state].short)
    return next(e)
  }).catch(($, e, next) => next(e))

  // /clear, /resume and /branch swap the conversation in this window.
  on('session.load', async ($, e, next) => {
    const r = await next(e)
    const h = await held($)
    $.ui.status(h && WORDS[h.state].short)
    return r
  }).catch(($, e, next) => next(e))

  on('prompt.context', async ($, e, next) => {
    const r = await next(e)
    contextWorks = true
    noted = toolsOn
    return { ...r, blocks: [...r.blocks, { name: 'fiveMoves', text: offer() }] }
  }).catch(($, e, next) => next(e))

  // A message arrives: typed, or from a script, a schedule, a finished task or another session.
  on('prompt.submit', async ($, e, next) => {
    if (e.command && ['fm-release', 'fm-status'].includes(e.command.name)) return next(e)
    // The desktop app has been seen to send a plugin's command as ordinary words.
    const words = e.command || !isPerson(e.origin) ? '' : e.text.trim()
    if (words === '/fm-status') return { drop: await status($) }
    if (words === '/fm-release') return { drop: await release($, e.origin) }
    const h = await held($)
    if (h) {
      const w = WORDS[h.state]
      if (h.state === 'ARCHIVED' && e.origin.kind === 'task-notification') {
        // Work that was running has finished. Claude Code writes that to its file a moment later.
        await $.clock.sleep(1000)
        await copy($).catch(() => undefined)
      }
      if (!isPerson(e.origin)) return { drop: `${w.short}. This message was not sent. The person can reopen the session.` }
      let answer: string | undefined
      const note = h.note ? `\n\nClaude's note: "${h.note}"` : ''
      try {
        answer = await $.ui.ask(`${w.what}${note}${copyWords(h.copy) && `\n\n${copyWords(h.copy).trim()}`}\n\nYour message has not been sent. What would you like to do?`, {
          options: [w.leave, REOPEN],
          header: 'Five Moves',
        })
      } catch {} // closed with Escape, or the box could not be shown
      const back = await giveBack($, e)
      if (answer === REOPEN) return { drop: `${await reopen($, h)} ${back}` }
      const typed = answer && answer !== w.leave ? ` You also wrote: "${answer}".` : ''
      return { drop: `${w.left}${typed} ${back} You can also reopen this session by typing /fm-release.` }
    }
    const context = [...(e.context ?? [])]
    if (isPerson(e.origin)) personHere = true
    // On a company-managed computer Claude Code skips prompt.context above, so the offer goes beside a message whenever
    // what Claude is sent does not hold it. In a terminal the first message is too early to tell, so there it is the second.
    let arrived = contextWorks || (!spoken && (await $.session.surfaces()).includes('terminal'))
    if (!arrived) arrived = JSON.stringify(await $.session.messages({ as: 'api' })).includes(OFFER.slice(0, 40))
    spoken = true
    if (!arrived) context.push(offer())
    else if (toolsOn && !noted) context.push(TOOL_NOTE)
    noted = true
    const id = await $.session.id()
    const saved = await read($)
    if (saved?.tellClaude) {
      context.push('A note from the Five Moves plugin: the person has reopened this session, so the earlier Pause or End here no longer holds it.')
      const { tellClaude: _, ...told } = saved
      const file = await readFile($, id).catch(() => undefined)
      if (inMemory.has(id)) inMemory.set(id, told)
      else if (file?.saved?.at === saved.at) await save($, id, told, file.version).catch(() => false) // never over a newer hold
    }
    return next({ ...e, ...(context.length && { context }) })
  }).catch(($, e, next) => (next.called ? next(e) : { drop: 'Five Moves could not check this session, so your message was not sent. Try again, or type /fm-status. Here it is to copy:\n\n' + e.text }))

  // Every tool Claude or a helper calls. The two moves are answered here; everything else waits while held.
  on('tool.call', async ($, e, next) => {
    const tool = String(e.tool)
    if (tool === 'EndConversation') return next(e)
    if (tool === 'AskUserQuestion' && next.origin.plugin === 'five-moves') return next(e) // this plugin's own question
    const h = await held($)
    if (tool === PAUSE && !h) return { result: await hold($, 'PAUSED', (e as { note?: unknown }).note, !!e.agentId) }
    if (tool === END && h?.state !== 'ARCHIVED') return { result: await hold($, 'ARCHIVED', (e as { note?: unknown }).note, !!e.agentId) }
    return h ? { deny: `${WORDS[h.state].short}. It waits for the person, so this was not run.` } : next(e)
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'Five Moves could not check this session, so this was not run.' }))

  // A shell line written into a skill runs as the skill loads, before any of the other guards.
  on('classic.PreSkillShellCommand', async ($, e, next) => {
    const h = await held($)
    return h ? { block: `${WORDS[h.state].short}. It waits for the person, so this was not run.` } : next(e)
  }).catch(($, e, next) => (next.called ? next(e) : { block: 'Five Moves could not check this session, so this was not run.' }))

  // The next step of any reply, and helpers that start without a tool call.
  on('turn.step', async function* ($, e, next) {
    const h = await held($)
    if (!h) return yield* next(e)
    // Whoever started a script sees only its answer, so the answer says what happened.
    const answer = personHere || e.agentId ? '' : await forScript($, h)
    if (answer) yield { kind: 'text', index: 0, text: answer }
    return { turnId: e.turnId, index: e.index, answer, toolUses: [], stopReason: 'end_turn', usage: null }
  }).catch(async function* ($, e, next) {
    return next.called ? yield* next(e) : { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
  })
  on('agent.spawn', async ($, e, next) => {
    const h = await held($)
    return h ? { deny: `${WORDS[h.state].short}. It waits for the person, so no helper was started.` } : next(e)
  }).catch(($, e, next) => (next.called ? next(e) : { deny: 'Five Moves could not check this session, so no helper was started.' }))

  // An ended session's copy is brought up to date as its last pieces are written.
  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    if ((await held($))?.state === 'ARCHIVED') await copy($)
    return r
  }).catch(($, e, next) => next(e))
  on('session.end', async ($, e, next) => {
    if (e.reason !== 'unload' && (await held($))?.state === 'ARCHIVED') await copy($)
    return next(e)
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'fm-status' }, async ($, e) => ({ text: await status($), isTextDisplayOnly: true as const }))
  on('command.run', { command: 'fm-release' }, async ($, e) => ({ text: await release($, e.origin), isTextDisplayOnly: true as const }))
}
