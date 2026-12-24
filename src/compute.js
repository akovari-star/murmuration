// WebGPU counterpart of Flock.search. The flock integration stays in the
// worker so a lost GPU can hand off to the CPU without restarting a shot.
function gridShader(count, cellSize) {
  // Constant offsets let the compiler keep the seven candidates in registers.
  // Each position keeps its old entry, receives the new bird, or shifts the
  // preceding entry down by one. Work back to front to preserve those values.
  const shift = [6, 5, 4, 3, 2, 1].map(k => `{
              let before = dist < d[${k-1}];
              let keep = dist >= d[${k}];
              d[${k}] = select(select(dist, d[${k-1}], before), d[${k}], keep);
              index[${k}] = select(select(i32(j), index[${k-1}], before), index[${k}], keep);
            }`).join('\n            ')
  return `
const N = ${count}u;
const scale = ${1 / cellSize}f;
struct Bird {
  xyzVx: vec4f,
  vyVzRollAlarm: vec4f
}
@group(0) @binding(0) var<storage, read> birds: array<Bird>;
@group(0) @binding(1) var<storage, read_write> heads: array<atomic<u32>>;
@group(0) @binding(2) var<storage, read_write> links: array<u32>;
@group(0) @binding(3) var<storage, read_write> result: array<i32>;

fn hash(c: vec3i) -> u32 {
  let bits = bitcast<vec3u>(c);
  return (bits.x & 127u) | ((bits.y & 63u) << 7u) | ((bits.z & 127u) << 13u);
}

// A one-based list for each cell, with zero used as the null pointer.
// There is no fixed capacity per cell during compression or a tight turn.
@compute @workgroup_size(64)
fn insert(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= N || birds[i].vyVzRollAlarm.w < 0.0) { return; }
  let cell = vec3i(floor(birds[i].xyzVx.xyz * scale));
  links[i] = atomicExchange(&heads[hash(cell)], i + 1u);
}

// Separate dispatch ensures every list is complete before traversal.
@compute @workgroup_size(64)
fn nearest(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= N) { return; }
  let origin = birds[i].xyzVx.xyz;
  let cell = vec3i(floor(origin * scale));
  var d = array<f32,7>(1e20,1e20,1e20,1e20,1e20,1e20,1e20);
  var index = array<i32,7>(-1,-1,-1,-1,-1,-1,-1);
  if (birds[i].vyVzRollAlarm.w >= 0.0) {
    for (var z = -1; z <= 1; z++) {
      for (var y = -1; y <= 1; y++) {
        for (var x = -1; x <= 1; x++) {
          let key = hash(cell + vec3i(x, y, z));
          var cursor = atomicLoad(&heads[key]);
          while (cursor != 0u) {
            let j = cursor - 1u;
            cursor = links[j];
            if (j == i) { continue; }
            let v = origin - birds[j].xyzVx.xyz;
            let dist = dot(v, v);
            if (dist >= d[6]) { continue; }
            ${shift}
            if (dist < d[0]) {
              d[0] = dist;
              index[0] = i32(j);
            }
          }
        }
      }
    }
  }
  for (var h = 0u; h < 7u; h++) {
    result[7u * i + h] = index[h];
  }
}`
}

// forceFallback is for offline shader tests on software-only CI machines.
export async function createSearch(count, cellSize, forceFallback = false) {
  const gpu = globalThis.navigator?.gpu
  if (!gpu || !Number.isInteger(count) || count < 1 || count > 50000 ||
      !Number.isFinite(cellSize) || cellSize <= 0) return null

  let device, closed = false, busy = false
  function destroy() {
    if (closed) return
    closed = true
    device?.destroy()
  }

  try {
    const adapter = await gpu.requestAdapter({forceFallbackAdapter: forceFallback})
    if (!adapter) return null
    if (!forceFallback && (adapter.info?.isFallbackAdapter || adapter.isFallbackAdapter ||
        /swiftshader|llvmpipe|software|warp/i.test(
          [adapter.info?.architecture, adapter.info?.description, adapter.info?.device].join(' ')
        ))) return null

    device = await adapter.requestDevice()
    device.lost.then(() => { closed = true })
    device.onuncapturederror = destroy
    const module = device.createShaderModule({code: gridShader(count, cellSize)})
    const [insert, nearest] = await Promise.all(['insert', 'nearest'].map(entryPoint =>
      device.createComputePipelineAsync({layout: 'auto', compute: {module, entryPoint}})
    ))
    if (closed) return null
    const {STORAGE, COPY_DST, COPY_SRC, MAP_READ} = GPUBufferUsage
    const outputBytes = 7 * count * 4
    const buffer = (size, usage) => device.createBuffer({size, usage})
    const birds = buffer(count * 32, STORAGE | COPY_DST)
    const heads = buffer(4 << 20, STORAGE | COPY_DST)
    const links = buffer(count * 4, STORAGE)
    const result = buffer(outputBytes, STORAGE | COPY_SRC)
    const staging = buffer(outputBytes, COPY_DST | MAP_READ)
    const bind = (pipeline, buffers) => device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: buffers.map((buffer, binding) => ({binding, resource: {buffer}}))
    })
    const buckets = bind(insert, [birds, heads, links])
    const neighbors = bind(nearest, [birds, heads, links, result])
    const groups = Math.ceil(count / 64)

    async function search(data) {
      if (closed || busy || data?.byteLength !== count * 32) return null
      busy = true
      let timer
      try {
        device.queue.writeBuffer(birds, 0, data)
        const encoder = device.createCommandEncoder()
        encoder.clearBuffer(heads)
        const pass = encoder.beginComputePass()
        pass.setPipeline(insert)
        pass.setBindGroup(0, buckets)
        pass.dispatchWorkgroups(groups)
        pass.setPipeline(nearest)
        pass.setBindGroup(0, neighbors)
        pass.dispatchWorkgroups(groups)
        pass.end()
        encoder.copyBufferToBuffer(result, 0, staging, 0, outputBytes)
        device.queue.submit([encoder.finish()])
        await Promise.race([
          staging.mapAsync(GPUMapMode.READ),
          new Promise((_, reject) => { timer = setTimeout(reject, 1500) })
        ])
        if (closed) return null
        const indices = new Int32Array(staging.getMappedRange().slice(0))
        staging.unmap()
        return indices
      } catch {
        destroy()
        return null
      } finally {
        clearTimeout(timer)
        busy = false
      }
    }
    return {search, destroy}
  } catch {
    destroy()
    return null
  }
}
