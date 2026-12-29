import { useCallback, useEffect, useRef, useState } from 'react'
import { api, type Conversation, type State } from './api'
import { useRecorder } from './useRecorder'
import Orb from './Orb'
import VoicePlayer from './VoicePlayer'

const card = 'tilt rounded-2xl border border-white/10 bg-white/[0.04] p-4 shadow-lg shadow-black/20 backdrop-blur'
const input = 'w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm outline-none focus:border-indigo-400'
const button = 'rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium hover:bg-indigo-400 disabled:opacity-40'
const languages: Record<string, string> = { 'en-IN': 'English', 'hi-IN': 'Hindi', 'bn-IN': 'Bengali', 'ta-IN': 'Tamil', 'te-IN': 'Telugu', 'gu-IN': 'Gujarati', 'kn-IN': 'Kannada', 'ml-IN': 'Malayalam', 'mr-IN': 'Marathi', 'pa-IN': 'Punjabi', 'or-IN': 'Odia' }

const channels: Record<string, { label: string; style: string }> = {
  whatsapp: { label: 'WhatsApp', style: 'bg-emerald-500/15 text-emerald-300' },
  webchat: { label: 'Web chat', style: 'bg-sky-500/15 text-sky-300' },
  voice: { label: 'Voice', style: 'bg-amber-500/15 text-amber-300' },
}

function sendOnEnter(e: React.KeyboardEvent<HTMLTextAreaElement>) {
  if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
  e.preventDefault()
  const submit = e.currentTarget.form?.querySelector<HTMLButtonElement>('button:not([type=button])')
  if (submit && !submit.disabled) submit.click()
}

function Avatar({ name }: { name: string }) {
  return <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-sm font-semibold">{name.slice(0, 1).toUpperCase()}</span>
}

export default function App() {
  const [state, setState] = useState<State | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => setState(await api<State>('/state')), [])
  useEffect(() => { refresh().catch((e) => setError(e.message)) }, [refresh])

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError('')
    try {
      await action()
      await refresh()
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }

  if (!state) return (
    <div className="p-10 text-slate-400">
      <p>{error || 'Loading…'}</p>
      {error && <button className={`${button} mt-3 text-white`} onClick={() => run(async () => {})}>Try again</button>}
    </div>
  )
  const convo = state.conversations.find((c) => c.id === selected)
  const pending = state.appointments.filter((a) => a.status === 'pending').length

  return (
    <div className="mx-auto flex min-h-screen max-w-[1500px] flex-col gap-4 p-4 lg:h-screen">
      <header className="flex flex-wrap items-center gap-6">
        <div>
          <h1 className="bg-gradient-to-r from-indigo-300 via-fuchsia-300 to-amber-200 bg-clip-text text-2xl font-bold tracking-tight text-transparent">Samvaad</h1>
          <p className="text-xs text-slate-400">{state.business.name} · speak your language, they hear theirs</p>
        </div>
        {state.mock && <span className="rounded-full bg-amber-400/15 px-3 py-1 text-xs text-amber-300">Mock mode: AI responses are fake</span>}
        <div className="ml-auto flex gap-2 text-center">
          {[['Conversations', state.conversations.length], ['Leads', state.leads.length], ['Pending', pending]].map(([label, n]) => (
            <div key={label} className="tilt min-w-24 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2"><div className="text-xl font-semibold">{n}</div><div className="text-xs text-slate-400">{label}</div></div>
          ))}
        </div>
      </header>
      {error && (
        <div role="alert" className="flex items-start gap-3 rounded-xl bg-red-500/15 px-4 py-2 text-sm text-red-300">
          <p className="flex-1">{error}</p>
          <button onClick={() => setError('')} aria-label="Dismiss error" className="hover:text-white">✕</button>
        </div>
      )}

      <main className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[320px_1fr_300px]">
        <aside className="flex min-h-0 flex-col gap-4">
          <Simulator busy={busy} convo={convo} run={run} onError={setError} onSent={setSelected} />
          <div className={`${card} flat min-h-0 flex-1 overflow-y-auto`}>
            <h2 className="mb-2 text-sm font-medium">Inbox</h2>
            {state.conversations.map((c) => (
              <button key={c.id} onClick={() => setSelected(c.id)} className={`mb-1 block w-full rounded-xl px-3 py-2 text-left ${c.id === selected ? 'bg-indigo-500/20' : 'hover:bg-white/5'}`}>
                <div className="flex items-center gap-3">
                  <Avatar name={c.customer_name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between text-sm"><span>{c.customer_name}</span><span className={`rounded-full px-2 text-[10px] leading-5 ${channels[c.channel]?.style}`}>{channels[c.channel]?.label ?? c.channel}</span></div>
                    <div className="truncate text-xs text-slate-400">{c.messages.at(-1)?.owner_text}</div>
                  </div>
                </div>
              </button>
            ))}
            {!state.conversations.length && <p className="text-xs text-slate-500">Send a message from the customer box to start.</p>}
          </div>
        </aside>

        <section className="flex min-h-[640px] flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-4 shadow-2xl shadow-indigo-950/50 backdrop-blur lg:min-h-0">
          <div className={convo ? 'h-48 shrink-0' : 'min-h-72 flex-1'}>
            <Orb busy={busy} language={convo && (languages[convo.language] ?? convo.language)} />
          </div>
          {convo ? <Thread key={convo.id} convo={convo} busy={busy} run={run} onError={setError} />
            : <p className="py-3 text-center text-sm text-slate-400">Record a voice note to watch it come alive</p>}
        </section>

        <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto">
          <div className={card}>
            <h2 className="mb-2 text-sm font-medium">Appointment requests</h2>
            {[...state.appointments].sort((x, y) => Number(y.status === 'pending') - Number(x.status === 'pending') || y.id - x.id).map((a) => (
              <div key={a.id} className="mb-3 text-sm">
                <button onClick={() => setSelected(a.conversation_id)} className="text-left hover:text-indigo-300">{state.conversations.find((c) => c.id === a.conversation_id)?.customer_name} · {a.when_text ?? 'time not given'}</button>
                {a.status === 'pending' ? (
                  <div className="mt-1 flex gap-2">
                    {(['approved', 'declined'] as const).map((status) => (
                      <button key={status} disabled={busy} onClick={() => run(async () => { await api(`/appointments/${a.id}`, 'PATCH', { status }); setSelected(a.conversation_id) })} className="rounded-lg border border-white/15 px-3 py-1 text-xs hover:bg-white/10">{status === 'approved' ? 'Approve' : 'Decline'}</button>
                    ))}
                  </div>
                ) : <p className="text-xs text-slate-400">{a.status}</p>}
              </div>
            ))}
            {!state.appointments.length && <p className="text-xs text-slate-500">None yet</p>}
          </div>
          <div className={card}>
            <h2 className="mb-2 text-sm font-medium">Leads</h2>
            {state.leads.map((l) => (
              <div key={l.id} className="mb-2 text-sm"><p>{l.name ?? 'Unknown'} {l.phone}</p><p className="text-xs text-slate-400">{l.interest}</p></div>
            ))}
            {!state.leads.length && <p className="text-xs text-slate-500">None yet</p>}
          </div>
          <BusinessForm business={state.business} busy={busy} run={run} />
        </aside>
      </main>
    </div>
  )
}

type Run = (action: () => Promise<unknown>) => Promise<boolean>

function Simulator({ busy, convo, run, onError, onSent }: { busy: boolean; convo?: Conversation; run: Run; onError: (m: string) => void; onSent: (id: number) => void }) {
  const [name, setName] = useState('Priya')
  const [channel, setChannel] = useState('whatsapp')
  const [text, setText] = useState('')
  const [fresh, setFresh] = useState(false)
  const target = fresh ? undefined : convo

  async function send(clip?: Blob, heard?: { text?: string; language?: string | null }) {
    return run(async () => {
      let result: { conversation_id: number }
      if (clip) {
        const form = new FormData()
        form.append('file', clip, clip.type.includes('mp4') ? 'note.mp4' : 'note.webm')
        form.append('customer_name', name || 'Guest')
        form.append('channel', channel)
        if (target) form.append('conversation_id', String(target.id))
        if (heard?.text) form.append('transcript', heard.text)
        if (heard?.language) form.append('language', heard.language)
        result = await api('/messages/voice', 'POST', form)
      } else {
        result = await api('/messages/text', 'POST', { text, channel, customer_name: name || 'Guest', conversation_id: target?.id })
      }
      setFresh(false)
      onSent(result.conversation_id)
    })
  }
  // A finished recording waits here until the customer listens and decides
  const [preview, setPreview] = useState<{ clip: Blob; audio: string; text?: string; language?: string | null; error?: string } | null>(null)
  const recorder = useRecorder((clip) => {
    const reader = new FileReader()
    reader.onload = async () => {
      setPreview({ clip, audio: String(reader.result).split(',')[1] })
      // Ignore the answer if this recording was deleted or replaced meanwhile
      const update = (found: object) => setPreview((p) => (p?.clip === clip ? { ...p, ...found } : p))
      const form = new FormData()
      form.append('file', clip, clip.type.includes('mp4') ? 'note.mp4' : 'note.webm')
      try {
        update(await api<{ text: string; language: string | null }>('/transcribe', 'POST', form))
      } catch (e) {
        update({ error: (e as Error).message })
      }
    }
    reader.readAsDataURL(clip)
  }, onError)
  useEffect(() => setPreview(null), [convo?.id])

  return (
    <form className={`${card} flat space-y-2`} onSubmit={async (e) => { e.preventDefault(); if (text.trim() && await send()) setText('') }}>
      <div className="flex justify-between">
        <h2 className="text-sm font-medium">Customer (simulated)</h2>
        {convo && <label className="text-xs text-slate-400"><input type="checkbox" checked={fresh} onChange={(e) => setFresh(e.target.checked)} /> new chat</label>}
      </div>
      {target ? <p className="text-xs text-slate-400">Replying as {target.customer_name}</p> : (
        <div className="flex gap-2">
          <input aria-label="Customer name" className={input} value={name} onChange={(e) => setName(e.target.value)} />
          <select aria-label="Channel" className={input} value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="whatsapp">WhatsApp</option><option value="webchat">Web chat</option><option value="voice">Voice</option>
          </select>
        </div>
      )}
      {preview ? (
        <div className="bubble rounded-xl border border-indigo-400/30 bg-indigo-500/10 p-3">
          <p className="text-xs text-slate-300">Listen before you send</p>
          <VoicePlayer key={preview.audio.length} audio={preview.audio} type={preview.clip.type.split(';')[0] || 'audio/webm'} />
          <p aria-live="polite" className={`mt-2 text-sm ${preview.error ? 'text-red-300' : preview.text ? 'text-slate-100' : 'animate-pulse text-indigo-300'}`}>
            {preview.error ?? preview.text ?? 'Transcribing…'}
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={busy || (!preview.text && !preview.error)} className={button} onClick={async () => { if (await send(preview.clip, preview)) setPreview(null) }}>Send voice note</button>
            <button type="button" disabled={busy} className={`${button} !bg-slate-700`} onClick={() => { setPreview(null); void recorder.toggle() }}>Re-record</button>
            <button type="button" disabled={busy} className="px-2 text-xs text-slate-400 hover:text-red-300" onClick={() => setPreview(null)}>Delete</button>
          </div>
        </div>
      ) : (<>
      <textarea aria-label="Customer message" className={input} rows={2} placeholder="Type in any language (Enter to send)" onKeyDown={sendOnEnter} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex gap-2">
        <button className={button} disabled={busy || !text.trim()}>Send</button>
        <button type="button" onClick={recorder.toggle} disabled={busy} className={`${button} ${recorder.recording ? '!bg-red-500' : '!bg-slate-700'}`}>{recorder.recording ? `Stop · 0:${String(recorder.seconds).padStart(2, '0')} / 0:29` : 'Record voice note'}</button>
      </div>
      </>)}
      {busy && <p className="animate-pulse text-xs text-indigo-300">Working…</p>}
    </form>
  )
}

function Thread({ convo, busy, run, onError }: { convo: Conversation; busy: boolean; run: Run; onError: (m: string) => void }) {
  const [draft, setDraft] = useState(convo.draft_owner ?? '')
  const [voice, setVoice] = useState(true)
  useEffect(() => setDraft(convo.draft_owner ?? ''), [convo.draft_owner])
  const language = languages[convo.language] ?? convo.language
  // Only voice notes that arrive while this chat is open play by themselves
  const seen = useRef(Math.max(0, ...convo.messages.map((m) => m.id)))

  const list = useRef<HTMLDivElement>(null)
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }) }, [convo.messages.length])

  return (
    <>
      <div className="mb-3 flex items-center gap-2 border-b border-white/10 pb-3 text-xs">
        <Avatar name={convo.customer_name} />
        <span className="self-center text-sm font-medium">{convo.customer_name}</span>
        <span className="rounded-full bg-white/10 px-2 py-0.5">{language}</span>
        <span className="rounded-full bg-indigo-500/20 px-2 py-0.5">{convo.intent}</span>
      </div>
      <div ref={list} className="min-h-0 flex-1 space-y-3 overflow-y-auto">
        {convo.messages.map((m) => (
          <div key={m.id} className={`bubble w-fit max-w-[80%] rounded-2xl px-4 py-2 text-sm ${m.sender === 'business' ? 'ml-auto rounded-br-sm bg-gradient-to-br from-indigo-500/35 to-fuchsia-500/20' : 'rounded-bl-sm bg-white/10'}`}>
            <p>{m.owner_text}</p>
            <p className="mt-1 text-xs text-slate-400">{m.is_voice ? '🎙 ' : ''}{m.text}</p>
            {m.audio && <VoicePlayer audio={m.audio} autoPlay={m.id > seen.current} />}
          </div>
        ))}
      </div>
      <form className="mt-3 space-y-2" onSubmit={async (e) => {
        e.preventDefault()
        await run(async () => {
          const res = await api<{ warning: string | null }>(`/conversations/${convo.id}/reply`, 'POST', { text: draft, voice })
          setDraft('')
          if (res.warning) setTimeout(() => onError(res.warning!), 0)
        })
      }}>
        <label className="text-xs text-slate-400" htmlFor="reply">{convo.draft_owner ? 'AI suggestion: edit or approve' : 'Your reply'} · will be sent in {language}</label>
        <textarea id="reply" onKeyDown={sendOnEnter} className={input} rows={2} value={draft} onChange={(e) => setDraft(e.target.value)} />
        <div className="flex items-center gap-4">
          <button className={button} disabled={busy || !draft.trim()}>Approve and send</button>
          <label className="text-xs text-slate-400"><input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} /> send as voice note</label>
        </div>
      </form>
    </>
  )
}

function BusinessForm({ business, busy, run }: { business: State['business']; busy: boolean; run: Run }) {
  const [form, setForm] = useState(business)
  const { name, profile, owner_language } = form
  return (
    <details className={`${card} flat`}>
      <summary className="cursor-pointer text-sm font-medium">Business setup</summary>
      <form className="mt-2 space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => api('/business', 'PUT', { name, profile, owner_language })) }}>
        <input aria-label="Business name" className={input} value={name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <textarea aria-label="Business details" className={input} rows={5} value={profile} onChange={(e) => setForm({ ...form, profile: e.target.value })} />
        <select aria-label="Your language" className={input} value={owner_language} onChange={(e) => setForm({ ...form, owner_language: e.target.value })}>
          <option>English</option><option>Hindi</option>
        </select>
        <button className={button} disabled={busy}>Save</button>
      </form>
    </details>
  )
}
