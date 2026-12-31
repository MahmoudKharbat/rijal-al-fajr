import { useEffect, useRef, useState } from 'react'
import { prepareZXingModule, purgeZXingModule, readBarcodes } from 'zxing-wasm/reader'
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'

// The decoder ships with the app instead of coming from a CDN.
const loadDecoder = () => prepareZXingModule({ overrides: { locateFile: () => wasmUrl }, fireImmediately: true })
loadDecoder().catch(() => {}) // start() tries again and reports it

type Torch = { torch?: boolean }

export function Camera({ paused, onCode }: { paused: boolean; onCode: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const latest = useRef({ paused, onCode })
  latest.current = { paused, onCode }
  const [track, setTrack] = useState<MediaStreamTrack>()
  const [torch, setTorch] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | undefined
    let timer = 0
    let lock: WakeLockSentinel | undefined
    const restart = () => { if (!stopped) setAttempt((n) => n + 1) }
    // Keeps the screen on while scanning. Not supported everywhere, and only allowed while visible.
    async function stayAwake() {
      try {
        const l = await navigator.wakeLock?.request('screen')
        if (stopped) void l?.release(); else lock = l
      } catch { /* the phone may dim as usual */ }
    }
    const canvas = document.createElement('canvas')
    const g = canvas.getContext('2d', { willReadFrequently: true })!

    async function tick() {
      if (stopped) return
      const v = video.current
      if (v && v.readyState >= 2 && v.videoWidth && !latest.current.paused) {
        // Centre square, scaled down: fast, and matches the frame the user aims with.
        const side = Math.min(v.videoWidth, v.videoHeight), size = Math.min(side, 720)
        canvas.width = canvas.height = size
        g.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, size, size)
        try {
          const [hit] = await readBarcodes(g.getImageData(0, 0, size, size), { formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 1 })
          if (hit?.text && !stopped && !latest.current.paused) latest.current.onCode(hit.text)
        } catch { /* unreadable frame: try the next one */ }
      }
      if (!stopped) timer = window.setTimeout(tick, 100)
    }

    async function start() {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 1280 } },
        })
        if (stopped) return s.getTracks().forEach((t) => t.stop())
        stream = s
        video.current!.srcObject = s
        await video.current!.play().catch(() => {})
        setTrack(s.getVideoTracks()[0]); setTorch(false); setError('')
        s.getVideoTracks()[0].addEventListener('ended', restart)
        void stayAwake()
        try { await loadDecoder() } catch (e) { purgeZXingModule(); throw e }
        void tick()
      } catch (e) {
        if (stopped) return
        setError((e as Error).name === 'NotAllowedError'
          ? 'الكاميرا غير مسموحة. اسمح بها من إعدادات المتصفح ثم أعد المحاولة، أو سجّل بالاسم.'
          : 'تعذّر تشغيل الكاميرا. أعد المحاولة أو سجّل بالاسم.')
      }
    }
    void start()

    // Phones kill the camera in the background; start it again on return.
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      if (stream?.getVideoTracks()[0]?.readyState !== 'live') return restart()
      void video.current?.play().catch(() => {})
      void stayAwake()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      clearTimeout(timer)
      void lock?.release()
      document.removeEventListener('visibilitychange', onVisible)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [attempt])

  const hasTorch = !!(track?.getCapabilities?.() as Torch | undefined)?.torch
  async function toggleTorch() {
    try { await track!.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }); setTorch(!torch) } catch { /* unsupported */ }
  }

  return (
    <div className="camera">
      <video ref={video} playsInline muted />
      {!error && <div className="aim" aria-hidden />}
      {error && <div className="camera-error"><p>{error}</p><button onClick={() => setAttempt((n) => n + 1)}>إعادة المحاولة</button></div>}
      {hasTorch && <button className="torch" aria-pressed={torch} onClick={toggleTorch}>{torch ? 'إطفاء الضوء' : 'تشغيل الضوء'}</button>}
    </div>
  )
}
