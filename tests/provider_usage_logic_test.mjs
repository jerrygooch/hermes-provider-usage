import fs from 'node:fs'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const pluginPath = fileURLToPath(new URL('../desktop/plugin.js', import.meta.url))
const source = fs.readFileSync(pluginPath, 'utf8')
const context = vm.createContext({ console })

const component = () => null
const sdkValues = {
  Badge: component,
  Button: component,
  Loader: component,
  RowButton: component,
  StatusDot: component,
  Tip: component,
  host: { state: { model: {}, focusedSessionId: {} }, onEvent: () => () => {}, request: async () => ({}), notify: () => {} },
  haptic: () => {},
  icons: new Proxy({}, { get: () => component }),
  useQuery: () => ({}),
  useValue: () => null,
  Popover: component,
  PopoverContent: component,
  PopoverTrigger: component,
  ROUTES_AREA: 'routes',
  SIDEBAR_NAV_AREA: 'sidebar-nav',
  PALETTE_AREA: 'palette'
}
const reactValues = { useEffect: () => {}, useState: value => [value, () => {}], useRef: () => ({}) }
const jsxValues = { jsx: component, jsxs: component }

function synthetic(identifier, values) {
  return new vm.SyntheticModule(Object.keys(values), function () {
    for (const [key, value] of Object.entries(values)) this.setExport(key, value)
  }, { context, identifier })
}

const dependencies = new Map([
  ['@hermes/plugin-sdk', synthetic('@hermes/plugin-sdk', sdkValues)],
  ['react', synthetic('react', reactValues)],
  ['react/jsx-runtime', synthetic('react/jsx-runtime', jsxValues)]
])

const mod = new vm.SourceTextModule(source, { context, identifier: pluginPath })
await mod.link(specifier => {
  const dependency = dependencies.get(specifier)
  if (!dependency) throw new Error(`Unexpected import: ${specifier}`)
  return dependency
})
await mod.evaluate()

const { compactFundingSummary, coverageInventory, fundingState, governingWindows, mergeOpenCodeRows, nextRequestDecision, providerScopeKey, providerUsageQueryKey, statusFundingSummary } = mod.namespace
const window = (label, remaining) => ({ label, remaining_percent: remaining, used_percent: 100 - remaining })
const codex = {
  id: 'openai-codex',
  label: 'OpenAI Codex',
  available: true,
  plan: 'Prolite',
  limits: [
    { id: 'default', label: 'Codex', windows: [window('Weekly', 98)] },
    { id: 'gpt-5-3-codex-spark', label: 'GPT-5.3-Codex-Spark', windows: [window('GPT-5.3-Codex-Spark · 5-hour', 60), window('GPT-5.3-Codex-Spark · Weekly', 80)] }
  ],
  balances: [{ label: 'Extra usage balance', amount: 12.34, currency: 'USD' }],
  details: []
}
const plus = {
  ...codex,
  plan: 'Plus',
  limits: [{ id: 'default', label: 'Codex', windows: [window('5-hour', 75), window('Weekly', 50)] }]
}
const deepseek = {
  id: 'deepseek',
  label: 'DeepSeek',
  available: true,
  limits: [],
  balances: [{ label: 'Total balance', amount: 36.29, currency: 'USD' }],
  details: []
}

const xai = {
  id: 'xai-oauth',
  label: 'SuperGrok / xAI OAuth',
  plan: 'SuperGrok',
  available: true,
  limits: [{ id: 'default', label: 'SuperGrok', windows: [{ label: 'Subscription window', remaining_percent: 62 }] }],
  balances: [],
  details: []
}

const opencodeGo = {
  id: 'opencode-go',
  label: 'OpenCode',
  plan: 'Go subscription',
  available: true,
  limits: [{ id: 'go', label: 'Go subscription', windows: [window('5-hour', 100), window('Weekly', 100), window('Monthly', 85)] }],
  balances: [],
  products: [{ id: 'go', label: 'Go subscription', kind: 'subscription', available: true }],
  details: []
}
const opencodeZen = {
  id: 'opencode-zen',
  label: 'OpenCode',
  plan: 'Zen API credits',
  available: true,
  limits: [],
  balances: [],
  products: [{ id: 'zen', label: 'Zen API credits', kind: 'balance', available: true, details: ['API access authenticated; balance unavailable'] }],
  details: ['API access authenticated; balance unavailable']
}

const ollamaCloud = {
  id: 'ollama-cloud',
  label: 'Ollama Cloud',
  available: true,
  limits: [{ id: 'default', label: 'Ollama Cloud', windows: [window('Monthly', 100)] }],
  balances: [],
  details: ['glm-5.3-flash: 2 requests', 'Spend in the last 4 weeks: $0.00']
}

const ollamaCloudLegacy = {
  ...ollamaCloud,
  limits: [{ id: 'default', label: 'Ollama Cloud', windows: [window('5-hour', 98), window('Weekly', 84), window('Monthly', 62)] }]
}

const ollamaCloudEmpty = {
  ...ollamaCloud,
  available: false,
  limits: [],
  details: ['Reset times are not published on this endpoint; they stay unavailable rather than estimated.'],
  unavailable_reason: 'Ollama Cloud returned no usage windows for this account.'
}

const cases = [
  ['Pro GPT-5.6 uses shared weekly meter', compactFundingSummary(codex, 'gpt-5.6-sol'), 'wk 98%'],
  ['Pro GPT-6 Astra uses shared weekly meter', compactFundingSummary(codex, 'gpt-6-astra'), 'wk 98%'],
  ['Spark uses its own 5-hour and weekly meters', compactFundingSummary(codex, 'gpt-5.3-codex-spark'), '5h 60% · wk 80%'],
  ['Plus uses the 5-hour meter', compactFundingSummary(plus, 'gpt-5.6'), '5h 75%'],
  ['DeepSeek uses its API balance', compactFundingSummary(deepseek, 'deepseek-chat'), '$36.29'],
  ['Single subscription window stays concise', compactFundingSummary(xai, 'grok-4.6'), '62% left'],
  ['OpenCode Go shows every subscription window', compactFundingSummary(opencodeGo, 'mimo-v2.5'), '5h 100% · wk 100% · mo 85%'],
  ['OpenCode Zen never invents a credit balance', compactFundingSummary(opencodeZen, 'kimi-k2.5'), 'Zen balance unavailable'],
  ['Ollama Cloud monthly credits stay visible in the chip', compactFundingSummary(ollamaCloud, 'glm-5.3-flash'), 'mo 100%'],
  ['Missing percentage is skipped, never turned into 0%', compactFundingSummary({ id: 'github-rate-limit', label: 'GitHub', available: true, limits: [{ id: 'default', label: 'Rate limit', windows: [{ label: 'Core', unit: 'requests', remaining_percent: 50 }, { label: 'GraphQL', unit: 'requests', used: 0, limit: 0, remaining_percent: null }] }] }, ''), 'Core 50%'],
  ['Only-unknown windows do not invent a meter', compactFundingSummary({ id: 'github-rate-limit', label: 'GitHub', available: true, limits: [{ id: 'default', label: 'Rate limit', windows: [{ label: 'GraphQL', unit: 'requests', used: 0, limit: 0, remaining_percent: null }] }] }, ''), 'available'],
  ['Ollama Cloud legacy plans keep every reported window', compactFundingSummary(ollamaCloudLegacy, 'glm-5.3-flash'), '5h 98% · wk 84% · mo 62%'],
  ['Ollama Cloud does not invent windows for an empty account', compactFundingSummary(ollamaCloudEmpty, 'glm-5.3-flash'), 'limited data']
]

const exhausted = structuredClone(codex)
exhausted.limits[0].windows[0].remaining_percent = 0
cases.push(['Exhausted normal subscription falls back to extra credits', compactFundingSummary(exhausted, 'gpt-5.6-sol'), '$12.34 extra'])
const sparkExhausted = structuredClone(codex)
sparkExhausted.limits[1].windows[1].remaining_percent = 0
cases.push(['Either exhausted Spark ceiling falls back to extra credits', compactFundingSummary(sparkExhausted, 'gpt-5.3-codex-spark'), '$12.34 extra'])

for (const [name, actual, expected] of cases) {
  if (actual !== expected) throw new Error(`${name}: expected ${expected}, received ${actual}`)
  console.log(`PASS ${name}: ${actual}`)
}

const proWindows = governingWindows(codex, 'gpt-5.6-sol').windows
if (proWindows.length !== 1 || proWindows[0].label !== 'Weekly') throw new Error('Pro normal-model window selection failed')
if (fundingState(deepseek, 'deepseek-chat').kind !== 'balance') throw new Error('DeepSeek funding selection failed')
if (xai.plan !== 'SuperGrok') throw new Error('SuperGrok tier must remain conservative')
const mergedOpenCode = mergeOpenCodeRows([codex, opencodeGo, opencodeZen], 'opencode-go')
const mergedRows = mergedOpenCode.filter(row => row.id === 'opencode-go' || row.id === 'opencode-zen')
if (mergedRows.length !== 1 || mergedRows[0].products.length !== 2) throw new Error('OpenCode product grouping failed')
if (statusFundingSummary(opencodeGo, 'mimo-v2.5') !== '5h 100% · wk 100%') throw new Error('OpenCode status summary should omit the monthly window')
if (statusFundingSummary(ollamaCloud, 'glm-5.3-flash') !== 'mo 100%') throw new Error('Ollama Cloud status summary must keep the monthly window')
if (!compactFundingSummary(opencodeGo, 'mimo-v2.5').includes('mo 85%')) throw new Error('OpenCode detailed summary must retain the monthly window')
const aliceKey = providerUsageQueryKey('Alice', 'xai-oauth', 'grok-4.6', 'local::Alice')
const chaosForgeKey = providerUsageQueryKey('ChaosForge', 'xai-oauth', 'grok-4.6', 'local::ChaosForge')
const secondBotKey = providerUsageQueryKey('ChaosForge', 'xai-oauth', 'grok-4.6', 'local::ChaosForge')
if (providerScopeKey('local::Alice', 'alice-session') === providerScopeKey('local::ChaosForge', 'chaos-session')) throw new Error('Focused provider scopes must differ between Alice and ChaosForge')
if (aliceKey[0] !== 'jg-provider-usage') throw new Error('Usage query keys must be namespaced to jg-provider-usage')
if (JSON.stringify(aliceKey) === JSON.stringify(chaosForgeKey)) throw new Error('Profile-scoped usage keys must not share between Alice and ChaosForge')
// The /overview request is provider+model only, so a session id must NOT fork
// the cache — pane and chip now share ONE key for the same profile/provider.
if (JSON.stringify(chaosForgeKey) !== JSON.stringify(secondBotKey)) throw new Error('Session ids must not split the usage cache; /overview is not session-scoped')
console.log('profile_scoped_toolbar_query_suite=PASS')
console.log('resolver_fixture_suite=PASS')

const claudeRoom = {
  id: 'anthropic',
  label: 'Anthropic / Claude',
  available: true,
  plan: 'Pro',
  limits: [{ id: 'default', label: 'Pro', windows: [window('5-hour window', 70), window('7-day window', 90)] }],
  balances: []
}
const deepseekFunded = {
  ...deepseek,
  balances: [{ label: 'API balance', amount: 18.4, currency: 'USD' }]
}
const plusTight = {
  ...plus,
  limits: [{ id: 'default', label: 'Codex', windows: [window('5-hour', 8), window('Weekly', 40)] }]
}
const tight = nextRequestDecision(plusTight, 'gpt-5.6', [plusTight, claudeRoom, deepseekFunded])
if (tight.verdict !== 'low') throw new Error(`tight Plus should be low, got ${tight.verdict}`)
if (tight.headline !== 'Low room on Codex') throw new Error(tight.headline)
if (tight.figure !== '8% left') throw new Error(tight.figure)
if (tight.alternatives.length !== 1 || tight.alternatives[0].id !== 'anthropic' || tight.alternatives[0].figure !== '70% left' || tight.alternatives[0].kind !== '5-hour') {
  throw new Error(`same-kind context mismatch: ${JSON.stringify(tight.alternatives)}`)
}
if (!tight.withheldLabels.includes('DeepSeek')) throw new Error('DeepSeek balance must be named and withheld')
if (JSON.stringify(tight).includes('18.4') || JSON.stringify(tight).includes('$18.40')) throw new Error('withheld balance amount must not be ranked')
if (!tight.reason.includes('does not route requests')) throw new Error('decision must stay inside the read-only plugin boundary')
if (tight.reason.includes('Hermes does not switch') || tight.reason.includes('higher remaining') || tight.reason.includes('more room')) {
  throw new Error(`decision still ranks or promises routing: ${tight.reason}`)
}
const weeklyOnly = {
  id: 'weekly-only',
  label: 'Weekly Only',
  available: true,
  limits: [{ id: 'default', label: 'Plan', windows: [window('Weekly', 95)] }],
  balances: []
}
const unlike = nextRequestDecision(plusTight, 'gpt-5.6', [weeklyOnly, claudeRoom])
if (unlike.alternatives.some(item => item.id === 'weekly-only')) {
  throw new Error(`a weekly percent must not be compared with a 5-hour window: ${JSON.stringify(unlike.alternatives)}`)
}

const healthy = nextRequestDecision(plus, 'gpt-5.6', [claudeRoom, deepseekFunded])
if (healthy.verdict !== 'stay' || healthy.alternatives.length !== 0 || healthy.withheldLabels.length !== 0) {
  throw new Error(`healthy stay must not shop alternatives: ${JSON.stringify(healthy)}`)
}

const spent = structuredClone(plus)
spent.limits[0].windows[0].remaining_percent = 0
spent.balances = [{ label: 'Extra usage balance', amount: 12.34, currency: 'USD' }]
const billed = nextRequestDecision(spent, 'gpt-5.6', [claudeRoom, deepseekFunded])
if (billed.verdict !== 'fallback' || billed.figure !== '$12.34') throw new Error(`fallback mismatch: ${JSON.stringify(billed)}`)
if (billed.headline.includes('bills') || billed.reason.includes('bills')) throw new Error(`balance must not be called a charge: ${billed.headline} / ${billed.reason}`)
if (!billed.reason.includes('not the charge')) throw new Error(billed.reason)
if (billed.alternatives.length !== 0) throw new Error('a reported balance must not rank other providers as room')

const spentZero = structuredClone(plus)
spentZero.limits[0].windows = [{ label: '5-hour', remaining_percent: 0, reset_at: '2026-09-07T13:30:00Z' }]
spentZero.balances = [{ label: 'Extra usage', amount: 0, currency: 'USD' }]
const waiting = nextRequestDecision(spentZero, 'gpt-5.6', [claudeRoom])
if (waiting.verdict !== 'wait') throw new Error(`zero balance must not fund a wait: ${waiting.verdict}`)
if (!waiting.reason.includes('reported at 0')) throw new Error('zero balance must stay visible as not funding')
if (waiting.alternatives[0]?.id !== 'anthropic') throw new Error('wait may list a same-unit open window')

const unknownWindow = {
  id: 'github-rate-limit',
  label: 'GitHub',
  available: true,
  limits: [{ id: 'default', label: 'Rate limit', windows: [{ label: 'Core', remaining_percent: 40 }, { label: 'GraphQL', remaining_percent: null }] }]
}
const partial = nextRequestDecision(unknownWindow, '', [])
if (partial.verdict !== 'stay' || partial.omittedWindows !== 1 || partial.figure !== '40% left') {
  throw new Error(`missing percent must stay omitted: ${JSON.stringify(partial)}`)
}
if (nextRequestDecision(null, '', []).verdict !== 'unknown') throw new Error('missing row must not invent a choice')

const sparkDecision = nextRequestDecision(codex, 'gpt-5.3-codex-spark', [claudeRoom])
if (sparkDecision.figure !== '60% left' || sparkDecision.windowLabel !== '5-hour') {
  throw new Error(`spark decision used ${sparkDecision.figure} / ${sparkDecision.windowLabel}`)
}
const claudeLow = {
  ...claudeRoom,
  limits: [{ id: 'default', label: 'Pro', windows: [window('5-hour window', 8)] }]
}
const otherSpark = nextRequestDecision(claudeLow, 'gpt-5.3-codex-spark', [codex])
if (otherSpark.verdict !== 'low') throw new Error(`non-spark provider must keep its own window under a spark model name, got ${otherSpark.verdict}`)
if (otherSpark.alternatives.some(item => String(item.windowLabel).includes('Spark'))) {
  throw new Error('another account must not inherit the focused spark window')
}
if (waiting.reason.includes('cannot fund')) throw new Error('a reported zero must not become a cannot-fund claim')
if (otherSpark.alternatives.some(item => item.id === 'openai-codex')) {
  throw new Error(`weekly Codex window must not be compared with a 5-hour window: ${JSON.stringify(otherSpark.alternatives)}`)
}
const offline = { id: 'custom', label: 'Custom', available: false, unavailable_reason: 'No usage data' }
const offlineDecision = nextRequestDecision(offline, '', [])
if (offlineDecision.verdict !== 'unknown' || offlineDecision.headline !== 'Usage unavailable') {
  throw new Error(`unavailable data invented a funding result: ${JSON.stringify(offlineDecision)}`)
}
if (JSON.stringify(offlineDecision).includes('cannot fund')) throw new Error('unavailable data must not say cannot fund')
const absentCoverage = coverageInventory({})
if (absentCoverage.state !== 'absent') throw new Error(`legacy payload must stay absent: ${absentCoverage.state}`)
const failedCoverage = coverageInventory({ official_coverage: { ok: false, reason: 'ImportError', probed: false } })
if (failedCoverage.state !== 'unavailable' || failedCoverage.reason !== 'ImportError') throw new Error(JSON.stringify(failedCoverage))
const readyCoverage = coverageInventory({
  official_coverage: {
    ok: true,
    probed: false,
    quota_count: 1,
    inventory_only_count: 1,
    quota: [{ id: 'nous', name: 'Nous', capability: 'balance' }],
    inventory_only: [{ id: 'bedrock', name: 'Amazon Bedrock', auth_type: 'api_key' }]
  }
})
if (readyCoverage.state !== 'ready' || readyCoverage.probed !== false || readyCoverage.quota[0].id !== 'nous') {
  throw new Error(`coverage inventory mismatch: ${JSON.stringify(readyCoverage)}`)
}
const brokenCoverage = coverageInventory({ official_coverage: { ok: true } })
if (brokenCoverage.state !== 'unknown') throw new Error('missing lists must not become an empty inventory')
console.log('next_request_decision_suite=PASS')
