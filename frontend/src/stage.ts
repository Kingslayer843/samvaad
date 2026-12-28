/** Shared between the recorder, the voice player and the 3D orb. */
export type Mode = 'idle' | 'listening' | 'speaking'
export const stage: { mode: Mode; level: () => number } = { mode: 'idle', level: () => 0 }

export function setStage(mode: Mode, level: () => number = () => 0) {
  stage.mode = mode
  stage.level = level
}

/** Loudness of a live microphone stream, 0..1. Visual only, so failures are ignored. */
export function micLevel(stream: MediaStream): { level: () => number; close: () => void } {
  try {
    const context = new AudioContext()
    const analyser = context.createAnalyser()
    analyser.fftSize = 512
    context.createMediaStreamSource(stream).connect(analyser)
    void context.resume()
    const data = new Uint8Array(analyser.fftSize)
    return {
      level: () => {
        analyser.getByteTimeDomainData(data)
        const rms = Math.sqrt(data.reduce((sum, v) => sum + ((v - 128) / 128) ** 2, 0) / data.length)
        return Math.min(1, rms * 5)
      },
      close: () => void context.close(),
    }
  } catch {
    return { level: () => 0, close: () => {} }
  }
}

/** Loudness over time of a recorded clip. Decoded on the side, so playback is never rerouted. */
export async function envelope(base64: string, points = 200): Promise<number[]> {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  const context = new OfflineAudioContext(1, 1, 44100)
  const samples = (await context.decodeAudioData(bytes.buffer)).getChannelData(0)
  const size = Math.max(1, Math.floor(samples.length / points))
  const values = Array.from({ length: points }, (_, i) => {
    const part = samples.subarray(i * size, (i + 1) * size)
    return Math.sqrt(part.reduce((sum, v) => sum + v * v, 0) / (part.length || 1))
  })
  const peak = Math.max(...values) || 1
  return values.map((v) => v / peak)
}
