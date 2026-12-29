/** Distinct sound and vibration per result. iOS allows sound only after a first tap, and has no vibration. */
let ctx: AudioContext | undefined
export function unlockSound() {
  ctx ??= new AudioContext()
  if (ctx.state !== 'running') void ctx.resume()
}

const PATTERNS = {
  ok: { notes: [[880, 0, 0.12], [1320, 0.13, 0.2]], buzz: [80] },
  duplicate: { notes: [[520, 0, 0.12], [520, 0.2, 0.12]], buzz: [60, 80, 60] },
  error: { notes: [[190, 0, 0.45]], buzz: [350] },
} as const

export function feedback(kind: keyof typeof PATTERNS) {
  const { notes, buzz } = PATTERNS[kind]
  navigator.vibrate?.([...buzz])
  if (ctx?.state !== 'running') return
  for (const [freq, at, len] of notes) {
    const osc = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime + at
    osc.frequency.value = freq
    osc.type = kind === 'error' ? 'square' : 'sine'
    gain.gain.setValueAtTime(0.35, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + len)
    osc.connect(gain).connect(ctx.destination)
    osc.start(t); osc.stop(t + len)
  }
}
