import { useRef, useState } from 'react'

const bars = Array.from({ length: 32 }, (_, i) => 30 + ((i * 37) % 70))

export default function VoicePlayer({ audio }: { audio: string }) {
  const ref = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)

  return (
    <div className="mt-2 flex w-64 max-w-full items-center gap-3">
      <audio
        ref={ref}
        src={`data:audio/wav;base64,${audio}`}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setProgress(0)}
        onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime / (e.currentTarget.duration || 1))}
      />
      <button type="button" aria-label={playing ? 'Pause voice note' : 'Play voice note'} onClick={() => (playing ? ref.current?.pause() : ref.current?.play())} className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-slate-900">
        {playing ? '❚❚' : '▶'}
      </button>
      <div aria-hidden className="flex h-8 flex-1 items-center gap-[2px]">
        {bars.map((height, i) => (
          <span key={i} className={`flex-1 rounded-full ${i / bars.length < progress ? 'bg-white' : 'bg-white/30'}`} style={{ height: `${height}%` }} />
        ))}
      </div>
    </div>
  )
}
