/**
 * Focused harness for named-chat routing on the Provider Usage plugin.
 *
 * Mounts the REAL desktop/plugin.js register() contributions under jsdom +
 * React, then checks that a named chat keeps its own session.info route, that
 * switching named chats does not inherit the previous chat's provider, and
 * that opening the overview navigates to the registered namespaced route
 * without stamping the chat provider onto that path.
 *
 * Usage: node --experimental-vm-modules harness/named-chat-route.mjs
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
  console.error(`NAMED-CHAT FAIL ${name}${detail ? `: ${detail}` : ''}`)
}
const check = (name, condition, detail = '') => {
  if (condition) console.log(`NAMED-CHAT PASS ${name}`)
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

  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const inAct = fn => ReactAct(async () => { await fn() })
  const flush = async () => { await inAct(async () => {}); await inAct(async () => {}) }
  const mountChip = async () => { await inAct(async () => { root.render(chipEl) }); await flush() }
  const text = () => container.textContent
  const unmount = () => { ReactAct(() => { root.unmount() }); document.body.removeChild(container) }

  return {
    contributions, pageContribution, paletteContribution, requests, navigations,
    setState, setQuery, mountChip, text, unmount, flush, inAct,
    rememberedSession: sessionId => mod.namespace.rememberedSessionProvider(sessionId)
  }
}

const fixture = () => ({
  version: 1,
  fetched_at: '2026-09-07T12:00:00Z',
  account_profile: 'default',
  active: { provider: 'xai-oauth', model: 'mimo-v2.5' },
  default_provider: 'xai-oauth',
  providers: [
    { id: 'xai-oauth', label: 'SuperGrok / xAI OAuth', available: true, plan: 'SuperGrok', limits: [{ id: 'default', label: 'SuperGrok', windows: [{ label: 'Subscription window', remaining_percent: 62 }] }], balances: [], details: [] },
    { id: 'anthropic', label: 'Anthropic', available: true, plan: 'Claude', limits: [{ id: 'default', label: 'Claude', windows: [{ label: 'Subscription window', remaining_percent: 40 }] }], balances: [], details: [] }
  ]
})

{
  const h = await harness({
    sessionId: 'named-chat-a',
    focusedOwner: { connectionId: 'local', profile: 'default' },
    focusedProfile: 'default'
  })

  check(
    'plugin registers the namespaced overview route',
    h.pageContribution?.data?.path === '/jg-provider-usage',
    String(h.pageContribution?.data?.path)
  )

  h.setQuery({ data: fixture(), isLoading: false, isError: false })
  await h.mountChip()
  check(
    'named chat A requests session.info for its own session id',
    h.requests.length === 1 && h.requests[0].method === 'session.info' && h.requests[0].params?.session_id === 'named-chat-a',
    JSON.stringify(h.requests.map(r => ({ method: r.method, params: r.params })))
  )

  await h.inAct(async () => { h.requests[0].resolve({ info: { provider: 'xai-oauth' }, session_id: 'named-chat-a' }) })
  check('named chat A remembers its own provider', h.rememberedSession('named-chat-a') === 'xai-oauth', h.rememberedSession('named-chat-a'))
  check('named chat A chip shows that chat provider funding', h.text().includes('62% left'), h.text())

  h.setState.sessionId('named-chat-b')
  await h.flush()
  check(
    'switching to named chat B requests session.info for B, not A',
    h.requests.length === 2 && h.requests[1].params?.session_id === 'named-chat-b',
    JSON.stringify(h.requests.map(r => r.params))
  )

  await h.inAct(async () => { h.requests[1].resolve({ info: { provider: 'anthropic' }, session_id: 'named-chat-b' }) })
  check('named chat B remembers its own provider', h.rememberedSession('named-chat-b') === 'anthropic', h.rememberedSession('named-chat-b'))
  check('named chat A keeps its provider after the switch', h.rememberedSession('named-chat-a') === 'xai-oauth', h.rememberedSession('named-chat-a'))
  check('chip follows named chat B and does not keep A funding', h.text().includes('40% left') && !h.text().includes('62% left'), h.text())

  h.paletteContribution?.data?.run?.()
  check(
    'opening usage from the named chat navigates to the registered overview route',
    h.navigations.length === 1 && h.navigations[0] === '/jg-provider-usage',
    JSON.stringify(h.navigations)
  )
  check(
    'overview route is not rewritten with a named-chat provider',
    h.navigations.every(path => path === '/jg-provider-usage' && !String(path).includes('anthropic') && !String(path).includes('xai-oauth')),
    JSON.stringify(h.navigations)
  )

  h.unmount()
}

if (failures > 0) {
  console.error(`named_chat_route_harness=FAIL failures=${failures}`)
  process.exit(1)
}
console.log('named_chat_route_harness=PASS')
