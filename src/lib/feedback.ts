"use client"

// Umpan balik scan (DESIGN.md 5. Scanner SN): bunyi pendek + getar.
// Berhasil: satu nada tinggi, getar 50 ms. Gagal: dua nada rendah, getar 200 ms.

let ctx: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  ctx ??= new Ctor()
  if (ctx.state === "suspended") void ctx.resume()
  return ctx
}

function tone(ac: AudioContext, freq: number, start: number, duration: number, type: OscillatorType) {
  const osc = ac.createOscillator()
  const gain = ac.createGain()
  osc.type = type
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0.0001, ac.currentTime + start)
  gain.gain.exponentialRampToValueAtTime(0.25, ac.currentTime + start + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + duration)
  osc.connect(gain).connect(ac.destination)
  osc.start(ac.currentTime + start)
  osc.stop(ac.currentTime + start + duration + 0.02)
}

export function feedbackSuccess() {
  const ac = audio()
  if (ac) tone(ac, 1320, 0, 0.09, "sine")
  navigator.vibrate?.(50)
}

export function feedbackError() {
  const ac = audio()
  if (ac) {
    tone(ac, 220, 0, 0.14, "square")
    tone(ac, 180, 0.18, 0.18, "square")
  }
  navigator.vibrate?.(200)
}

// Panggil dari gesture pengguna pertama (klik/tap) supaya browser mengizinkan audio
export function unlockAudio() {
  audio()
}
