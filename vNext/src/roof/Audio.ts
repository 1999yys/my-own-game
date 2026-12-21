import type Phaser from 'phaser'
let volume = 0.34
export function sound(scene: Phaser.Scene, bar: Element) {
  const ctx = (scene.sound as Phaser.Sound.WebAudioSoundManager).context
  if (!ctx) return
  const bus = ctx.createGain()
  bus.connect(ctx.destination)
  bus.gain.value = volume
  const slider = document.createElement('input')
  slider.type = 'range'
  slider.max = '100'
  slider.value = String(volume * 100)
  slider.title = '夜声 · 拉至最左静音'
  slider.oninput = () => {
    volume = Number(slider.value) / 100
    bus.gain.setTargetAtTime(volume, ctx.currentTime, 0.04)
    void ctx.resume()
  }
  bar.append(slider)
  const noise = ctx.createBufferSource(),
    b = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate)
  const data = b.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 0.22 - 0.11
  noise.buffer = b
  noise.loop = true
  const lp = ctx.createBiquadFilter()
  lp.frequency.value = 510
  noise.connect(lp).connect(bus)
  noise.start()
  function tone(hz: number, end: number, vol: number, len: number, delay = 0) {
    const o = ctx.createOscillator(),
      g = ctx.createGain(),
      t = ctx.currentTime + delay
    o.connect(g).connect(bus)
    o.frequency.setValueAtTime(hz, t)
    o.frequency.exponentialRampToValueAtTime(end, t + len)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(vol, t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.00001, t + len)
    o.start(t)
    o.stop(t + len + 0.02)
  }
  tone(188, 66, 0.16, 0.33)
  tone(473, 316, 0.025, 0.32, 0.09)
  const chirp = () => {
    for (let i = 0; i < 4; i++) tone(3900, 4200, 0.012, 0.09, i * 0.106)
    lp.frequency.setTargetAtTime(380 + Math.random() * 450, ctx.currentTime, 1)
    scene.time.delayedCall(2400 + Math.random() * 6100, chirp)
  }
  scene.time.delayedCall(1700, chirp)
  // Distant paired calls, with a low-pass rolloff and a short falling pitch.
  function call(delay: number, pitch: number) {
    const voice = ctx.createOscillator(),
      filter = ctx.createBiquadFilter(),
      gain = ctx.createGain()
    const t = ctx.currentTime + delay
    voice.type = 'sawtooth'
    voice.frequency.setValueAtTime(pitch, t)
    voice.frequency.exponentialRampToValueAtTime(pitch * 1.48, t + 0.039)
    voice.frequency.exponentialRampToValueAtTime(pitch * 0.72, t + 0.21)
    filter.frequency.value = 720
    filter.Q.value = 3
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(0.019, t + 0.032)
    gain.gain.exponentialRampToValueAtTime(0.00001, t + 0.24)
    voice.connect(filter).connect(gain).connect(bus)
    voice.start(t)
    voice.stop(t + 0.25)
  }
  scene.time.delayedCall(28500 + Math.random() * 10500, () => {
    call(0, 174)
    call(0.44, 158)
  })
  scene.time.addEvent({
    delay: 47000,
    loop: true,
    callback: () => {
      tone(603, 590, 0.035, 1.6)
      tone(1170, 1150, 0.015, 0.82)
    },
  })
  scene.events.once('shutdown', () => {
    noise.stop()
    bus.disconnect()
  })
  return () => {
    tone(142, 72, 0.12, 0.15)
    bus.gain.setTargetAtTime(0, ctx.currentTime + 0.07, 0.06)
  }
}
