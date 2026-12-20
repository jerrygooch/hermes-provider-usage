/**
 * Focused uniform-provider UX source tests.
 *
 * These tests execute desktop/plugin.js with real React. Pure reading checks,
 * SSR markup checks, and mounted jsdom interaction checks are intentionally in
 * one suite so the collapsed/expanded/picker/settings contract shares fixtures.
 * No provider account, network, credential, or background telemetry is used.
 */
import fs from 'node:fs'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'

const pluginPath = fileURLToPath(new URL('../desktop/plugin.js', import.meta.url))
const source = fs.readFileSync(pluginPath, 'utf8')
const React = (await import('react')).default
const { renderToStaticMarkup } = await import('react-dom/server')
const JsxRuntime = await import('react/jsx-runtime')
const jsxRuntime = JsxRuntime.default ?? JsxRuntime

let failures = 0
function check(name, condition, detail = '') {
  if (condition) console.log(`UNIFORM UX PASS ${name}`)
  else {
    failures += 1
    console.error(`UNIFORM UX FAIL ${name}${detail ? `: ${detail}` : ''}`)
  }
}
function includes(name, html, needle) {
  check(name, html.includes(needle), `missing ${JSON.stringify(needle)}`)
}
function excludes(name, html, needle) {
  check(name, !html.includes(needle), `unexpected ${JSON.stringify(needle)}`)
}
function synthetic(context, identifier, values) {
  return new vm.SyntheticModule(Object.keys(values), function () {
    for (const [key, value] of Object.entries(values)) this.setExport(key, value)
  }, { context, identifier })
}
async function loadModule(sdkValues) {
  const context = vm.createContext({ console })
  const dependencies = new Map([
    ['@hermes/plugin-sdk', synthetic(context, '@hermes/plugin-sdk', sdkValues)],
    ['react', synthetic(context, 'react', {
      useEffect: React.useEffect,
      useState: React.useState,
      useRef: React.useRef
    })],
    ['react/jsx-runtime', synthetic(context, 'react/jsx-runtime', {
      jsx: jsxRuntime.jsx,
      jsxs: jsxRuntime.jsxs
    })]
  ])
  const mod = new vm.SourceTextModule(source, { context, identifier: pluginPath })
  await mod.link(specifier => {
    const dependency = dependencies.get(specifier)
    if (!dependency) throw new Error(`Unexpected import: ${specifier}`)
    return dependency
  })
  await mod.evaluate()
  return mod
}

const resetAt = new Date(Date.now() + 90 * 60_000).toISOString()
const codex = {
  id: 'openai-codex',
  label: 'OpenAI Codex',
  available: true,
  source: 'usage_api',
  plan: 'ChatGPT Plus',
  limits: [{
    id: 'default',
    label: 'Codex',
    windows: [
      { label: '5-hour', remaining_percent: 8, reset_at: resetAt },
      { label: 'Weekly', remaining_percent: 40 }
    ]
  }],
  balances: [{ label: 'Extra usage', amount: 4, currency: 'USD' }],
  details: []
}
const anthropic = {
  id: 'anthropic',
  label: 'Anthropic / Claude',
  available: true,
  source: 'usage_api',
  plan: 'Claude Pro',
  limits: [{ id: 'default', label: 'Claude', windows: [{ label: 'Weekly', remaining_percent: 70 }] }],
  balances: [],
  details: []
}
const unavailable = {
  id: 'deepseek',
  label: 'DeepSeek',
  available: false,
  unavailable_reason: 'No account reading is available.',
  limits: [{ id: 'default', label: 'Unknown', windows: [{ label: 'Weekly', remaining_percent: null, used: null }] }],
  balances: []
}
const google = {
  id: 'google-ai-ultra',
  label: 'Google AI Ultra',
  available: true,
  limits: [],
  balances: [],
  oauth_session: { connected: true, expired: false },
  local_usage: {
    source: 'local_state_db',
    scope_note: 'Tracked on this Hermes device only.',
    windows: [{ id: 'monthly', short_label: '30d', label: 'Last 30 days', requests: 3, total_tokens: 1200 }]
  }
}
const ollama = {
  id: 'ollama-cloud',
  label: 'Ollama Cloud',
  available: true,
  source: 'usage_api',
  limits: [{
    id: 'default',
    label: 'Ollama Cloud',
    windows: [{
      label: 'Monthly included',
      remaining_percent: 72,
      spent_usd: 2.8,
      remaining_usd: 7.2,
      allowance_usd: 10
    }]
  }],
  balances: [{ label: 'Purchased credits', amount: 3, currency: 'USD' }],
  activity: {
    range: '7d',
    requests: 2,
    usd: 1.25,
    buckets: [{ from: '2026-12-19T00:00:00Z', usd: 1.25, requests: 2 }]
  },
  details: []
}
const fixture = {
  version: 1,
  account_profile: 'default',
  fetched_at: '2026-12-20T00:00:00Z',
  active: { provider: 'openai-codex', model: 'gpt-test' },
  providers: [codex, anthropic, unavailable, google, ollama]
}
const scope = {
  fetchProfile: 'default',
  activeProfile: 'default',
  focusProfile: 'default',
  sourceId: 'local::default',
  source: 'active'
}
const query = {
  data: fixture,
  isLoading: false,
  isError: false,
  isFetching: false,
  error: null,
  refetch: () => {}
}

// SSR doubles intentionally expose popover content so the actual source markup
// can be checked without mistaking a stub's visibility behavior for Radix's.
const Base = React.forwardRef(({ children, title, label, tone, ...rest }, ref) =>
  React.createElement('span', { ref, title, 'data-tone': tone, ...rest }, children))
const sdkBase = {
  Badge: Base,
  Button: Base,
  Loader: Base,
  RowButton: Base,
  StatusDot: Base,
  Tip: Base,
  Popover: Base,
  PopoverContent: Base,
  PopoverTrigger: Base,
  host: {
    state: {},
    onEvent: () => () => {},
    request: async () => ({}),
    notify: () => {},
    navigate: () => {},
    openWorkspace: () => {}
  },
  haptic: () => {},
  icons: new Proxy({}, { get: () => Base }),
  useQuery: () => query,
  useValue: atom => atom?.get?.() ?? null,
  ROUTES_AREA: 'routes',
  SIDEBAR_NAV_AREA: 'sidebar-nav',
  PALETTE_AREA: 'palette'
}
const pureMod = await loadModule(sdkBase)
const ux = pureMod.namespace

// ── Normalized readings: real units, comparable ratios, explicit unknowns ──
const codexReadings = ux.providerReadings(codex, 'gpt-test')
check('collapsed model retains measured quota and balance', codexReadings.some(row => row.kind === 'quota' && row.barPercent === 8) && codexReadings.some(row => row.kind === 'balance' && row.value === '$4.00'), JSON.stringify(codexReadings))
check('next constraint selects the smallest measured remaining window', ux.nextConstraint(codex).constraint.includes('5-hour') && ux.nextConstraint(codex).constraint.includes('8% left'))
check('next constraint includes the reported replenishment', ux.nextConstraint(codex).replenishment.startsWith('Replenishment '))
check('ChatGPT source is explicit', ux.providerSourceLabel(codex) === 'ChatGPT/Codex account usage API')
check('Ollama usage and balance sources are explicit', ux.providerSourceLabel(ollama).includes('/api/usage') && ux.providerSourceLabel(ollama).includes('/api/balance'))
check('absolute reported units produce an honest remaining ratio', ux.measuredWindowRatio({ used: 25, limit: 100, unit: 'requests' }) === 75)
check('zero allowance never becomes a fabricated ratio', ux.measuredWindowRatio({ used: 0, limit: 0 }) === null)
check('unknown remaining and units stay unknown', ux.measuredWindowRatio({ remaining_percent: null, used: null }) === null && ux.providerReadings(unavailable).length === 0)
check('unavailable badge never claims measured data', ux.providerBadges(unavailable).some(badge => badge.label === 'Unavailable'))
check('Google local activity is not converted to account quota', ux.providerReadings(google).every(row => row.kind === 'local' && row.barPercent === null))
check('Google reading trust separates local estimates from account quota', ux.readingTrust(google).includes('Local estimate only') && ux.readingTrust(google).includes('not Google account quota'))
check('Google local source remains separate', ux.providerSourceLabel(google).includes('local state.db'))
check('Google has no inferred account replenishment', ux.nextConstraint(google).replenishment.includes('Local activity cannot predict'))

const defaultPreferences = ux.normaliseUiPreferences(null)
check('display and refresh defaults preserve existing behavior', defaultPreferences.density === 'compact' && defaultPreferences.showBars === true && defaultPreferences.refreshMs === 60_000 && defaultPreferences.refreshSources === true)
const cleanedPreferences = ux.normaliseUiPreferences({ density: 'huge', refreshMs: 1, showBars: false, refreshSources: false, expandedProvider: 'Codex' })
check('preferences are allowlisted and normalized', cleanedPreferences.density === 'compact' && cleanedPreferences.refreshMs === 60_000 && cleanedPreferences.showBars === false && cleanedPreferences.refreshSources === false && cleanedPreferences.expandedProvider === 'openai-codex')
check('preference persistence is connection/profile scoped', ux.scopedUiStorageKey('local::Alice') !== ux.scopedUiStorageKey('remote::Alice'))

// ── Real component SSR: collapsed common facts, expanded real extras ──
const collapsed = renderToStaticMarkup(React.createElement(ux.ProviderDisclosure, {
  row: codex,
  ctx: { rest: () => { throw new Error('collapsed row fetched') } },
  preferences: defaultPreferences
}))
includes('collapsed row is collapsed accessibly', collapsed, 'aria-expanded="false"')
includes('collapsed row has a consistent measured badge', collapsed, 'Measured quota')
includes('collapsed row has a consistent balance badge', collapsed, 'Balance')
includes('collapsed row exposes percent units', collapsed, 'Units: %')
includes('collapsed row has an accessible comparable bar', collapsed, 'role="progressbar"')
includes('collapsed row exposes the measured bar value', collapsed, 'aria-valuenow="8"')
const barsHidden = renderToStaticMarkup(React.createElement(ux.ProviderReadingSummary, { row: codex, showBars: false }))
excludes('Display can hide bars without hiding the measured value', barsHidden, 'role="progressbar"')
includes('hiding bars preserves the measured reading', barsHidden, '8% left')
excludes('collapsed row does not invent history', collapsed, 'data-usage-history')
excludes('collapsed row does not eagerly render reset mutation controls', collapsed, 'Check reset credits')

const absoluteRow = {
  id: 'unit-provider', label: 'Unit provider', available: true,
  limits: [{ id: 'default', label: 'Requests', windows: [{ label: 'Rolling requests', used: 25, limit: 100, unit: 'requests', rolling: true }] }],
  balances: []
}
const absoluteHtml = renderToStaticMarkup(React.createElement(ux.ProviderReadingSummary, { row: absoluteRow }))
includes('absolute row preserves its real quantity', absoluteHtml, '25 / 100 requests')
includes('absolute row names request units', absoluteHtml, 'Units: requests')
includes('absolute ratio is labeled as calculated from reported units', absoluteHtml, 'calculated from reported units')
includes('absolute ratio is not zero', absoluteHtml, 'aria-valuenow="75"')

const unknownHtml = renderToStaticMarkup(React.createElement(ux.ProviderReadingSummary, { row: unavailable }))
includes('unknown row gives the explicit unavailable reason', unknownHtml, 'No account reading is available.')
excludes('unknown row does not render a zero meter', unknownHtml, 'aria-valuenow="0"')
excludes('unknown row does not invent dollars', unknownHtml, '$0.00')

const expanded = renderToStaticMarkup(React.createElement(ux.ProviderDisclosure, {
  row: codex,
  ctx: { rest: async () => ({}) },
  expandedProvider: 'openai-codex',
  onExpand: () => {},
  preferences: defaultPreferences
}))
includes('expanded row preserves common readings', expanded, 'data-provider-reading="openai-codex"')
includes('expanded row retains all measured windows', expanded, '40% left')
includes('expanded row adds next constraint', expanded, 'Next constraint')
includes('expanded row adds replenishment', expanded, 'Replenishment')
includes('expanded row adds reading trust', expanded, 'Reading trust:')
includes('expanded row names ChatGPT source', expanded, 'ChatGPT/Codex account usage API')
excludes('expanded row without activity still has no fake graph', expanded, 'data-usage-history')

const history = renderToStaticMarkup(React.createElement(ux.ProviderDisclosure, {
  row: ollama,
  ctx: { rest: async () => ({}) },
  expandedProvider: 'ollama-cloud',
  onExpand: () => {}
}))
includes('expanded provider renders real reported activity history', history, 'data-usage-history="reported"')
includes('history bars have accessible bucket text', history, 'role="listitem"')
includes('Ollama sources survive expansion', history, 'Ollama /api/usage + /api/balance')

const picker = renderToStaticMarkup(React.createElement(ux.ProviderPicker, {
  rows: [codex, anthropic, unavailable, google],
  selectedId: 'openai-codex',
  onSelect: () => {}
}))
includes('picker is an accessible listbox', picker, 'role="listbox"')
includes('picker trigger advertises listbox semantics', picker, 'aria-haspopup="listbox"')
includes('picker uses the same measured badge', picker, 'Measured quota')
includes('picker uses the same local badge', picker, 'Local estimate')
includes('picker uses the same unavailable badge', picker, 'Unavailable')

const popover = renderToStaticMarkup(React.createElement(ux.ChipUsagePopover, {
  ctx: { rest: async () => ({}) },
  model: 'gpt-test',
  scope,
  row: codex,
  rows: [codex, anthropic, unavailable],
  state: ux.fundingState(codex, 'gpt-test'),
  query,
  provider: 'openai-codex',
  providerRows: fixture.providers,
  active: false,
  gateway: 'open'
}))
includes('popover retains visible Settings text', popover, 'Settings')
includes('popover includes the provider picker', popover, 'Choose provider to inspect')
includes('popover includes next constraint', popover, 'Next constraint')
includes('popover includes replenishment', popover, 'Replenishment')
includes('popover includes reading trust', popover, 'Reading trust:')

let settingsRestCalls = 0
const settingsHtml = renderToStaticMarkup(React.createElement(ux.SettingsSection, {
  ctx: { rest: () => { settingsRestCalls += 1 } },
  dedicated: true,
  open: true,
  preferences: defaultPreferences,
  onPreferenceChange: () => {}
}))
includes('dedicated settings has Display', settingsHtml, 'Display')
includes('dedicated settings has Refresh/data', settingsHtml, 'Refresh/data')
includes('dedicated settings has Provider preferences', settingsHtml, 'Provider preferences')
includes('settings states no background telemetry', settingsHtml, 'No background telemetry')
includes('settings exposes manual-only refresh', settingsHtml, 'Off — manual only')
includes('settings includes compact light/dark tokens', settingsHtml, 'prefers-color-scheme: light')
includes('settings includes dark tokens', settingsHtml, 'prefers-color-scheme: dark')
check('SSR and closed provider preferences issue no settings request', settingsRestCalls === 0)

// ── Mounted interactions: real keyboard/focus/persistence behavior ──
const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true })
for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'SVGElement', 'Element', 'Node', 'Text', 'Event', 'KeyboardEvent', 'MouseEvent', 'getComputedStyle']) {
  try { if (dom.window[key] !== undefined) globalThis[key] = dom.window[key] } catch {}
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const act = typeof React.act === 'function' ? React.act : (await import('react-dom/test-utils')).act

const PopoverContext = React.createContext(null)
const InteractiveButton = React.forwardRef(({ children, ...rest }, ref) => React.createElement('button', { ref, ...rest }, children))
const InteractiveBadge = React.forwardRef(({ children, ...rest }, ref) => React.createElement('span', { ref, ...rest }, children))
const InteractivePopover = ({ open, onOpenChange, children }) => React.createElement(PopoverContext.Provider, { value: { open, onOpenChange } }, children)
const InteractiveTrigger = ({ children }) => {
  const context = React.useContext(PopoverContext)
  return React.cloneElement(children, {
    onClick: event => {
      children.props.onClick?.(event)
      context?.onOpenChange?.(!context.open)
    }
  })
}
const InteractiveContent = React.forwardRef(({ children, ...rest }, ref) => {
  const context = React.useContext(PopoverContext)
  return context?.open ? React.createElement('div', { ref, ...rest }, children) : null
})
const InteractiveTip = ({ children }) => React.createElement(React.Fragment, null, children)
const interactiveRestCalls = []
const queryConfigs = []
const storage = new Map()
const navigation = []
const interactiveHost = {
  state: {
    model: { get: () => 'gpt-test' },
    focusedSessionId: { get: () => undefined },
    profile: { get: () => 'default' },
    connectionId: { get: () => 'local' },
    gateway: { get: () => 'open' }
  },
  onEvent: () => () => {},
  request: async () => ({}),
  notify: () => {},
  navigate: path => navigation.push(path),
  openWorkspace: () => {}
}
const interactiveSdk = {
  Badge: InteractiveBadge,
  Button: InteractiveButton,
  Loader: InteractiveBadge,
  RowButton: InteractiveButton,
  StatusDot: InteractiveBadge,
  Tip: InteractiveTip,
  Popover: InteractivePopover,
  PopoverTrigger: InteractiveTrigger,
  PopoverContent: InteractiveContent,
  host: interactiveHost,
  haptic: () => {},
  icons: new Proxy({}, { get: () => InteractiveBadge }),
  useQuery: config => {
    queryConfigs.push(config)
    return query
  },
  useValue: atom => atom?.get?.() ?? null,
  ROUTES_AREA: 'routes',
  SIDEBAR_NAV_AREA: 'sidebar-nav',
  PALETTE_AREA: 'palette'
}
const interactiveMod = await loadModule(interactiveSdk)
const interactiveUx = interactiveMod.namespace
const contributions = []
const interactiveCtx = {
  register: contribution => contributions.push(contribution),
  rest: async (path, options = {}) => {
    interactiveRestCalls.push({ path, options })
    if (path === '/settings') return { ok: true, settings: { compat_oauth_reads: false }, spec: [{ key: 'compat_oauth_reads', label: 'Compatibility reads', help: 'Fixture setting.' }] }
    return fixture
  },
  storage: {
    get: key => storage.get(key),
    set: (key, value) => { storage.set(key, value) },
    remove: key => storage.delete(key)
  }
}
interactiveMod.namespace.default.register(interactiveCtx)

async function mounted(element) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => { root.render(element) })
  await act(async () => {})
  return {
    container,
    async render(next) { await act(async () => { root.render(next) }); await act(async () => {}) },
    async unmount() { await act(async () => root.unmount()); container.remove() }
  }
}
async function key(target, value) {
  await act(async () => {
    target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true }))
  })
  await act(async () => {})
}
async function click(target) {
  await act(async () => { target.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true })) })
  await act(async () => {})
}

// Picker: ArrowDown opens and focuses selection; arrows navigate; Escape and
// selection return focus. Selection itself has no REST/query side effect.
{
  const selected = []
  const restBefore = interactiveRestCalls.length
  const queriesBefore = queryConfigs.length
  const m = await mounted(React.createElement(interactiveUx.ProviderPicker, {
    rows: [codex, anthropic, unavailable],
    selectedId: 'openai-codex',
    onSelect: id => selected.push(id)
  }))
  const trigger = m.container.querySelector('[aria-haspopup="listbox"]')
  trigger.focus()
  await key(trigger, 'ArrowDown')
  check('picker ArrowDown opens the listbox', Boolean(m.container.querySelector('[role="listbox"]')))
  check('picker focuses the selected option', document.activeElement?.getAttribute('data-provider-option') === 'openai-codex')
  await key(document.activeElement, 'ArrowDown')
  check('picker ArrowDown moves to the next provider', document.activeElement?.getAttribute('data-provider-option') === 'anthropic')
  await key(document.activeElement, 'End')
  check('picker End moves to the last provider', document.activeElement?.getAttribute('data-provider-option') === 'deepseek')
  await key(document.activeElement, 'Home')
  check('picker Home returns to the first provider', document.activeElement?.getAttribute('data-provider-option') === 'openai-codex')
  await key(document.activeElement, 'Escape')
  check('picker Escape closes the listbox', !m.container.querySelector('[role="listbox"]'))
  check('picker Escape returns focus to its trigger', document.activeElement === trigger)
  await key(trigger, 'ArrowDown')
  await key(document.activeElement, 'ArrowDown')
  await key(document.activeElement, 'Enter')
  check('picker Enter selects the focused provider', selected.length === 1 && selected[0] === 'anthropic', JSON.stringify(selected))
  check('picker selection returns focus', document.activeElement === trigger)
  check('picker selection performs no fetch or query', interactiveRestCalls.length === restBefore && queryConfigs.length === queriesBefore)
  await m.unmount()
}

// Disclosure: native Enter/click expansion and Escape collapse/focus return.
{
  const m = await mounted(React.createElement(interactiveUx.ProviderDisclosure, {
    row: codex,
    ctx: interactiveCtx,
    preferences: defaultPreferences
  }))
  const trigger = m.container.querySelector('[aria-label="Expand OpenAI Codex"]')
  await click(trigger)
  check('disclosure expands real provider extras', m.container.textContent.includes('Next constraint') && m.container.textContent.includes('Reading trust:'))
  await key(m.container.querySelector('[data-provider-row="openai-codex"]'), 'Escape')
  check('disclosure Escape collapses', Boolean(m.container.querySelector('[aria-label="Expand OpenAI Codex"]')))
  check('disclosure Escape returns focus to the row', document.activeElement === trigger)
  await m.unmount()
}

// Dedicated settings loads backend preferences only when that group is opened;
// Display/Refresh choices remain local and never trigger an account refresh.
{
  const changes = []
  const restBefore = interactiveRestCalls.length
  const m = await mounted(React.createElement(interactiveUx.SettingsSection, {
    ctx: interactiveCtx,
    dedicated: true,
    open: true,
    preferences: defaultPreferences,
    onPreferenceChange: patch => changes.push(patch)
  }))
  check('dedicated settings initially avoids provider settings fetch', !interactiveRestCalls.slice(restBefore).some(call => call.path === '/settings'))
  const density = m.container.querySelector('[aria-label="Provider row density"]')
  density.value = 'comfortable'
  await act(async () => density.dispatchEvent(new dom.window.Event('change', { bubbles: true })))
  check('display preference updates locally', changes.some(change => change.density === 'comfortable'))
  const bars = m.container.querySelector('[aria-label="Show comparable bars"]')
  await click(bars)
  check('bar visibility preference updates locally', changes.some(change => change.showBars === false))
  const sources = m.container.querySelector('[aria-label="Refresh published source pages"]')
  await click(sources)
  check('vendor source-page refresh can be disabled locally', changes.some(change => change.refreshSources === false))
  const refresh = m.container.querySelector('[aria-label="Automatic account refresh"]')
  refresh.value = '0'
  await act(async () => refresh.dispatchEvent(new dom.window.Event('change', { bubbles: true })))
  check('refresh preference supports manual-only mode', changes.some(change => change.refreshMs === 0))
  check('local display/refresh changes cause no account request', interactiveRestCalls.length === restBefore)
  const providerToggle = [...m.container.querySelectorAll('button')].find(button => button.textContent.includes('Provider preferences'))
  await click(providerToggle)
  check('expanding Provider preferences performs its explicit lazy read', interactiveRestCalls.slice(restBefore).some(call => call.path === '/settings'))
  check('lazy provider settings render the returned allowlisted control', m.container.textContent.includes('Compatibility reads'))
  await m.unmount()

  const closedRestBefore = interactiveRestCalls.length
  const closed = await mounted(React.createElement(interactiveUx.SettingsSection, {
    ctx: interactiveCtx,
    dedicated: true,
    open: true,
    allowProviderPreferences: false,
    preferences: defaultPreferences
  }))
  const closedToggle = [...closed.container.querySelectorAll('button')].find(button => button.textContent.includes('Provider preferences'))
  await click(closedToggle)
  check('non-active profile provider preferences stay explicit and closed', closed.container.textContent.includes('available only for the active profile'))
  check('non-active profile provider preferences issue no read or write', interactiveRestCalls.length === closedRestBefore)
  await closed.unmount()
}

// Full page: restore the same expanded provider only in its own source scope,
// preserve manual-only refresh, and keep Settings reachable with focus return.
{
  const storageKey = interactiveUx.scopedUiStorageKey('local::default')
  storage.set(storageKey, { ...defaultPreferences, refreshMs: 0, expandedProvider: 'anthropic' })
  const restBefore = interactiveRestCalls.length
  const page = contributions.find(contribution => contribution.area === 'routes')
  const m = await mounted(React.createElement(page.render))
  check('page restores the stored expanded provider', Boolean(m.container.querySelector('[data-expanded-provider="anthropic"]')), m.container.textContent)
  check('other provider remains a uniform collapsed row', Boolean(m.container.querySelector('[data-provider-row="openai-codex"] [aria-expanded="false"]')))
  check('stored manual-only preference disables background refresh', queryConfigs.some(config => config.refetchInterval === false))
  check('restoring a provider does not fetch settings or another account', interactiveRestCalls.length === restBefore)
  const saved = storage.get(storageKey)
  check('expanded provider is durably scoped', saved.expandedProvider === 'anthropic' && saved.refreshMs === 0)
  check('a different source cannot inherit the expanded provider', !storage.has(interactiveUx.scopedUiStorageKey('remote::default')))

  const codexToggle = m.container.querySelector('[data-provider-row="openai-codex"] [aria-expanded="false"]')
  await click(codexToggle)
  check('selecting another row expands that same provider', Boolean(m.container.querySelector('[data-expanded-provider="openai-codex"]')))
  check('selection updates only scoped persistence', storage.get(storageKey).expandedProvider === 'openai-codex')
  check('row selection issues no account or settings request', interactiveRestCalls.length === restBefore)

  const settingsButton = m.container.querySelector('[aria-label="Open Provider Usage settings"]')
  await click(settingsButton)
  check('header Settings opens the dedicated view', Boolean(m.container.querySelector('[data-settings-view="dedicated"]')))
  await key(m.container.querySelector('[aria-labelledby="provider-usage-settings-heading"]'), 'Escape')
  check('settings Escape returns to the overview', !m.container.querySelector('[data-settings-view="dedicated"]'))
  check('settings Escape returns focus to Settings', document.activeElement === settingsButton)
  check('closing settings returns to the same expanded provider', Boolean(m.container.querySelector('[data-expanded-provider="openai-codex"]')))
  await m.unmount()

  const returned = await mounted(React.createElement(page.render))
  check('remount returns to the same expanded provider', Boolean(returned.container.querySelector('[data-expanded-provider="openai-codex"]')))
  await returned.unmount()
}

if (failures > 0) throw new Error(`${failures} uniform-provider UX assertion(s) failed`)
console.log('uniform_provider_ux_suite=PASS')
