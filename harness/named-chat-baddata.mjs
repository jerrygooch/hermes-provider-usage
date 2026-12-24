/**
 * Focused harness for malformed usage payloads on the named-chat route.
 *
 * Mounts the REAL desktop/plugin.js register() contributions under jsdom +
 * React, opens a named chat, then feeds malformed /overview payloads. The
 * named chat must keep its own session.info route, must not invent a 0%
 * meter or borrow another provider's funding, and must not crash the chip
 * or the overview page.
 *
 * Usage: node --experimental-vm-modules harness/named-chat-baddata.mjs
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
  console.error(`NAMED-CHAT-BADDATA FAIL ${name}${detail ? `: ${detail}` : ''}`)
}
const check = (name, condition, detail = '') => {
  if (condition) console.log(`NAMED-CHAT-BADDATA PASS ${name}`)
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

async function harness(initial = {}) {
  const atoms = {
    model: makeAtom(initial.model ?? 'mimo-v2.5'),
    sessionId: makeAtom(initial.sessionId ?? undefined),
    profile: makeAtom(initial.profile ?? 'default'),
    connectionId: makeAtom(initial.connectionId ?? 'local'),
    gateway: makeAtom(initial.gateway ?? 'open'),
    focusedStoredSessionId: makeAtom(initial.storedSessionId ?? initial.sessionId ?? undefined)
  }
  if (initial.focusedOwner !== undefined) atoms.focusedOwner = makeAtom(initial.focusedOwner)
  if (initial.focusedProfile !== undefined) atoms.focusedProfile = makeAtom(initial.focusedProfile)

  const state = {
    model: atoms.model,
    focusedSessionId: atoms.sessionId,
    profile: atoms.profile,
    connectionId: atoms.connectionId,
    gateway: atoms.gateway,
    focusedStoredSessionId: atoms.focusedStoredSessionId
  }
  if (initial.focusedOwner !== undefined) state.focusedSessionOwner = atoms.focusedOwner
  if (initial.focusedProfile !== undefined) state.focusedSessionProfile = atoms.focusedProfile

  const setState = {
    sessionId: v => ReactAct(() => atoms.sessionId.set(v))
  }

  const listeners = new Map()
  const requests = []
  const navigations = []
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
      return req.promise
    },
    notify() {},
    navigate(path) { navigations.push(path) },
    openWorkspace() {}
  }

  let querySnap = { data: null, isLoading: false, isError: false, isFetching: false, error: null, refetch: () => {}, _v: 0 }
  const querySubs = new Set()
  function useQuery() {
    return React.useSyncExternalStore(h => { querySubs.add(h); return () => querySubs.delete(h) }, () => querySnap)
  }
  const setQuery = patch => {
    ReactAct(() => {
      querySnap = { ...querySnap, ...patch, _v: querySnap._v + 1 }
      for (const fn of querySubs) fn()
    })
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
  const context = vm.createContext({ console })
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
    rest: () => Promise.resolve({}),
    socket: () => () => {},
    storage: { get: () => undefined, set: () => {}, remove: () => {} },
    i18n: {}
  }
  mod.namespace.default.register(ctx)

  const pageContribution = contributions.find(c => c.area === 'routes')
  const chipContribution = contributions.find(c => c.area === 'statusBar.right')
  const paletteContribution = contributions.find(c => c.area === 'palette')
  const chipEl = React.createElement(chipContribution.render)
  const pageEl = React.createElement(pageContribution.render)

  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const inAct = fn => ReactAct(async () => { await fn() })
  const flush = async () => { await inAct(async () => {}); await inAct(async () => {}) }
  const mountChip = async () => { await inAct(async () => { root.render(chipEl) }); await flush() }
  const mountPage = async () => { await inAct(async () => { root.render(pageEl) }); await flush() }
  const text = () => container.textContent
  const unmount = () => { ReactAct(() => { root.unmount() }); document.body.removeChild(container) }

  return {
    contributions, pageContribution, paletteContribution, requests, navigations,
    setState, setQuery, mountChip, mountPage, text, unmount, flush, inAct,
    rememberedSession: sessionId => mod.namespace.rememberedSessionProvider(sessionId)
  }
}

const grokRow = () => ({
  id: 'xai-oauth',
  label: 'SuperGrok / xAI OAuth',
  available: true,
  plan: 'SuperGrok',
  limits: [{ id: 'default', label: 'SuperGrok', windows: [{ label: 'Subscription window', remaining_percent: 62 }] }],
  balances: [],
  details: []
})

const claudeRow = () => ({
  id: 'anthropic',
  label: 'Anthropic',
  available: true,
  plan: 'Claude',
  limits: [{ id: 'default', label: 'Claude', windows: [{ label: 'Subscription window', remaining_percent: 40 }] }],
  balances: [],
  details: []
})

const fixture = (overrides = {}) => ({
  version: 1,
  fetched_at: '2026-09-07T12:00:00Z',
  account_profile: 'default',
  active: { provider: 'xai-oauth', model: 'mimo-v2.5' },
  default_provider: 'xai-oauth',
  providers: [grokRow(), claudeRow()],
  ...overrides
})

const namedChat = {
  sessionId: 'named-chat-a',
  focusedOwner: { connectionId: 'local', profile: 'default' },
  focusedProfile: 'default'
}

async function openNamedChat(surface, payload) {
  const h = await harness(namedChat)
  h.setQuery({ data: payload, isLoading: false, isError: false })
  if (surface === 'chip') await h.mountChip()
  else await h.mountPage()
  if (h.requests[0]) {
    await h.inAct(async () => {
      h.requests[0].resolve({ info: { provider: 'xai-oauth' }, session_id: 'named-chat-a' })
    })
  }
  await h.flush()
  return h
}

async function applyPayload(h, payload) {
  h.setQuery({ data: payload, isLoading: false, isError: false })
  await h.flush()
}

function inventedZero(text) {
  return /\b0%\s*left\b/.test(text) || /\b0%\b/.test(text)
}

{
  const h = await openNamedChat('chip', fixture())
  check(
    'plugin registers the namespaced overview route',
    h.pageContribution?.data?.path === '/jg-provider-usage',
    String(h.pageContribution?.data?.path)
  )
  check(
    'named chat A requests session.info for its own session id',
    h.requests.length === 1 && h.requests[0].method === 'session.info' && h.requests[0].params?.session_id === 'named-chat-a',
    JSON.stringify(h.requests.map(r => ({ method: r.method, params: r.params })))
  )
  check('named chat A remembers its own provider', h.rememberedSession('named-chat-a') === 'xai-oauth', h.rememberedSession('named-chat-a'))
  check('named chat A chip shows that chat provider funding', h.text().includes('62% left'), h.text())
  h.unmount()
}

const malformedCases = [
  {
    name: 'providers is a string',
    payload: fixture({ providers: 'broken' }),
    chipMustNot: ['62% left', '40% left'],
    pageMustNot: ['62% left', '40% left']
  },
  {
    name: 'providers is an object',
    payload: fixture({ providers: { id: 'xai-oauth', remaining_percent: 62 } }),
    chipMustNot: ['62% left', '40% left'],
    pageMustNot: ['62% left', '40% left']
  },
  {
    name: 'providers is null',
    payload: fixture({ providers: null }),
    chipMustNot: ['62% left', '40% left'],
    pageMustNot: ['62% left', '40% left']
  },
  {
    name: 'providers array contains a null row',
    payload: fixture({ providers: [null, grokRow()] }),
    chipMustHave: ['62% left'],
    pageMustHave: ['62% left']
  },
  {
    name: 'providers array contains a string row',
    payload: fixture({ providers: ['xai-oauth'] }),
    chipMustNot: ['62% left', '40% left'],
    pageMustNot: ['62% left', '40% left']
  },
  {
    name: 'limits is not an array',
    payload: fixture({ providers: [{ ...grokRow(), limits: 'nope' }] }),
    chipMustNot: ['62% left', '0% left'],
    pageMustNot: ['62% left', '0% left']
  },
  {
    name: 'windows is not an array',
    payload: fixture({ providers: [{ ...grokRow(), limits: [{ id: 'default', windows: 'nope' }] }] }),
    chipMustNot: ['62% left', '0% left'],
    pageMustNot: ['62% left', '0% left']
  },
  {
    name: 'remaining_percent is null',
    payload: fixture({ providers: [{ ...grokRow(), limits: [{ id: 'default', windows: [{ label: 'Subscription window', remaining_percent: null }] }] }] }),
    chipMustNot: ['62% left', '0% left'],
    pageMustNot: ['62% left', '0% left']
  },
  {
    name: 'remaining_percent is an empty string',
    payload: fixture({ providers: [{ ...grokRow(), limits: [{ id: 'default', windows: [{ label: 'Subscription window', remaining_percent: '' }] }] }] }),
    chipMustNot: ['62% left', '0% left'],
    pageMustNot: ['62% left', '0% left']
  },
  {
    name: 'remaining_percent is n/a',
    payload: fixture({ providers: [{ ...grokRow(), limits: [{ id: 'default', windows: [{ label: 'Subscription window', remaining_percent: 'n/a' }] }] }] }),
    chipMustNot: ['62% left', '0% left'],
    pageMustNot: ['62% left', '0% left']
  },
  {
    name: 'remaining_percent is NaN',
    payload: fixture({ providers: [{ ...grokRow(), limits: [{ id: 'default', windows: [{ label: 'Subscription window', remaining_percent: Number.NaN }] }] }] }),
    chipMustNot: ['62% left', '0% left'],
    pageMustNot: ['62% left', '0% left']
  },
  {
    name: 'balances is not an array',
    payload: fixture({ providers: [{ id: 'xai-oauth', label: 'Grok', available: true, limits: [], balances: { amount: 12, currency: 'USD' } }] }),
    chipMustNot: ['$12.00', '62% left', '0% left'],
    pageMustNot: ['$12.00', '62% left', '0% left']
  },
  {
    name: 'account_profile names another profile',
    payload: fixture({ account_profile: 'Alice' }),
    chipMustNot: ['62% left', '40% left'],
    pageMustNot: ['62% left', '40% left']
  },
  {
    name: 'named-chat provider row is missing',
    payload: fixture({ providers: [claudeRow()] }),
    chipMustNot: ['62% left', '40% left'],
    pageMustNot: ['62% left']
  },
  {
    name: 'payload is a string',
    payload: 'not-an-overview',
    chipMustNot: ['62% left', '40% left'],
    pageMustNot: ['62% left', '40% left']
  },
  {
    name: 'payload is an array',
    payload: [],
    chipMustNot: ['62% left', '40% left'],
    pageMustNot: ['62% left', '40% left']
  },
  {
    name: 'official_coverage is an array',
    payload: fixture({ official_coverage: ['quota'] }),
    chipMustHave: ['62% left'],
    pageMustHave: ['Coverage inventory unavailable']
  }
]

for (const scenario of malformedCases) {
  for (const surface of ['chip', 'page']) {
    const label = `${surface} survives ${scenario.name}`
    let h
    try {
      h = await openNamedChat(surface, fixture())
      await applyPayload(h, scenario.payload)
      const text = h.text()
      const mustHave = surface === 'chip' ? (scenario.chipMustHave || []) : (scenario.pageMustHave || [])
      const mustNot = surface === 'chip' ? (scenario.chipMustNot || []) : (scenario.pageMustNot || [])
      const missing = mustHave.filter(needle => !text.includes(needle))
      const leaked = mustNot.filter(needle => text.includes(needle))
      const zero = inventedZero(text) && !(scenario.chipMustHave || []).includes('0% left')
      check(label, missing.length === 0 && leaked.length === 0 && !zero, [
        missing.length ? `missing ${missing.join(', ')}` : '',
        leaked.length ? `leaked ${leaked.join(', ')}` : '',
        zero ? 'invented a 0% meter' : '',
        text
      ].filter(Boolean).join(' | '))
      check(
        `${surface} keeps named-chat A provider after ${scenario.name}`,
        h.rememberedSession('named-chat-a') === 'xai-oauth',
        h.rememberedSession('named-chat-a')
      )
    } catch (err) {
      fail(label, err && err.message ? err.message : String(err))
    } finally {
      try { h?.unmount() } catch { /* already unmounted or never mounted */ }
    }
  }
}

{
  let h
  try {
    h = await openNamedChat('chip', fixture())
    await applyPayload(h, fixture({ providers: 'broken' }))
    await applyPayload(h, fixture())
    check('named chat A chip recovers after a malformed payload', h.text().includes('62% left'), h.text())

    h.setState.sessionId('named-chat-b')
    await h.flush()
    check(
      'switching to named chat B still requests session.info for B after bad data',
      h.requests.length === 2 && h.requests[1].params?.session_id === 'named-chat-b',
      JSON.stringify(h.requests.map(r => r.params))
    )
    await h.inAct(async () => { h.requests[1].resolve({ info: { provider: 'anthropic' }, session_id: 'named-chat-b' }) })
    check('named chat B remembers its own provider after bad data', h.rememberedSession('named-chat-b') === 'anthropic', h.rememberedSession('named-chat-b'))
    check('named chat A keeps its provider after the switch', h.rememberedSession('named-chat-a') === 'xai-oauth', h.rememberedSession('named-chat-a'))
    check('chip follows named chat B and does not keep A funding', h.text().includes('40% left') && !h.text().includes('62% left'), h.text())

    h.paletteContribution?.data?.run?.()
    check(
      'opening usage from the named chat still navigates to the registered overview route',
      h.navigations.length === 1 && h.navigations[0] === '/jg-provider-usage',
      JSON.stringify(h.navigations)
    )
  } catch (err) {
    fail('named chat recovers and still routes after a malformed payload', err && err.message ? err.message : String(err))
  } finally {
    try { h?.unmount() } catch { /* already unmounted or never mounted */ }
  }
}

{
  let h
  try {
    h = await openNamedChat('page', fixture())
    await applyPayload(h, fixture({
      providers: [{ ...grokRow(), limits: [{ id: 'default', windows: [{ label: 'Subscription window', remaining_percent: null }] }] }]
    }))
    check('page does not invent 0% left for a null remaining_percent', !h.text().includes('0% left') && !h.text().includes('62% left'), h.text())
    await applyPayload(h, fixture())
    check('page recovers named-chat funding after a malformed window', h.text().includes('62% left'), h.text())
  } catch (err) {
    fail('page recovers after a malformed window', err && err.message ? err.message : String(err))
  } finally {
    try { h?.unmount() } catch { /* already unmounted or never mounted */ }
  }
}

if (failures > 0) {
  console.error(`named_chat_baddata_harness=FAIL failures=${failures}`)
  process.exit(1)
}
console.log('named_chat_baddata_harness=PASS')
