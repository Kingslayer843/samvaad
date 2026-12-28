import { useEffect, useRef, useState } from 'react'
import { envelope, setStage } from './stage'

const COUNT = 32
const flat = Array.from({ length: 200 }, () => 0.4)

export default function VoicePlayer({ audio, autoPlay, type = 'audio/wav' }: { audio: string; autoPlay?: boolean; type?: string }) {
  const ref = useRef<HTMLAudioElement>(null)
  const [wave, setWave] = useState(flat)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const waveRef = useRef(wave)
  waveRef.current = wave

  useEffect(() => { envelope(audio).then(setWave).catch(() => {}) }, [audio])
  // Browsers may block autoplay; the play button still works then
  useEffect(() => { if (autoPlay) ref.current?.play().catch(() => {}) }, [autoPlay])
  useEffect(() => () => setStage('idle'), [])

  function stopped() {
    setPlaying(false)
    setStage('idle')
  }

  return (
    <div className="mt-2 flex w-64 max-w-full items-center gap-3">
      <audio
        ref={ref}
        src={`data:${type};base64,${audio}`}
        onPlay={() => {
          setPlaying(true)
          setStage('speaking', () => {
            const el = ref.current
            if (!el) return 0
            const i = Math.floor((el.currentTime / (el.duration || 1)) * waveRef.current.length)
            return waveRef.current[i] ?? 0
          })
        }}
        onPause={stopped}
        onEnded={() => { setProgress(0); stopped() }}
        onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime / (e.currentTarget.duration || 1))}
      />
      <button type="button" aria-label={playing ? 'Pause voice note' : 'Play voice note'} onClick={() => (playing ? ref.current?.pause() : ref.current?.play())} className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-slate-900">
        {playing ? '❚❚' : '▶'}
      </button>
      <div aria-hidden className="flex h-8 flex-1 items-center gap-[2px]">
        {Array.from({ length: COUNT }, (_, i) => (
          <span key={i} className={`flex-1 rounded-full ${i / COUNT < progress ? 'bg-white' : 'bg-white/30'}`} style={{ height: `${15 + wave[Math.floor((i / COUNT) * wave.length)] * 85}%` }} />
        ))}
      </div>
    </div>
  )
}
