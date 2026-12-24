// The entire score and field recording are synthesized in memory. Keeping the
// source samples at 24 kHz also bounds the memory cost on high-rate devices.
const SR = 24000, TAU = Math.PI * 2
const rand = (a, b) => a + Math.random() * (b - a)
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const noise = () => Math.random() * 2 - 1
const mono = (ctx, seconds) => ctx.createBuffer(1, Math.ceil(seconds * SR), SR)

// Crossfade the end of the original recording into its beginning. Several
// independently detuned, offset copies then drift in and out of alignment.
function* loop(ctx, length, fill) {
  const b = mono(ctx, length), trim = SR >> 1
  const samples = b.getChannelData(0)
  const raw = new Float32Array(samples.length + trim)
  yield* fill(raw)
  samples.set(raw.subarray(0, samples.length))
  for (let i = 0; i < trim; i++) {
    const x = i / trim
    samples[i] = (raw[i + samples.length] * (1 - x) + raw[i] * x) /
      Math.sqrt(1 - 2 * x * (1 - x))
  }
  return b
}

function* breeze(ctx) {
  return yield* loop(ctx, 10.77, function* (samples) {
    let a = 0, b = 0, c = 0, d = 0, gust = 0, stem = 0, sweep = 0, rasp = 0
    for (let i = 0; i < samples.length; i++) {
      if (!(i % 48000)) yield
      if (!(i % 12000)) sweep = rand(.2, 1)
      if (!(i % 1100)) rasp = Math.random() ** 3
      gust += .00013 * (sweep - gust)
      stem += .001 * (rasp - stem)
      const n = noise()
      a += .061 * (n - a)
      b += .015 * (a - b)
      c += .62 * (n - c)
      d += .26 * (c - d)
      samples[i] = (a - b) * (1 + gust) + (c - d) * (.04 + stem * gust * .9)
    }
  })
}

function* shallows(ctx) {
  return yield* loop(ctx, 9.91, function* (samples) {
    // Irregular overlapping ripples. Taper both ends of each tiny splash.
    let wave = 0
    for (let j = 0; j < samples.length; j += Math.floor(rand(520, 6700))) {
      if (!(wave++ % 15)) yield
      const length = Math.floor(rand(1700, 14400)), cutoff = rand(.06, .37)
      const level = rand(.1, .95)
      let a = 0, b = 0
      for (let i = 0; i < length && j + i < samples.length; i++) {
        const x = i / length
        a += cutoff * (noise() - a)
        b += .064 * (a - b)
        samples[j + i] += (a - b) * level * Math.min(x * 9, 1) * (1 - x) ** 2
      }
    }
    // Short, upward bending resonances of bubbles breaking at the surface.
    for (let j = 0; j < samples.length; j += Math.floor(rand(200, 1900))) {
      if (!(wave++ % 48)) yield
      let phase = 0, level = rand(.004, .062)
      const pitch = TAU * rand(360, 2400) / SR, decay = rand(.988, .997)
      for (let i = 0; i < 980 && i + j < samples.length; i++) {
        phase += pitch * (1 + i * .00072)
        samples[i + j] += Math.sin(phase) * level * Math.min(1, i / 55)
        level *= decay
      }
    }
  })
}

// Build a bed of unsynchronized downstrokes and lighter returning feathers.
// A second, sparser recording gives distinct wingbeats on nearby flybys.
function* plumage(ctx, count) {
  return yield* loop(ctx, count > 1 ? 7.61 : 2.71, function* (samples) {
    for (let bird = 0; bird < count; bird++) {
      yield
      const period = SR / rand(9.4, 14), contact = rand(.48, .71)
      const gain = rand(.49, 1.23) / Math.sqrt(count)
      let t = Math.random() * period, level = .66
      while (t < samples.length) {
        const start = Math.floor(t), span = Math.floor(period * contact)
        const cutoff = rand(.12, .29)
        level = clamp(level + rand(-.22, .24), .4, 1)
        let a = 0, b = 0, c = 0
        for (let i = 0; i < span && start + i < samples.length; i++) {
          const x = i / span
          a += cutoff * (noise() - a)
          b += .17 * (a - b)
          c += .028 * (b - c)
          const stroke = Math.max(0, 1 - Math.abs(x - .29) * 3.5)
          const lift = Math.max(0, .38 - Math.abs(x - .76) * 1.6)
          samples[start + i] += (stroke * (a + b - 2 * c) + lift * (a - c)) * gain * level
        }
        t += period * rand(.92, 1.08)
        if (Math.random() < .045) t += period * rand(1.3, 5)
      }
    }
  })
}

// A two-part call with independent breath, vibrato and overtones. Inspired
// by the original murmuration's eagle cry, with pitch contours per species.
function call(ctx, kind) {
  const eagle = kind === 'eagle', shore = kind === 'shore', dusk = kind === 'dusk'
  const span = eagle ? rand(.76, 1.09) : shore ? .53 : dusk ? .31 : rand(.074, .23)
  const base = eagle ? rand(1100, 1290) : shore ? rand(700, 980) :
    dusk ? rand(3600, 3950) : rand(2050, 3420)
  const slope = rand(-.38, .25), trill = rand(33, 75)
  const b = mono(ctx, span), out = b.getChannelData(0)
  let phase = 0, air = 0, breath = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / SR, x = t / span
    air += .11 * (noise() - air)
    breath += .019 * (noise() - breath)
    let pitch, amp
    if (eagle) {
      pitch = .68 + .54 * (1 - Math.exp(-19*x)) - .63*x*x + .018 * Math.sin(t*46) + .09 * breath
      amp = (1 - Math.exp(-28*x)) * (1 - x) ** 1.35 * (.92 + .08 * Math.sin(t*83))
    } else if (shore) {
      pitch = .86 + .22 * Math.sin(x * 4.9) + .014 * Math.sin(t*33)
      amp = Math.sin(Math.PI * x) ** 2
    } else if (dusk) {
      pitch = 1 + .014 * Math.sin(x*TAU) + .019 * air
      amp = Math.sin(x * Math.PI) * Math.max(0, Math.sin(t * 149)) ** 2
    } else {
      pitch = .93 + .25 * Math.sin(4*x + slope*7) + slope*x + .043 * Math.sin(t*trill)
      amp = Math.sin(Math.PI * x) * (.79 + .21 * Math.sin(t*trill*2))
    }
    phase += TAU * base * pitch / SR
    const voice = Math.sin(phase) + (eagle ? .32 : .116) * Math.sin(phase*2)
    out[i] = amp * (voice + (eagle ? .39 : .12)*air + .044 * Math.sin(phase*3))
  }
  return b
}

function thunder(ctx) {
  const b = mono(ctx, 3.22), out = b.getChannelData(0)
  let low = 0, mid = 0, high = 0, phase = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / SR, n = noise()
    high += .63 * (n - high)
    mid += .107 * (high - mid)
    low += .027 * (mid - low)
    phase += TAU * (49 + 119 * Math.exp(-23*t)) / SR
    const crack = (high - mid) * 1.7 * Math.exp(-37*t)
    const body = (.83 * Math.sin(phase) + 2.07 * mid) * Math.exp(-5.4*t)
    const roll = low * 4.1 * Math.exp(-1.6*t) * (.82 + .18 * Math.cos(t*23))
    out[i] = Math.tanh(crack + body + roll) * Math.min(t*1600, 1) * (1 - i/out.length)
  }
  return b
}

// A soft bowed sound with a slow attack, slightly beating partials, long decay.
function* bowed(ctx) {
  const b = mono(ctx, 8), out = b.getChannelData(0)
  let p = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / SR
    if (!(i % 24000)) yield
    p += TAU * 146.8324 * (1 + .0013 * Math.sin(t*2.7)) / SR
    const env = Math.sin(Math.PI * (i / out.length) ** .68) ** 2
    out[i] = env * (.62 * Math.sin(p) + .30 * Math.sin(p*1.003)
      + .105 * Math.sin(2.001*p) + .042 * Math.sin(3.003*p))
  }
  return b
}

export class Soundscape {
  constructor() {
    this.ctx = null
    this.notes = [0,7,14,9,12,16, 5,12,19,14,9,7, -3,4,12,16,19,14, -5,2,9,7,4,2]
    this.note = 0
    this.next = { flock: 1.7, shore: 4, dusk: 0, pass: 0, eagle: 0, music: 0 }
    this.lastBlast = -10
  }

  start() {
    const Engine = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Engine) return
    if (this.ctx) {
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
      return
    }
    const ctx = this.ctx = new Engine()
    ctx.resume().catch(() => {})
    const master = this.master = ctx.createGain()
    master.gain.value = 0
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -9
    limiter.knee.value = 7
    limiter.ratio.value = 6
    limiter.attack.value = .003
    limiter.release.value = .28
    master.connect(limiter).connect(ctx.destination)
    this.field = ctx.createGain()
    this.field.connect(master)
    this.score = ctx.createGain()
    this.score.gain.value = 0
    this.score.connect(master)
    this.air = ctx.createBiquadFilter()
    this.air.type = 'lowpass'
    this.air.Q.value = -.5
    this.air.connect(this.field)

    // Early reflections from opposite banks, then a soft diffuse return.
    for (const [seconds, level, pan, cutoff] of [[.161,.111,-.79,4300],[.386,.09,.69,2400],[.752,.066,-.15,1400]]) {
      const delay = ctx.createDelay(1), filter = ctx.createBiquadFilter()
      const amount = ctx.createGain(), pos = ctx.createStereoPanner()
      delay.delayTime.value = seconds
      filter.frequency.value = cutoff
      amount.gain.value = level
      pos.pan.value = pan
      this.field.connect(delay)
      this.score.connect(delay)
      delay.connect(filter).connect(amount).connect(pos).connect(master)
    }

    // Stagger PCM generation during the opening fade instead of blocking
    // the click handler on the full recording.
    this.beds = []
    this.build = this.prepare(ctx)
  }

  *prepare(ctx) {
    this.pair('wind', yield* breeze(ctx), this.master)
    this.pair('water', yield* shallows(ctx), this.master)
    this.pair('flock', yield* plumage(ctx, 21), this.air)
    this.near = yield* plumage(ctx, 1)
    if (!this.boom) this.boom = thunder(ctx)
    this.pad = yield* bowed(ctx)
  }

  voice(buffer, bus, when, volume, pan, rate = 1, repeat = false) {
    const ctx = this.ctx, src = ctx.createBufferSource()
    const gain = ctx.createGain(), position = ctx.createStereoPanner()
    src.buffer = buffer
    src.loop = repeat
    src.playbackRate.value = rate
    gain.gain.value = volume
    position.pan.value = clamp(pan, -1, 1)
    src.connect(gain).connect(position).connect(bus)
    src.start(when, repeat ? rand(0, buffer.duration) : 0)
    return { level: gain.gain, pan: position.pan, speed: src.playbackRate }
  }

  pair(name, buffer, bus) {
    for (const side of [-1, 1]) {
      const v = this.voice(buffer, bus, this.ctx.currentTime, 0, side * .72, 1 + side*.058, true)
      this.beds.push({ ...v, name, side })
    }
  }

  blast(distance = 180, pan = 0) {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    if (now - this.lastBlast < .26) return
    this.lastBlast = now
    if (!this.boom) this.boom = thunder(this.ctx)
    const start = now + clamp(distance / 343, .025, .48)
    const gain = .88 / (1 + .0021 * distance)
    this.voice(this.boom, this.field, start, gain, pan, rand(.94, 1.04))
    this.voice(this.boom, this.field, start + .453, gain * .243, -.68, .69)
    this.voice(this.boom, this.field, start + .864, gain * .139, .83, .55)
    this.voice(this.boom, this.field, start + 1.395, gain * .081, -.25, .48)
  }

  eagle(pan = 0) {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    const cry = call(this.ctx, 'eagle')
    this.voice(cry, this.field, now + .091, .105, pan)
    this.voice(cry, this.field, now + .658, .013, -.7 * pan, .97)
    this.next.eagle = now + rand(7, 15)
  }

  update({time, volume, music, wind, paused, distance, pan, density, forwardSpeed,
          eagleDistance, eaglePan, altitude, day}) {
    const ctx = this.ctx
    if (!ctx) return
    const now = ctx.currentTime
    if (this.build) {
      const deadline = performance.now() + 2.5
      do {
        if (this.build.next().done) { this.build = null; break }
      } while (performance.now() < deadline)
    }
    if (this.mixTime > now && this.paused === paused) return
    this.mixTime = now + .025
    this.paused = paused
    this.master.gain.setTargetAtTime(paused ? 0 : volume, now, .085)
    this.score.gain.setTargetAtTime(music ? 1 : 0, now, .61)
    if (paused || !volume) return
    const ground = 1 / (1 + Math.max(0, altitude - 2) * .032)
    const proximity = 1 / (1 + (distance / 83) ** 1.55)
    const mass = .53 + .83 * density
    const pulse = .9 + .09 * Math.sin(time*1.71) + .061 * Math.cos(time*2.34)
    const approach = clamp(forwardSpeed / 65, -1, 1)
    const airspeed = 1 + approach*.09
    this.air.frequency.setTargetAtTime(1160 + 9600 * proximity, now, .135)
    for (const {name, side, level, pan: position, speed} of this.beds) {
      let target
      if (name === 'wind') {
        target = (.083 + .189 * wind) * (.75 + .25 * ground) + .02 * Math.abs(approach)
        speed.setTargetAtTime(.77 + .39 * wind + .06 * side, now, .68)
      } else if (name === 'water') {
        target = (.37 + .15 * wind) * ground
      } else {
        target = (.046 + .462 * proximity) * pulse * mass * (1 + .15 * approach)
        speed.setTargetAtTime(airspeed + side * .053, now, .12)
        position.setTargetAtTime(pan * (.85 - .55 * proximity) + side * (.14 + .55 * proximity), now, .115)
      }
      level.setTargetAtTime(target, now, .21)
    }

    const {next} = this
    if (now >= next.flock) {
      const side = pan * .71 + noise() * (.12 + .45 * proximity)
      const n = Math.floor(rand(2, 6))
      let onset = now + .035
      for (let i = 0; i < n; i++) {
        const whistle = call(ctx, 'starling')
        this.voice(whistle, this.air, onset, (.016 + .037 * proximity) * rand(.46, 1), side + .06 * noise())
        onset += whistle.duration + rand(.007, .111)
      }
      next.flock = onset + rand(.66, 3.94) / (mass + .41 * proximity)
    }
    if (now >= next.shore) {
      const voice = call(ctx, 'shore')
      const side = Math.random() < .5 ? -.67 : .77
      this.voice(voice, this.field, now, .025 * ground, side)
      this.voice(voice, this.field, now + .69, .019 * ground, side, .86)
      next.shore = now + rand(13, 30)
    }
    if (day < .61 && now >= next.dusk) {
      const voice = call(ctx, 'dusk'), side = noise(), pitch = rand(.9, 1.13)
      for (let i = 0; i < 4; i++) {
        this.voice(voice, this.field, now + i*.54, .017 * (.61 - day) * ground, side, pitch)
      }
      next.dusk = now + rand(1.2, 3.1)
    }
    if (eagleDistance < 170 && now >= next.eagle) this.eagle(eaglePan)
    if (this.near && now >= next.pass && (distance < 84 || eagleDistance < 23)) {
      const raptor = eagleDistance < 23 && (distance > 84 || Math.random() < .62)
      const factor = raptor ? 1 - eagleDistance / 23 : 1 - distance / 84
      const start = now + .04, rate = raptor ? rand(.28, .36) : rand(.85, 1.21)
      const side = raptor ? eaglePan * .7 : Math.sign(noise()) * .78
      const {level, pan: sweep, speed} = this.voice(this.near, this.field, start, 0, side, rate)
      const duration = raptor ? 2.6 : 1.25
      level.linearRampToValueAtTime(factor * (raptor ? .58 : .39), start + .37 * duration)
      level.linearRampToValueAtTime(0, start + duration)
      sweep.linearRampToValueAtTime(raptor ? side*.85 : -.71 * side, start + duration)
      speed.linearRampToValueAtTime(rate * .85, start + duration)
      next.pass = now + rand(.8, 2.8)
    }
    if (music && this.pad && now + .1 >= next.music) {
      const pitch = this.notes[this.note]
      const onset = Math.max(now + .02, next.music)
      this.voice(this.pad, this.score, onset, pitch > 10 ? .029 : .049, rand(-.52,.52), 2 ** (pitch / 12))
      if (this.note % 6 === 0) {
        this.voice(this.pad, this.score, onset, .052, -.13, 2 ** ((pitch - 12) / 12))
      }
      this.note = (this.note + 1) % this.notes.length
      next.music = onset + [2.83,1.42,2.83,1.42,2.83,4.25][this.note % 6]
    }
  }
}
