/**
 * Focused harness for two profiles reporting usage separately.
 *
 * Mounts the REAL desktop/plugin.js register() contributions under jsdom +
 * React. Each profile's /overview payload is keyed by the profile the plugin
 * requests. Switching profiles must show that profile's usage, keep the other
 * profile's figures off screen, and restore the first profile on return.
 *
 * Usage: node --experimental-vm-modules harness/multiprofile.mjs
 */

import fs from 'node:fs'
import vm from 'node:vm'
import { JSDOM } from 'jsdom'
import { fileURLToPath } from 'node:url'

const pluginPath = fileURLToPath(new URL('../desktop/plugin.js', import.meta.url))
const source = fs.readFileSync(pluginPath, 'utf8')

const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true })
const win = dom.window
for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'SVGElement', 'Element', 'Node', 'Text', 'Comment', 'DocumentFragment', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'MutationObserver', 'VisualViewport', 'DOMParser', 'Image', 'Option', 'CSS', 'CSSStyleDeclaration']) {
  try {
    if (win[key] !== undefined) globalThis[key] = win[key]
  } catch {
    // Host may expose read-only globals; jsdom already wins or the default is enough.
  }
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const React = (await import('react')).default
const { createRoot } = await import('react-dom/client')
const ReactAct = typeof React.act === 'function' ? React.act : (await import('react-dom/test-utils')).act
const JsxRuntime = (await import('react/jsx-runtime')).default ?? (await import('react/jsx-runtime'))

let failures = 0
const fail = (name, detail = '') => {
  failures += 1
  console.error(`MULTIPROFILE FAIL ${name}${detail ? `: ${detail}` : ''}`)
}
const check = (name, condition, detail = '') => {
  if (condition) console.log(`MULTIPROFILE PASS ${name}`)
  else fail(name, detail)
}

function makeAtom(initial) {
  let value = initial
  const subs = new Set()
  return {
    get() { return value },
    set(next) { value = next; for (const fn of subs) fn() },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn) }
  }
}

const sdkComponent = ({ children, ...rest }) => React.createElement('span', rest, children)

const ALPHA = {
  profile: 'alpha',
  sessionId: 'sess-alpha',
  remaining: 71,
  provider: 'xai-oauth'
}
const BETA = {
  profile: 'beta',
  sessionId: 'sess-beta',
  remaining: 23,
  provider: 'xai-oauth'
}

function overviewFor(profile, remaining, extras = {}) {
  return {
    version: 1,
    fetched_at: '2026-09-07T12:00:00Z',
    account_profile: profile,
    active: { provider: 'xai-oauth', model: 'mimo-v2.5' },
    default_provider: 'xai-oauth',
    providers: [
      {
        id: 'xai-oauth',
        label: 'SuperGrok / xAI OAuth',
        available: true,
        plan: 'SuperGrok',
        limits: [{ id: 'default', label: 'SuperGrok', windows: [{ label: 'Subscription window', remaining_percent: remaining }] }],
        balances: [],
        details: []
      }
    ],
    ...extras
  }
}

const ACCOUNTS = {
  alpha: overviewFor('alpha', ALPHA.remaining),
  beta: overviewFor('beta', BETA.remaining)
}

async function harness(initial = {}, options = {}) {
  const atoms = {
    model: makeAtom(initial.model ?? 'mimo-v2.5'),
    sessionId: makeAtom(initial.sessionId ?? ALPHA.sessionId),
    profile: makeAtom(initial.profile ?? ALPHA.profile),
    connectionId: makeAtom(initial.connectionId ?? 'local'),
    gateway: makeAtom(initial.gateway ?? 'open'),
    focusedStoredSessionId: makeAtom(initial.storedSessionId ?? initial.sessionId ?? ALPHA.sessionId),
    focusedOwner: makeAtom(initial.focusedOwner ?? { connectionId: 'local', profile: initial.profile ?? ALPHA.profile }),
    focusedProfile: makeAtom(initial.focusedProfile ?? initial.profile ?? ALPHA.profile)
  }

  const state = {
    model: atoms.model,
    focusedSessionId: atoms.sessionId,
    profile: atoms.profile,
    connectionId: atoms.connectionId,
    gateway: atoms.gateway,
    focusedStoredSessionId: atoms.focusedStoredSessionId,
    focusedSessionOwner: atoms.focusedOwner,
    focusedSessionProfile: atoms.focusedProfile
  }

  const setWorld = partial => {
    ReactAct(() => {
      if (partial.sessionId !== undefined) {
        atoms.sessionId.set(partial.sessionId)
        atoms.focusedStoredSessionId.set(partial.sessionId)
      }
      if (partial.profile !== undefined) atoms.profile.set(partial.profile)
      if (partial.focusedOwner !== undefined) atoms.focusedOwner.set(partial.focusedOwner)
      if (partial.focusedProfile !== undefined) atoms.focusedProfile.set(partial.focusedProfile)
      if (partial.connectionId !== undefined) atoms.connectionId.set(partial.connectionId)
      if (partial.gateway !== undefined) atoms.gateway.set(partial.gateway)
    })
  }

  const listeners = new Map()
  const requests = []
  const restCalls = []
  const host = {
    state,
    onEvent(type, fn) {
      let set = listeners.get(type)
      if (!set) { set = new Set(); listeners.set(type, set) }
      set.add(fn)
      return () => set.delete(fn)
    },
    request(method, params) {
      const req = { method, params, resolve: null, reject: null }
      req.promise = new Promise((res, rej) => { req.resolve = res; req.reject = rej })
      requests.push(req)
      if (method === 'session.info') {
        const sessionId = params?.session_id
        const provider = sessionId === BETA.sessionId ? BETA.provider : ALPHA.provider
        queueMicrotask(() => req.resolve({ info: { provider, session_id: sessionId }, session_id: sessionId }))
      }
      return req.promise
    },
    notify() {},
    navigate() {},
    openWorkspace() {}
  }

  const queryCache = new Map()
  const queryKeyOf = key => {
    try { return JSON.stringify(key) } catch { return String(key) }
  }

  function useQuery(config) {
    const cacheKey = queryKeyOf(config?.queryKey)
    const enabled = config?.enabled === true
    const [snap, setSnap] = React.useState(() => {
      const cached = queryCache.get(cacheKey)
      if (!enabled) return { data: cached, isLoading: false, isError: false, isFetching: false, error: null }
      return { data: cached, isLoading: cached === undefined, isError: false, isFetching: cached === undefined, error: null }
    })

    React.useEffect(() => {
      if (!enabled || typeof config?.queryFn !== 'function') return undefined
      let alive = true
      Promise.resolve()
        .then(() => config.queryFn())
        .then(data => {
          if (!alive) return
          queryCache.set(cacheKey, data)
          setSnap({ data, isLoading: false, isError: false, isFetching: false, error: null })
        })
        .catch(error => {
          if (!alive) return
          setSnap({ data: queryCache.get(cacheKey), isLoading: false, isError: true, isFetching: false, error })
        })
      return () => { alive = false }
    }, [cacheKey, enabled])

    return {
      ...snap,
      refetch: () => config.queryFn()
    }
  }

  function useValue(atomLike) {
    if (atomLike === undefined || atomLike === null) return null
    if (typeof atomLike.get !== 'function') return atomLike
    return React.useSyncExternalStore(h => atomLike.subscribe(h), () => atomLike.get())
  }

  const reactBoxed = { useEffect: React.useEffect, useState: React.useState, useRef: React.useRef, useCallback: undefined }
  const sdkValues = {
    Badge: sdkComponent, Button: sdkComponent, Loader: sdkComponent, RowButton: sdkComponent, StatusDot: sdkComponent, Tip: sdkComponent,
    Popover: sdkComponent, PopoverContent: sdkComponent, PopoverTrigger: sdkComponent,
    ROUTES_AREA: 'routes', SIDEBAR_NAV_AREA: 'sidebar-nav', PALETTE_AREA: 'palette',
    host, haptic: () => {}, icons: new Proxy({}, { get: () => sdkComponent }),
    useQuery, useValue
  }
  const context = vm.createContext({ console, setTimeout, clearTimeout, Date, queueMicrotask })
  function makeSynthetic(identifier, values) {
    return new vm.SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values)) this.setExport(key, value)
    }, { context, identifier })
  }
  const deps = new Map([
    ['@hermes/plugin-sdk', makeSynthetic('@hermes/plugin-sdk', sdkValues)],
    ['react', makeSynthetic('react', reactBoxed)],
    ['react/jsx-runtime', makeSynthetic('react/jsx-runtime', { jsx: JsxRuntime.jsx, jsxs: JsxRuntime.jsxs })]
  ])

  const mod = new vm.SourceTextModule(source, { context, identifier: pluginPath })
  await mod.link(spec => {
    const dep = deps.get(spec)
    if (!dep) throw new Error(`Unexpected import: ${spec}`)
    return dep
  })
  await mod.evaluate()

  const contributions = []
  const ctx = {
    register: c => contributions.push(c),
    rest: (pathStr, opts) => {
      const profile = String(opts?.body?.profile || '').trim()
      restCalls.push({ path: pathStr, profile, body: opts?.body || null })
      if (pathStr !== '/overview') return Promise.resolve({})
      if (options.mismatchProfile && profile === options.mismatchProfile) {
        return Promise.resolve(ACCOUNTS.alpha)
      }
      const payload = ACCOUNTS[profile]
      if (!payload) {
        const error = new Error(`no fixture for profile ${profile}`)
        error.status = 404
        return Promise.reject(error)
      }
      return Promise.resolve(payload)
    },
    socket: () => () => {},
    storage: { get: () => undefined, set: () => {}, remove: () => {} },
    i18n: {}
  }
  mod.namespace.default.register(ctx)

  const chipEl = React.createElement(contributions.find(c => c.area === 'statusBar.right').render)
  const pageEl = React.createElement(contributions.find(c => c.area === 'routes').render)

  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const inAct = fn => ReactAct(async () => { await fn() })
  const flush = async () => { await inAct(async () => {}); await inAct(async () => {}) }
  const mountChip = async () => { await inAct(async () => { root.render(chipEl) }); await flush() }
  const mountPage = async () => { await inAct(async () => { root.render(pageEl) }); await flush() }
  const text = () => container.textContent
  const unmount = () => { ReactAct(() => { root.unmount() }); document.body.removeChild(container) }
  const waitFor = async (pred, label) => {
    for (let i = 0; i < 25; i += 1) {
      if (pred()) return true
      await flush()
    }
    return pred()
  }

  return {
    restCalls, requests, setWorld, mountChip, mountPage, text, unmount, flush, waitFor,
    usageKey: (fetchProfile, source) => mod.namespace.providerUsageQueryKey(fetchProfile, source),
    sourceId: (connectionId, profile) => mod.namespace.activeSourceId(connectionId, profile)
  }
}

function switchTo(h, account) {
  h.setWorld({
    profile: account.profile,
    sessionId: account.sessionId,
    focusedOwner: { connectionId: 'local', profile: account.profile },
    focusedProfile: account.profile
  })
}

const alphaFigure = `${ALPHA.remaining}% left`
const betaFigure = `${BETA.remaining}% left`

// ── Chip: alpha reports its own usage, then beta reports separately. ────────
{
  const h = await harness({
    profile: ALPHA.profile,
    sessionId: ALPHA.sessionId,
    focusedOwner: { connectionId: 'local', profile: ALPHA.profile },
    focusedProfile: ALPHA.profile
  })
  await h.mountChip()
  await h.waitFor(() => h.text().includes(alphaFigure), 'alpha chip')
  check('alpha chip requests /overview for alpha', h.restCalls.some(call => call.path === '/overview' && call.profile === 'alpha'), JSON.stringify(h.restCalls))
  check('alpha chip shows alpha usage', h.text().includes(alphaFigure), h.text())
  check('alpha chip does not show beta usage', !h.text().includes(betaFigure), h.text())

  switchTo(h, BETA)
  await h.flush()
  await h.waitFor(() => h.text().includes(betaFigure), 'beta chip')
  check('beta chip requests /overview for beta', h.restCalls.some(call => call.path === '/overview' && call.profile === 'beta'), JSON.stringify(h.restCalls))
  check('beta chip shows beta usage', h.text().includes(betaFigure), h.text())
  check('beta chip does not keep alpha usage', !h.text().includes(alphaFigure), h.text())

  switchTo(h, ALPHA)
  await h.flush()
  await h.waitFor(() => h.text().includes(alphaFigure), 'alpha return chip')
  check('returning to alpha restores alpha usage', h.text().includes(alphaFigure), h.text())
  check('returning to alpha does not keep beta usage', !h.text().includes(betaFigure), h.text())

  const keyAlpha = JSON.stringify(h.usageKey('alpha', h.sourceId('local', 'alpha')))
  const keyBeta = JSON.stringify(h.usageKey('beta', h.sourceId('local', 'beta')))
  check('alpha and beta usage caches are distinct', keyAlpha !== keyBeta, `${keyAlpha} vs ${keyBeta}`)
  h.unmount()
}

// ── Page: each profile's overview lists that profile's scope and figures. ──
{
  const h = await harness({
    profile: ALPHA.profile,
    sessionId: ALPHA.sessionId,
    focusedOwner: { connectionId: 'local', profile: ALPHA.profile },
    focusedProfile: ALPHA.profile
  })
  await h.mountPage()
  await h.waitFor(() => h.text().includes(alphaFigure), 'alpha page')
  check('alpha page names Scope alpha', h.text().includes('Scope alpha'), h.text())
  check('alpha page shows alpha usage', h.text().includes(alphaFigure), h.text())
  check('alpha page does not show beta usage', !h.text().includes(betaFigure), h.text())

  switchTo(h, BETA)
  await h.flush()
  await h.waitFor(() => h.text().includes(betaFigure) && h.text().includes('Scope beta'), 'beta page')
  check('beta page names Scope beta', h.text().includes('Scope beta'), h.text())
  check('beta page shows beta usage', h.text().includes(betaFigure), h.text())
  check('beta page does not keep alpha usage', !h.text().includes(alphaFigure), h.text())
  check('beta page does not keep Scope alpha', !h.text().includes('Scope alpha'), h.text())
  h.unmount()
}

// ── Mismatch: a beta request that returns alpha's account must not paint
//    alpha's figures under beta. ────────────────────────────────────────────
{
  const h = await harness({
    profile: BETA.profile,
    sessionId: BETA.sessionId,
    focusedOwner: { connectionId: 'local', profile: BETA.profile },
    focusedProfile: BETA.profile
  }, { mismatchProfile: 'beta' })
  await h.mountChip()
  await h.waitFor(() => h.restCalls.some(call => call.profile === 'beta'), 'mismatch rest')
  await h.flush()
  check('mismatched beta payload does not show alpha usage on the chip', !h.text().includes(alphaFigure), h.text())
  check('mismatched beta payload does not invent beta usage', !h.text().includes(betaFigure), h.text())
  h.unmount()
}

// ── Local bot: focused alpha on the same machine is fetched as alpha even
//    when the active socket is still on beta. ────────────────────────────────
{
  const h = await harness({
    profile: BETA.profile,
    sessionId: ALPHA.sessionId,
    focusedOwner: { connectionId: 'local', profile: ALPHA.profile },
    focusedProfile: ALPHA.profile
  })
  await h.mountPage()
  await h.waitFor(() => h.text().includes(alphaFigure), 'local-bot alpha page')
  check('local focused alpha requests /overview for alpha', h.restCalls.some(call => call.profile === 'alpha'), JSON.stringify(h.restCalls))
  check('local focused alpha page shows alpha usage', h.text().includes(alphaFigure), h.text())
  check('local focused alpha page does not show beta usage', !h.text().includes(betaFigure), h.text())
  h.unmount()
}

if (failures > 0) {
  console.error(`multiprofile_harness=FAIL failures=${failures}`)
  process.exit(1)
}
console.log('multiprofile_harness=PASS')
