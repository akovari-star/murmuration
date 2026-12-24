// Run with node tools/simulation.mjs. No browser, package install or display required.
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { Flock } from '../src/flock.js'

const dt = 1 / 30
const seed = 3271
const wind = 0.35
const sizes = [1000, 5000, 10000, 25000, 50000]
const warmup = 24
const samples = 60

// Keep checks out of the benchmark's timed region. The envelopes leave
// room for individual variation, escape maneuvers and pressure waves.
function checkFlight(flock) {
  const { count, data, time, center, velocity, radius } = flock
  assert.equal(data.length, count * 8)
  assert.ok([...center, ...velocity, radius, time].every(Number.isFinite))
  assert.ok(radius > 2 && radius < 125, 'collapsed or dispersed flock')
  let alive = 0, alarmed = 0, speed = 0
  for (let k = 0; k < data.length; k += 8) {
    const x = data[k], y = data[k + 1], z = data[k + 2]
    const v2 = data[k + 3] ** 2 + data[k + 4] ** 2 + data[k + 5] ** 2
    const bank = data[k + 6], alarm = data[k + 7]
    if (!(x * x + z * z < 220 ** 2 && y > 0 && y < 150 && v2 < 45 ** 2 &&
          Math.abs(bank) <= Math.PI / 2 && (alarm === -1 || alarm >= 0 && alarm <= 1))) {
      assert.fail(`Unstable bird ${k / 8} at t=${time} with state [${data.slice(k, k + 8)}]`)
    }
    if (alarm === -1) continue
    alive++
    if (alarm > 0.2) alarmed++
    speed += Math.sqrt(v2)
  }
  assert.ok(speed / alive > 6 && speed / alive < 30, 'unexpected mean speed')
  return { alive, alarmed, speed: speed / alive }
}

// Independent, deliberately exhaustive test oracle for the 3×3×3 cell
// window. The production loop never compares all pairs. Positions come
// from the initial snapshot so both paths see a freshly populated graph.
function checkNeighbors() {
  const cpu = new Flock(1000, seed)
  const supplied = new Flock(cpu.count, seed)
  const { count, data, cellSize } = cpu
  const indices = new Int32Array(count * 7).fill(-1)
  const cells = data.map(x => Math.floor(x / cellSize))
  for (let i = 0; i < count; i++) {
    const k = i * 8, candidates = []
    for (let j = 0; j < count; j++) {
      const m = j * 8
      if (j === i || Math.abs(cells[k] - cells[m]) > 1 ||
          Math.abs(cells[k + 1] - cells[m + 1]) > 1 ||
          Math.abs(cells[k + 2] - cells[m + 2]) > 1) continue
      const d2 = (data[k] - data[m]) ** 2 + (data[k + 1] - data[m + 1]) ** 2 +
        (data[k + 2] - data[m + 2]) ** 2
      candidates.push({ j, d2 })
    }
    candidates.sort((a, b) => a.d2 - b.d2)
    const expected = candidates.slice(0, 7).map(c => c.j)
    assert.deepEqual(cpu.neighbors(i), expected, `neighbor mismatch for bird ${i}`)
    indices.set(expected, i * 7)
  }
  cpu.step(dt, wind)
  supplied.step(dt, wind, indices)
  assert.deepEqual(supplied.data, cpu.data)
  assert.deepEqual(supplied.center, cpu.center)
  assert.deepEqual(supplied.velocity, cpu.velocity)

  // Prove the supplied table is actually consumed. A method that silently
  // fell back to the CPU search would also pass the equality check above.
  supplied.step(dt, wind, indices.fill(-1))
  assert.deepEqual(supplied.neighbors(0), [])
  assert.deepEqual(supplied.neighbors(count - 1), [])
  console.log('PASS  All 1,000 neighbor lists and the next step matched the independent table.')
}

function checkBlast() {
  const flock = new Flock(1000, seed)
  const { count, data } = flock
  const arrivals = Array.from({ length: count }, (_, i) => {
    const k = i * 8
    return { distance: Math.hypot(data[k] + 75, data[k + 1] - 2, data[k + 2] - 130), onset: 0 }
  })
  const baseline = checkFlight(flock)
  assert.equal(baseline.alarmed, 0)
  flock.blast()
  let peakAlarm = 0, peakSpeed = 0
  for (let tick = 0; tick < 180; tick++) {
    flock.step(dt, wind)
    const { alarmed, speed, alive } = checkFlight(flock)
    assert.equal(alive, count)
    if (tick < 6) assert.equal(alarmed, 0, 'disturbance reached the flock instantly')
    peakAlarm = Math.max(peakAlarm, alarmed)
    peakSpeed = Math.max(peakSpeed, speed)
    for (let i = 0; i < count; i++) {
      if (!arrivals[i].onset && data[i * 8 + 7] > 0.2) arrivals[i].onset = flock.time
    }
  }
  assert.ok(peakAlarm > 0.9 * count && arrivals.every(b => b.onset > 0))
  arrivals.sort((a, b) => a.distance - b.distance)
  const mean = birds => birds.reduce((sum, b) => sum + b.onset, 0) / birds.length
  const near = mean(arrivals.slice(0, count / 4))
  const far = mean(arrivals.slice(-count / 4))
  assert.ok(far - near > 0.08, 'expected a traveling wave')
  assert.ok(peakSpeed > baseline.speed + 3, 'missing evasive acceleration')
  assert.ok(Math.abs(checkFlight(flock).speed - baseline.speed) < 3)
  assert.ok(data.every((v, k) => k % 8 !== 7 || v === 0), 'alarm failed to clear')
  console.log(`PASS  Blast onset averaged ${near.toFixed(2)} s near and ${far.toFixed(2)} s far. Speed and alarm recovered.`)
}

function checkEncounter() {
  const flock = new Flock(1000, seed)
  const initial = flock.data.slice()
  flock.step(0, 1)
  assert.deepEqual(flock.data, initial)
  flock.summon()
  const eagle = flock.eagle
  assert.ok(eagle)
  flock.summon()
  assert.equal(flock.eagle, eagle, 'duplicate predator during one hunt')
  let peakAlarm = 0
  for (let tick = 0; tick < 900; tick++) {
    flock.step(dt, tick < 450 ? 1 : 0)
    const { alive, alarmed } = checkFlight(flock)
    peakAlarm = Math.max(peakAlarm, alarmed)
    assert.equal(alive, flock.count - Number(eagle.carrying))
    assert.ok([...eagle.pos, ...eagle.vel, eagle.bank].every(Number.isFinite))
  }
  assert.ok(peakAlarm > 0.05 * flock.count, 'missing predator response')
  assert.equal(flock.eagle, null, 'eagle failed to depart')
  assert.equal(checkFlight(flock).alarmed, 0)
  console.log('PASS  Eagle pursuit, departure and recovery stayed stable for 30 s at both wind extremes.')
}

// Track the first spontaneous change in direction through the seven-bird
// network, independent of the alarm response to an outside disturbance.
function checkSpontaneousTurn() {
  const size=10000, f=new Flock(size,seed), counts=[]
  const first=new Float32Array(size).fill(-1)
  let prev=0
  for(let i=1;i<=91;i++){
    f.step(dt,.32)
    let active=0
    for(let j=0;j<size;j++){
      const b=j*4
      if(f.cues[b]===1 && f.cues[b+1]<=f.time+.000001){
        if(first[j]<0)first[j]=f.time
        active++
      }
    }
    assert(active-prev<.12*size,'instantaneous turn')
    if([11,31,61,91].includes(i))counts.push(active)
    prev=active
  }
  assert.equal(counts[0],1)
  assert(counts[1]>1 && counts[1]<counts[2] && counts[2]<counts[3])
  assert(counts[3]>.3*size && counts[3]<size)
  assert.equal(checkFlight(f).alarmed,0)
  const onset=first.filter(t=>t>0).sort()
  assert(onset[1]-onset[0]>.04)
  console.log('PASS  First turn reached '+counts.join(' / ')+' of 10,000 by 0.37 / 1.03 / 2.03 / 3.03 s.')
}

function benchmark(count) {
  const flock = new Flock(count, seed)
  for (let i = 0; i < warmup; i++) flock.step(dt, wind)
  const duration = new Float64Array(samples)
  let sum = 0
  for (let i = 0; i < samples; i++) {
    const start = performance.now()
    flock.step(dt, wind)
    duration[i] = performance.now() - start
    sum += duration[i]
  }
  const { alive, alarmed } = checkFlight(flock)
  assert.equal(alive, count)
  assert.equal(alarmed, 0)
  duration.sort()
  const percentile = p => duration[Math.ceil(p * samples) - 1].toFixed(2)
  return { birds: count, 'mean ms': (sum / samples).toFixed(2), 'p50 ms': percentile(.50), 'p95 ms': percentile(.95) }
}

checkNeighbors()
checkSpontaneousTurn()
checkBlast()
checkEncounter()
console.log(`\nCPU simulation on Node ${process.version} (${process.platform} ${process.arch}).`)
console.log(`Each size starts at seed ${seed}, wind ${wind}. ${warmup} warmup steps, then ${samples} measured steps at 1/30 s.`)
console.log('Wall time per step includes CPU neighbor updates and integration. Excludes GPU, rendering, worker messaging and checks.')
console.table(sizes.map(benchmark))
