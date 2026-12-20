import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

import { createLogger, sanitize } from '../logger.js'
import { getContext, propagationHeaders, requestContext } from '../context.js'
import { createRegistry, quantile, routeLabel, stats } from '../metrics.js'
import { createBreaker, retry } from '../resilience.js'
import { evaluate, format, limits, windowOf } from '../tools/monitor.js'

// =====================================================================
// 1. logger (6 uji)
// =====================================================================
describe('logger', () => {
  it('menulis satu baris JSON dengan time, level, msg, dan field tetap', () => {
    const lines = []
    const logger = createLogger({ service: 'gateway' }, { level: 'info', write: (l) => lines.push(l) })
    logger.info('request selesai', { status: 200, ms: 12 })

    assert.equal(lines.length, 1)
    const entry = JSON.parse(lines[0])
    assert.ok(entry.time)
    assert.equal(entry.level, 'info')
    assert.equal(entry.msg, 'request selesai')
    assert.equal(entry.service, 'gateway')
    assert.equal(entry.status, 200)
    assert.equal(entry.ms, 12)
  })

  it('level di bawah batas tidak ditulis', () => {
    const lines = []
    const logger = createLogger({ service: 'gateway' }, { level: 'warn', write: (l) => lines.push(l) })
    logger.debug('detail')
    logger.info('normal')
    logger.warn('peringatan')
    logger.error('gagal')

    assert.equal(lines.length, 2)
    assert.deepEqual(
      lines.map((l) => JSON.parse(l).level),
      ['warn', 'error'],
    )
  })

  it('field rahasia disembunyikan oleh sanitize dan logger', () => {
    const out = sanitize({
      authorization: 'Bearer abc',
      password: '123',
      secret: 'xyz',
      token: 'tok',
      cookie: 'sid=1',
      api_key: 'k1',
      userId: 5,
    })
    assert.equal(out.authorization, '[disembunyikan]')
    assert.equal(out.password, '[disembunyikan]')
    assert.equal(out.secret, '[disembunyikan]')
    assert.equal(out.token, '[disembunyikan]')
    assert.equal(out.cookie, '[disembunyikan]')
    assert.equal(out.api_key, '[disembunyikan]')
    assert.equal(out.userId, 5)
  })

  it('objek Error diubah menjadi { name, message, code }', () => {
    const err = new Error('koneksi putus')
    err.code = 'ECONNRESET'
    const out = sanitize({ error: err })
    assert.deepEqual(out.error, { name: 'Error', message: 'koneksi putus', code: 'ECONNRESET' })
  })

  it('child logger mewarisi dan dapat menimpa field tetap', () => {
    const lines = []
    const root = createLogger({ service: 'gateway', env: 'test' }, { level: 'info', write: (l) => lines.push(l) })
    const child = root.child({ module: 'proxy', env: 'prod' })
    child.info('uji')

    const entry = JSON.parse(lines[0])
    assert.equal(entry.service, 'gateway')
    assert.equal(entry.module, 'proxy')
    assert.equal(entry.env, 'prod')
  })

  it('requestId dari context ikut otomatis ke log', async () => {
    const lines = []
    const logger = createLogger({ service: 'gateway' }, { level: 'info', write: (l) => lines.push(l) })
    const req = { get: () => 'req-log-1234' }
    const res = { set: () => {} }

    await new Promise((resolve) => {
      requestContext(req, res, () => {
        logger.info('di dalam konteks')
        resolve()
      })
    })

    const entry = JSON.parse(lines[0])
    assert.equal(entry.requestId, 'req-log-1234')
  })
})

// =====================================================================
// 2. context dan request ID (5 uji)
// =====================================================================
describe('context dan request ID', () => {
  const makeMocks = (incoming) => {
    const headers = {}
    const req = {
      get: (name) => (name.toLowerCase() === 'x-request-id' ? incoming : undefined),
    }
    const res = {
      set: (k, v) => {
        headers[k.toLowerCase()] = v
      },
    }
    return { req, res, headers }
  }

  it('menerima X-Request-Id yang wajar', () => {
    const { req, res, headers } = makeMocks('pesanan-gagal-0042')
    let ctx
    requestContext(req, res, () => {
      ctx = getContext()
    })
    assert.equal(req.id, 'pesanan-gagal-0042')
    assert.equal(headers['x-request-id'], 'pesanan-gagal-0042')
    assert.equal(ctx.requestId, 'pesanan-gagal-0042')
  })

  it('membuat UUID baru jika header tidak ada atau tidak wajar', () => {
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    for (const bad of [undefined, 'pendek', 'ada spasi disini', 'baris\nbaru', 'x'.repeat(65)]) {
      const { req, res } = makeMocks(bad)
      requestContext(req, res, () => {})
      assert.match(req.id, uuidRe)
    }
  })

  it('propagationHeaders mengembalikan X-Request-Id di dalam konteks dan kosong di luar', () => {
    assert.deepEqual(propagationHeaders(), {})
    const { req, res } = makeMocks('trace-id-12345')
    let propagated
    requestContext(req, res, () => {
      propagated = propagationHeaders()
    })
    assert.deepEqual(propagated, { 'X-Request-Id': 'trace-id-12345' })
  })

  it('ID tetap terbaca setelah await', async () => {
    const { req, res } = makeMocks('async-trace-001')
    let afterAwait
    await new Promise((resolve) => {
      requestContext(req, res, async () => {
        await sleep(10)
        afterAwait = getContext().requestId
        resolve()
      })
    })
    assert.equal(afterAwait, 'async-trace-001')
  })

  it('dua request yang berjalan bersamaan tidak saling tertukar', async () => {
    const a = makeMocks('req-satu-0001')
    const b = makeMocks('req-dua-00002')
    const results = {}

    await Promise.all([
      new Promise((resolve) => {
        requestContext(a.req, a.res, async () => {
          await sleep(20)
          results.a = getContext().requestId
          resolve()
        })
      }),
      new Promise((resolve) => {
        requestContext(b.req, b.res, async () => {
          await sleep(5)
          results.b = getContext().requestId
          resolve()
        })
      }),
    ])

    assert.equal(results.a, 'req-satu-0001')
    assert.equal(results.b, 'req-dua-00002')
  })
})

// =====================================================================
// 3. metrics (7 uji)
// =====================================================================
describe('metrics', () => {
  it('counter menghitung per label dan mengabaikan urutan penulisan label', () => {
    const reg = createRegistry()
    const c = reg.counter('test_requests_total', 'Jumlah')
    c.inc({ method: 'GET', route: '/catalog' })
    c.inc({ route: '/catalog', method: 'GET' }, 2)
    assert.equal(c.entries().length, 1)
    assert.equal(c.entries()[0].value, 3)
  })

  it('gauge dapat naik, turun, set, dan mendukung fungsi collect', () => {
    const reg = createRegistry()
    const g = reg.gauge('test_inflight', 'Inflight')
    g.inc()
    g.inc(2)
    g.dec()
    assert.equal(g.entries()[0].value, 2)
    g.set(10)
    assert.equal(g.entries()[0].value, 10)

    const dyn = reg.gauge('test_dyn', 'Dynamic', () => [{ labels: { k: 'v' }, value: 42 }])
    assert.deepEqual(dyn.lines(), ['test_dyn{k="v"} 42'])
  })

  it('histogram menghasilkan bucket kumulatif, sum, count, dan +Inf valid', () => {
    const reg = createRegistry()
    const h = reg.histogram('test_dur', 'Durasi', [0.1, 0.5, 1])
    h.observe({ route: '/a' }, 0.05)
    h.observe({ route: '/a' }, 0.3)
    h.observe({ route: '/a' }, 2.0)

    const [entry] = h.entries()
    assert.deepEqual(entry.buckets, [
      { le: 0.1, count: 1 },
      { le: 0.5, count: 2 },
      { le: 1, count: 2 },
      { le: Infinity, count: 3 },
    ])
    assert.equal(entry.count, 3)
    assert.ok(Math.abs(entry.sum - 2.35) < 1e-6)
  })

  it('nilai label dan help di-escape pada render Prometheus', () => {
    const reg = createRegistry()
    const c = reg.counter('test_escape', 'Baris 1\nBaris "2" \\ akhir')
    c.inc({ msg: 'a"b\nc\\d' })
    const text = reg.render()
    assert.ok(text.includes('# HELP test_escape Baris 1\\nBaris "2" \\\\ akhir'))
    assert.ok(text.includes('test_escape{msg="a\\"b\\nc\\\\d"} 1'))
  })

  it('routeLabel menormalisasi angka ke :id dan path tak dikenal menjadi other', () => {
    assert.equal(routeLabel('/products/123'), '/products/:id')
    assert.equal(routeLabel('/reviews/product/42'), '/reviews/product/:id')
    assert.equal(routeLabel('/orders/99/pay'), '/orders/:id/pay')
    assert.equal(routeLabel('/acak-83fh2'), 'other')
  })

  it('quantile cocok dengan perhitungan tangan', () => {
    const buckets = [
      { le: 0.05, count: 60 },
      { le: 0.1, count: 85 },
      { le: 0.25, count: 95 },
      { le: 0.5, count: 98 },
      { le: 1, count: 99 },
      { le: Infinity, count: 100 },
    ]
    assert.equal(quantile(0.95, buckets), 0.25)
    assert.equal(quantile(0.5, buckets), (0.05 * 50) / 60)
    assert.equal(quantile(0.95, [{ le: 0.1, count: 0 }, { le: Infinity, count: 0 }]), null)
    // Di atas bucket terakhir -> kembalikan batas terbesar sebelum +Inf
    assert.equal(quantile(0.99, [{ le: 1, count: 1 }, { le: Infinity, count: 10 }]), 1)
  })

  it('stats mengembalikan struktur ringkasan yang lengkap', () => {
    const s = stats()
    assert.equal(typeof s.uptimeSeconds, 'number')
    assert.equal(typeof s.inflight, 'number')
    assert.ok('total' in s.requests)
    assert.ok('serverErrors' in s.requests)
    assert.ok(Array.isArray(s.latency.buckets))
    assert.ok(Array.isArray(s.routes))
    assert.ok(Array.isArray(s.upstreams))
  })
})

// =====================================================================
// 4. hook resilience (5 uji)
// =====================================================================
describe('hook resilience', () => {
  it('onRetry dipanggil sebelum menunggu dengan attempt, delayMs, dan error', async () => {
    const events = []
    let calls = 0
    const result = await retry(
      async () => {
        calls++
        if (calls < 3) throw new Error(`gagal-${calls}`)
        return 'ok'
      },
      {
        retries: 3,
        baseMs: 100,
        capMs: 400,
        random: () => 0.5,
        wait: async () => {},
        now: () => 1000,
        onRetry: (e) => events.push(e),
      },
    )

    assert.equal(result, 'ok')
    assert.equal(events.length, 2)
    assert.equal(events[0].attempt, 1)
    assert.equal(events[0].delayMs, 50)
    assert.equal(events[0].error.message, 'gagal-1')
    assert.equal(events[1].attempt, 2)
    assert.equal(events[1].delayMs, 100)
  })

  it('onRetry tidak dipanggil jika anggaran waktu habis', async () => {
    const events = []
    await assert.rejects(
      retry(
        async () => {
          throw new Error('gagal')
        },
        {
          retries: 2,
          baseMs: 100,
          capMs: 100,
          budgetMs: 50,
          random: () => 0.8, // delay = 80 >= 50
          wait: async () => {},
          now: () => 0,
          onRetry: (e) => events.push(e),
        },
      ),
    )
    assert.equal(events.length, 0)
  })

  it('onStateChange dipanggil saat closed -> open -> half-open -> closed', async () => {
    let time = 1000
    const transitions = []
    const breaker = createBreaker({
      name: 'review-service',
      failureThreshold: 2,
      resetMs: 500,
      now: () => time,
      onStateChange: (e) => transitions.push(e),
    })

    for (let i = 0; i < 2; i++) {
      await assert.rejects(breaker.execute(async () => { throw new Error('err') }))
    }
    time += 600
    await breaker.execute(async () => 'ok')

    assert.deepEqual(transitions, [
      { name: 'review-service', from: 'closed', to: 'open' },
      { name: 'review-service', from: 'open', to: 'half-open' },
      { name: 'review-service', from: 'half-open', to: 'closed' },
    ])
  })

  it('onStateChange melewati transisi yang tidak mengubah state', async () => {
    const transitions = []
    const breaker = createBreaker({
      name: 'product-service',
      onStateChange: (e) => transitions.push(e),
    })
    await breaker.execute(async () => 'ok')
    await breaker.execute(async () => 'ok')
    assert.equal(transitions.length, 0)
  })

  it('snapshot di dalam onStateChange sudah memuat state yang baru', async () => {
    let seenState
    const breaker = createBreaker({
      name: 'cart-service',
      failureThreshold: 1,
      onStateChange: () => {
        seenState = breaker.snapshot().state
      },
    })
    await assert.rejects(breaker.execute(async () => { throw new Error('err') }))
    assert.equal(seenState, 'open')
  })
})

// =====================================================================
// 5. monitor (7 uji)
// =====================================================================
describe('monitor', () => {
  const BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, '+Inf']
  const statsOf = (durations, serverErrors = 0) => {
    const buckets = BUCKETS.map((le) => ({
      le,
      count: durations.filter((d) => (le === '+Inf' ? true : d <= le)).length,
    }))
    return {
      uptimeSeconds: 10,
      inflight: 0,
      requests: { total: durations.length, serverErrors },
      latency: { buckets },
    }
  }
  const slow = (n, sec) => new Array(n).fill(sec)

  it('dengan pembacaan sebelumnya, hanya menghitung selisihnya', () => {
    const before = statsOf(slow(100, 0.03), 0)
    const after = statsOf([...slow(100, 0.03), ...slow(10, 0.8)], 4)
    const window = windowOf(before, after, 5)
    assert.equal(window.requests, 10)
    assert.equal(window.serverErrors, 4)
    assert.equal(window.perSecond, 2)
    assert.ok(window.p95Ms > 500, `p95 ${window.p95Ms}`)
  })

  it('windowOf mendeteksi restart gateway saat jumlah request mengecil', () => {
    const before = statsOf(slow(50, 0.02), 5)
    const after = statsOf(slow(4, 0.02), 1)
    const window = windowOf(before, after, 3)
    assert.equal(window.requests, 4)
    assert.equal(window.serverErrors, 1)
    assert.equal(window.perSecond, null)
  })

  it('evaluate melaporkan gateway tidak bisa dihubungi', () => {
    const warnings = evaluate({
      gateway: { up: false, circuits: [] },
      services: [],
      window: { requests: 0, serverErrors: 0, errorRate: 0, p95Ms: null },
    })
    assert.deepEqual(warnings, ['gateway tidak bisa dihubungi atau menolak akun pemantau'])
  })

  it('evaluate melaporkan service down dan breaker tidak closed', () => {
    const warnings = evaluate({
      gateway: {
        up: true,
        circuits: [{ name: 'review-service', state: 'open', failures: 5, retryAfterMs: 4000 }],
      },
      services: [
        { name: 'product-service', up: true, ms: 2 },
        { name: 'review-service', up: false, ms: null },
      ],
      window: { requests: 2, serverErrors: 0, errorRate: 0, p95Ms: 10 },
    })
    assert.ok(warnings.some((w) => w.includes('review-service tidak menjawab /health')))
    assert.ok(warnings.some((w) => w.includes('circuit breaker review-service sedang open')))
  })

  it('evaluate melaporkan 5xx melewati batas hanya jika memenuhi minRequests', () => {
    const lowCount = evaluate({
      gateway: { up: true, circuits: [] },
      services: [],
      window: { requests: limits.minRequests - 1, serverErrors: 5, errorRate: 0.5, p95Ms: 20 },
    })
    assert.equal(lowCount.length, 0)

    const highCount = evaluate({
      gateway: { up: true, circuits: [] },
      services: [],
      window: { requests: 20, serverErrors: 4, errorRate: 0.2, p95Ms: 20 },
    })
    assert.ok(highCount.some((w) => w.includes('20.0% request berakhir 5xx')))
  })

  it('evaluate melaporkan p95 melewati batas', () => {
    const warnings = evaluate({
      gateway: { up: true, circuits: [] },
      services: [],
      window: { requests: 5, serverErrors: 0, errorRate: 0, p95Ms: limits.p95Ms + 200 },
    })
    assert.ok(warnings.some((w) => w.includes(`p95 ${limits.p95Ms + 200} ms`)))
  })

  it('format menyusun ringkasan dan peringatan', () => {
    const text = format({
      time: new Date('2026-12-18T12:00:00'),
      gateway: {
        up: true,
        stats: { inflight: 1, uptimeSeconds: 65 },
        circuits: [{ name: 'product-service', state: 'closed', failures: 0, retryAfterMs: 0 }],
      },
      services: [{ name: 'product-service', up: true, ms: 3 }],
      window: { requests: 10, serverErrors: 0, perSecond: 3.33, errorRate: 0, p95Ms: 25 },
    })
    assert.ok(text.includes('gateway: up | request 10 (3.3/detik)'))
    assert.ok(text.includes('jalan 1 m 5 d'))
    assert.ok(text.includes('product-service'))
    assert.ok(text.includes('Tidak ada peringatan.'))
  })
})

// =====================================================================
// 6. gateway sungguhan (14 uji)
// =====================================================================
describe('gateway sungguhan', () => {
  const PORT = 18080
  const BASE = `http://127.0.0.1:${PORT}`
  const PORTS = { product: 18100, review: 18101, cart: 18102, order: 18103 }

  const services = {}
  let gwProcess
  const logs = []
  let rawOutput = ''
  const tokens = {}

  function startFakeService(name, port) {
    const state = { mode: 'ok', failCount: 0, seen: [] }
    const server = http.createServer((req, res) => {
      if (req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ status: 'ok', service: name }))
      }
      state.seen.push({ url: req.url, requestId: req.headers['x-request-id'] })

      if (state.mode === 'fail') {
        res.writeHead(503, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ message: 'service rusak' }))
      }
      if (state.mode === 'failFirst' && state.failCount > 0) {
        state.failCount--
        res.writeHead(503, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ message: 'gagal sementara' }))
      }
      if (state.mode === 'slow') {
        return setTimeout(() => {
          if (!res.writableEnded) {
            res.writeHead(200, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ message: 'ok', data: [] }))
          }
        }, 600)
      }

      res.writeHead(200, { 'Content-Type': 'application/json' })
      if (req.url === '/products') {
        return res.end(JSON.stringify({
          message: 'Berhasil',
          data: [
            { id: 1, name: 'Kopi', price: '10000' },
            { id: 2, name: 'Teh', price: '8000' },
          ],
        }))
      }
      if (req.url.startsWith('/products/')) {
        return res.end(JSON.stringify({ message: 'Berhasil', data: { id: 1, name: 'Kopi' } }))
      }
      if (req.url.startsWith('/reviews/product/')) {
        return res.end(JSON.stringify({
          message: 'Berhasil',
          data: { summary: { average_rating: 5, total_reviews: 1 }, reviews: [] },
        }))
      }
      return res.end(JSON.stringify({ message: 'Berhasil', data: {} }))
    })
    return new Promise((resolve) => {
      server.listen(port, '127.0.0.1', () => {
        services[name] = {
          server,
          state,
          get seen() {
            return state.seen
          },
          reset() {
            state.mode = 'ok'
            state.failCount = 0
            state.seen = []
          },
        }
        resolve()
      })
    })
  }

  async function req(path, { method = 'GET', body, id, as } = {}) {
    const headers = {}
    if (body) headers['Content-Type'] = 'application/json'
    if (id) headers['X-Request-Id'] = id
    if (as) headers.Authorization = `Bearer ${tokens[as]}`
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    })
    const text = await res.text()
    let json = null
    try { json = JSON.parse(text) } catch {}
    return { status: res.status, headers: res.headers, text, json }
  }

  const get = (path, opts) => req(path, opts)

  async function login(username, password = '12345678') {
    const res = await req('/auth/login', { method: 'POST', body: { username, password } })
    return res.status === 200 ? res.json.data.token : undefined
  }

  async function logsOf(requestId) {
    await sleep(40)
    return logs.filter((entry) => entry.requestId === requestId)
  }

  function parseMetrics(text) {
    const samples = []
    for (const line of text.split('\n')) {
      if (!line || line.startsWith('#')) continue
      const match = /^([a-zA-Z0-9_:]+)(?:\{([^}]*)\})?\s+([0-9.eE+-]+)$/.exec(line)
      if (!match) continue
      const labels = {}
      if (match[2]) {
        for (const pair of match[2].matchAll(/([a-zA-Z0-9_]+)="((?:\\.|[^"])*)"/g)) {
          labels[pair[1]] = pair[2]
        }
      }
      samples.push({ name: match[1], labels, value: Number(match[3]) })
    }
    return { samples }
  }

  before(async () => {
    await Promise.all([
      startFakeService('product', PORTS.product),
      startFakeService('review', PORTS.review),
      startFakeService('cart', PORTS.cart),
      startFakeService('order', PORTS.order),
    ])

    const env = {
      ...process.env,
      PORT: String(PORT),
      JWT_SECRET: 'rahasia-khusus-untuk-pengujian-saja-1234567890',
      PRODUCT_URL: `http://127.0.0.1:${PORTS.product}`,
      REVIEW_URL: `http://127.0.0.1:${PORTS.review}`,
      CART_URL: `http://127.0.0.1:${PORTS.cart}`,
      ORDER_URL: `http://127.0.0.1:${PORTS.order}`,
      UPSTREAM_TIMEOUT_MS: '300',
      RETRY_BASE_MS: '20',
      RETRY_CAP_MS: '100',
      BREAKER_THRESHOLD: '3',
      BREAKER_RESET_MS: '600',
      LOG_LEVEL: 'debug',
    }

    gwProcess = spawn(process.execPath, ['index.js'], {
      cwd: new URL('..', import.meta.url),
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    let buf = ''
    gwProcess.stdout.on('data', (chunk) => {
      const str = chunk.toString()
      rawOutput += str
      buf += str
      const parts = buf.split('\n')
      buf = parts.pop()
      for (const line of parts) {
        try { logs.push(JSON.parse(line)) } catch {}
      }
    })

    for (let i = 0; i < 40; i++) {
      try {
        const res = await fetch(`${BASE}/catalog`)
        if (res.ok) break
      } catch {}
      await sleep(50)
    }

    tokens.budi = await login('budi')
    tokens.admin = await login('admin')
  })

  after(async () => {
    gwProcess?.kill()
    await Promise.all(
      Object.values(services).map(({ server }) => new Promise((r) => (server.closeAllConnections(), server.close(r)))),
    )
  })

  it('ID dari client dikembalikan, dicatat di log, dan sampai ke service lewat proxy', async () => {
    services.product.reset()
    const res = await get('/products/1', { id: 'uji-proxy-0001' })
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('x-request-id'), 'uji-proxy-0001')
    assert.deepEqual(services.product.seen, [{ url: '/products/1', requestId: 'uji-proxy-0001' }])

    const entries = await logsOf('uji-proxy-0001')
    const access = entries.find((entry) => entry.msg === 'request selesai')
    assert.equal(access.path, '/products/1')
    assert.equal(access.status, 200)
    assert.equal(access.service, 'gateway')
    assert.equal(typeof access.ms, 'number')
  })

  it('tanpa ID dari client, gateway membuat UUID dan meneruskannya ke service', async () => {
    services.product.reset()
    const res = await get('/products/2')
    const id = res.headers.get('x-request-id')
    assert.match(id, /^[0-9a-f-]{36}$/i)
    assert.deepEqual(services.product.seen, [{ url: '/products/2', requestId: id }])
  })

  it('X-Request-Id yang tidak wajar diganti UUID baru', async () => {
    services.product.reset()
    const res = await get('/products/1', { id: 'pendek' })
    const id = res.headers.get('x-request-id')
    assert.notEqual(id, 'pendek')
    assert.match(id, /^[0-9a-f-]{36}$/i)
  })

  it('CORS exposedHeaders memuat X-Request-Id', async () => {
    const res = await fetch(`${BASE}/products/1`, { headers: { Origin: 'http://localhost:5173' } })
    const exposed = res.headers.get('access-control-expose-headers') ?? ''
    assert.ok(exposed.toLowerCase().includes('x-request-id'))
  })

  it('ID diteruskan ke semua service pada /catalog', async () => {
    services.product.reset()
    services.review.reset()
    const res = await get('/catalog', { id: 'uji-catalog-001' })
    assert.equal(res.status, 200)
    assert.equal(services.product.seen[0].requestId, 'uji-catalog-001')
    assert.equal(services.review.seen.length, 2)
    assert.ok(services.review.seen.every((s) => s.requestId === 'uji-catalog-001'))
  })

  it('log tidak memuat password maupun token', async () => {
    const wrong = await login('budi', 'password-yang-salah-123')
    assert.equal(wrong, undefined)
    const token = await login('budi')
    await get('/auth/me', { as: 'budi' })
    await sleep(60)

    assert.ok(logs.some((entry) => entry.msg === 'login gagal'))
    assert.ok(logs.some((entry) => entry.msg === 'login berhasil' && entry.userId === 1))
    assert.ok(!rawOutput.includes('12345678'))
    assert.ok(!rawOutput.includes('password-yang-salah-123'))
    assert.ok(!rawOutput.includes(token))
  })

  it('/metrics dan /health/stats menolak anonim (401) dan user biasa (403)', async () => {
    assert.equal((await get('/metrics')).status, 401)
    assert.equal((await get('/metrics', { as: 'budi' })).status, 403)
    assert.equal((await get('/health/stats')).status, 401)
    assert.equal((await get('/health/stats', { as: 'budi' })).status, 403)
  })

  it('/metrics mengembalikan format Prometheus untuk admin', async () => {
    const res = await get('/metrics', { as: 'admin' })
    assert.equal(res.status, 200)
    assert.ok(res.headers.get('content-type').includes('text/plain'))
    assert.ok(res.text.includes('# TYPE gateway_http_requests_total counter'))
    assert.ok(res.text.includes('# TYPE gateway_http_request_duration_seconds histogram'))
  })

  it('/health/stats mengembalikan ringkasan JSON untuk admin', async () => {
    const res = await get('/health/stats', { as: 'admin' })
    assert.equal(res.status, 200)
    assert.equal(typeof res.json.data.uptimeSeconds, 'number')
    assert.ok(res.json.data.requests.total >= 1)
    assert.ok(Array.isArray(res.json.data.latency.buckets))
  })

  it('path karangan tidak menambah deret baru di metrics', async () => {
    for (let i = 0; i < 25; i++) await get(`/acak-${i}-${Math.random()}`)
    await sleep(60)
    const parsed = parseMetrics((await get('/metrics', { as: 'admin' })).text)
    const routes = new Set(parsed.samples.filter((s) => s.labels.route).map((s) => s.labels.route))
    assert.ok(routes.has('other'))
    assert.ok([...routes].every((route) => !route.includes('acak')))
    const other = parsed.samples.find(
      (s) => s.name === 'gateway_http_requests_total' && s.labels.route === 'other' && s.labels.status === '404',
    )
    assert.ok(other.value >= 25)
  })

  it('/metrics tidak menghitung request ke /metrics dan /health/...', async () => {
    const before = (await get('/health/stats', { as: 'admin' })).json.data.requests.total
    await get('/metrics', { as: 'admin' })
    await get('/health/circuits', { as: 'admin' })
    const after = (await get('/health/stats', { as: 'admin' })).json.data.requests.total
    assert.equal(after, before)
  })

  it('retry pada upstream tercatat di log dan metrics', async () => {
    services.product.reset()
    services.product.state.mode = 'failFirst'
    services.product.state.failCount = 2

    const res = await get('/catalog', { id: 'uji-retry-log-01' })
    assert.equal(res.status, 200)

    const entries = await logsOf('uji-retry-log-01')
    const retries = entries.filter((e) => e.msg === 'mengulang panggilan ke service')
    assert.equal(retries.length, 2)
    assert.equal(retries[0].level, 'warn')

    const parsed = parseMetrics((await get('/metrics', { as: 'admin' })).text)
    const retryMetric = parsed.samples.find(
      (s) => s.name === 'gateway_upstream_retries_total' && s.labels.upstream === 'product-service',
    )
    assert.ok(retryMetric.value >= 2)
  })

  it('fallback katalog tanpa rating tercatat di log dan menjawab 200 degraded', async () => {
    services.product.reset()
    services.review.reset()
    services.review.state.mode = 'fail'

    const res = await get('/catalog', { id: 'uji-degraded-01' })
    assert.equal(res.status, 200)
    assert.deepEqual(res.json.meta.degraded, ['review-service'])

    const entries = await logsOf('uji-degraded-01')
    assert.ok(entries.some((e) => e.msg === 'katalog dikirim tanpa rating' && e.level === 'warn'))
  })

  it('circuit breaker terbuka tercatat di log dan metrics', async () => {
    services.review.reset()
    services.review.state.mode = 'fail'
    await get('/catalog', { id: 'uji-breaker-001' })
    await sleep(40)

    assert.ok(logs.some((e) => e.msg === 'circuit breaker berpindah keadaan' && e.to === 'open'))
    const parsed = parseMetrics((await get('/metrics', { as: 'admin' })).text)
    const state = parsed.samples.find(
      (s) => s.name === 'gateway_breaker_state' && s.labels.upstream === 'review-service',
    )
    assert.equal(state.value, 2)

    // Pulihkan review-service agar tidak mengganggu
    services.review.reset()
  })
})
