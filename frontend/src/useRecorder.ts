import { useEffect, useRef, useState } from 'react'
import { micLevel, setStage } from './stage'

export function useRecorder(onDone: (clip: Blob) => void, onError: (message: string) => void) {
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const ref = useRef<MediaRecorder | null>(null)
  const starting = useRef(false) // a double click must not open the mic twice

  useEffect(() => {
    if (!recording) return
    setSeconds(0)
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [recording])

  async function toggle() {
    if (ref.current) return ref.current.stop()
    if (starting.current) return
    starting.current = true
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      const chunks: Blob[] = []
      const meter = micLevel(stream)
      // Saaras REST accepts up to 30 s
      const limit = setTimeout(() => recorder.state === 'recording' && recorder.stop(), 29000)
      recorder.ondataavailable = (e) => chunks.push(e.data)
      recorder.onstop = () => {
        clearTimeout(limit)
        meter.close()
        setStage('idle')
        stream.getTracks().forEach((t) => t.stop())
        ref.current = null
        setRecording(false)
        onDone(new Blob(chunks, { type: recorder.mimeType }))
      }
      recorder.start()
      setStage('listening', meter.level)
      ref.current = recorder
      setRecording(true)
    } catch {
      onError('Microphone access was blocked. Allow it in the browser and try again.')
    } finally {
      starting.current = false
    }
  }
  return { recording, seconds, toggle }
}
