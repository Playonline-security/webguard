import { defineBackground } from 'wxt/utils/define-background'
import { browser } from 'wxt/browser'
import { isAuthorizedDemoOrigin } from '@webguard/shared'
import { evaluate } from '../src/engine'
import type { DetectionResult, EngineConfig, FormInput, Sensitivity } from '../src/engine'
import {
  getEffectiveConfig,
  getEngineConfig,
  getLastSync,
  getLocalConfig,
  isApiOnline,
  patchRemoteSensitivity,
  refreshConfiguration,
  saveLocalConfig,
} from '../src/runtime/config'
import { clearDiag, getDiag, recordDiag } from '../src/runtime/diag'
import {
  buildEventPayload,
  getInstallationId,
  sameDetection,
} from '../src/runtime/events'
import { enqueueEvent, flushQueue, getQueueStatus } from '../src/runtime/queue'
import type {
  EffectiveBlock,
  FrameForms,
  LocalConfig,
  NavRecord,
  StatusSnapshot,
  TabState,
  TabStateSnapshot,
} from '../src/runtime/types'

type AuthRecord = {
  navigationId: string
  url: string
  expiresAt: number
}

const NAV_PREFIX = 'wgNav:'
const AUTH_PREFIX = 'wgAuth:'
const TAB_PREFIX = 'wgTab:'
const FRAME_PREFIX = 'wgFrame:'
const MAX_FORMS = 50
const MAX_FRAME_FORMS = 100
// Navegaciones y estados se serializan por pestaña para evitar carreras
// entre eventos que llegan casi al mismo tiempo.
const pendingNavigations = new Map<number, string>()
const navigationQueues = new Map<number, Promise<void>>()
const stateQueues = new Map<number, Promise<unknown>>()

let installationIdCache: string | null = null
// Las operaciones asíncronas capturan esta revisión y descartan su
// resultado si la protección cambió mientras esperaban.
let protectionRevision = 0

function markProtectionChange(): number {
  protectionRevision += 1
  return protectionRevision
}

function isStaleRevision(revision: number): boolean {
  return revision !== protectionRevision
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function pickString(value: unknown, max = 2048): string | undefined {
  return typeof value === 'string' ? value.slice(0, max) : undefined
}

function pickBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

// El content script solo envía señales estructurales; aquí se revalidan
// tipos y tamaños para que un mensaje manipulado no altere el análisis.
function parseForms(value: unknown): FormInput[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, MAX_FORMS).flatMap((item) => {
    if (!isRecord(item)) return []
    const form: FormInput = {}
    const fields = [
      'actionRaw',
      'formActionRaw',
      'method',
      'formMethod',
    ] as const
    for (const field of fields) {
      const text = pickString(item[field])
      if (text !== undefined) form[field] = text
    }
    const bools = [
      'hasPassword',
      'hasCredentialField',
      'hasSensitiveAutocomplete',
      'hasHiddenPassword',
      'hasOtp',
      'hasPaymentField',
      'hasIdentityField',
    ] as const
    for (const field of bools) {
      const flag = pickBoolean(item[field])
      if (flag !== undefined) form[field] = flag
    }
    return [form]
  })
}

function parseUrl(raw: unknown): URL | null {
  if (typeof raw !== 'string') return null
  try {
    const url = new URL(raw)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url
  } catch {
    return null
  }
}

async function sessionGet<T>(key: string): Promise<T | null> {
  const stored = await browser.storage.session.get(key)
  return (stored[key] as T | undefined) ?? null
}

async function sessionSet(key: string, value: unknown): Promise<void> {
  await browser.storage.session.set({ [key]: value })
}

async function getTabState(tabId: number): Promise<TabState | null> {
  return sessionGet<TabState>(`${TAB_PREFIX}${tabId}`)
}

async function setTabState(state: TabState): Promise<void> {
  await sessionSet(`${TAB_PREFIX}${state.tabId}`, state)
}

async function storeNav(record: NavRecord): Promise<void> {
  await sessionSet(`${NAV_PREFIX}${record.navigationId}`, record)
}

async function getNav(navigationId: string): Promise<NavRecord | null> {
  return sessionGet<NavRecord>(`${NAV_PREFIX}${navigationId}`)
}

async function clearNav(navigationId: string): Promise<void> {
  await browser.storage.session.remove(`${NAV_PREFIX}${navigationId}`)
}

async function getAuth(tabId: number): Promise<AuthRecord | null> {
  return sessionGet<AuthRecord>(`${AUTH_PREFIX}${tabId}`)
}

async function setAuth(tabId: number, auth: AuthRecord): Promise<void> {
  await sessionSet(`${AUTH_PREFIX}${tabId}`, auth)
}

async function clearAuth(tabId: number): Promise<void> {
  await browser.storage.session.remove(`${AUTH_PREFIX}${tabId}`)
}

async function clearTabState(tabId: number): Promise<void> {
  const all = await browser.storage.session.get(null)
  const stale = Object.keys(all).filter((key) => {
    if (key === `${TAB_PREFIX}${tabId}`) return true
    if (key === `${AUTH_PREFIX}${tabId}`) return true
    if (key.startsWith(`${FRAME_PREFIX}${tabId}:`)) return true
    if (key.startsWith(NAV_PREFIX)) {
      const nav = all[key] as NavRecord | undefined
      return nav?.tabId === tabId
    }
    return false
  })
  if (stale.length > 0) await browser.storage.session.remove(stale)
}

async function clearAllAuthorizations(): Promise<void> {
  const all = await browser.storage.session.get(null)
  const keys = Object.keys(all).filter((key) => key.startsWith(AUTH_PREFIX))
  if (keys.length > 0) await browser.storage.session.remove(keys)
}

async function clearProtectionSessionState(): Promise<void> {
  const all = await browser.storage.session.get(null)
  const keys = Object.keys(all).filter(
    (key) =>
      key.startsWith(TAB_PREFIX) ||
      key.startsWith(FRAME_PREFIX) ||
      key.startsWith(NAV_PREFIX) ||
      key.startsWith(AUTH_PREFIX)
  )
  if (keys.length > 0) await browser.storage.session.remove(keys)
}

async function storeFrameForms(
  tabId: number,
  frameId: number,
  url: string,
  forms: FormInput[]
): Promise<void> {
  const record: FrameForms = { tabId, frameId, url, forms, ts: Date.now() }
  await sessionSet(`${FRAME_PREFIX}${tabId}:${frameId}`, record)
}

// Los formularios de iframes se resuelven contra la URL del frame para
// que una acción relativa no se interprete en el dominio principal.
async function getFrameForms(
  tabId: number,
  currentUrl?: string
): Promise<FormInput[]> {
  const all = await browser.storage.session.get(null)
  const forms: FormInput[] = []
  for (const [key, value] of Object.entries(all)) {
    if (!key.startsWith(`${FRAME_PREFIX}${tabId}:`)) continue
    const record = value as FrameForms | undefined
    if (!record?.forms) continue
    if (currentUrl && record.frameId === 0 && record.url !== currentUrl) {
      continue
    }
    for (const form of record.forms) {
      forms.push(resolveFormActions(form, record.url))
    }
  }
  return forms.slice(0, MAX_FRAME_FORMS)
}

function resolveFormActions(form: FormInput, frameUrl: string): FormInput {
  const resolve = (raw: string | undefined): string | undefined => {
    if (!raw) return undefined
    try {
      return new URL(raw, frameUrl).toString()
    } catch {
      return raw
    }
  }
  return {
    ...form,
    actionRaw: resolve(form.actionRaw) ?? frameUrl,
    formActionRaw: resolve(form.formActionRaw),
  }
}

async function clearFrameForms(tabId: number, frameId?: number): Promise<void> {
  if (frameId !== undefined) {
    await browser.storage.session.remove(`${FRAME_PREFIX}${tabId}:${frameId}`)
    return
  }
  const all = await browser.storage.session.get(null)
  const keys = Object.keys(all).filter((key) =>
    key.startsWith(`${FRAME_PREFIX}${tabId}:`)
  )
  if (keys.length > 0) await browser.storage.session.remove(keys)
}

async function getInstallation(): Promise<string> {
  if (installationIdCache) return installationIdCache
  installationIdCache = await getInstallationId()
  return installationIdCache
}

async function syncDnr(
  local: LocalConfig,
  engine: EngineConfig,
  revision?: number
): Promise<void> {
  try {
    const existing = await browser.declarativeNetRequest.getDynamicRules()
    if (revision !== undefined && isStaleRevision(revision)) return
    const enabled = local.protectionEnabled && engine.protectionEnabled
    await browser.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: existing.map((rule) => rule.id),
      addRules: enabled
        ? [
            {
              id: 1,
              priority: 1,
              action: {
                type: 'redirect' as const,
                redirect: { extensionPath: '/blocked.html?reason=dnr' },
              },
              condition: {
                requestDomains: [local.dnrBlockHost],
                resourceTypes: ['main_frame' as const],
              },
            },
          ]
        : [],
    })
  } catch (error) {
    await recordDiag({
      type: 'dnr-error',
      ts: Date.now(),
      message: String(error),
    })
  }
}

async function loadContext(): Promise<{ local: LocalConfig; engine: EngineConfig }> {
  const local = await getLocalConfig()
  const engine = await getEffectiveConfig(local)
  return { local, engine }
}

// El estado se actualiza en serie por pestaña; una revisión anterior
// nunca debe reemplazar el resultado más reciente de una navegación.
async function recordResult(
  tabId: number,
  url: string,
  result: DetectionResult,
  effectiveBlock: EffectiveBlock,
  expectedUrl?: string,
  revision = protectionRevision
): Promise<TabState | null> {
  const previous = stateQueues.get(tabId) ?? Promise.resolve()
  const queued = previous
    .catch(() => undefined)
    .then(() =>
      recordResultInner(
        tabId,
        url,
        result,
        effectiveBlock,
        expectedUrl,
        revision
      )
    )
  stateQueues.set(tabId, queued)
  try {
    return await queued
  } finally {
    if (stateQueues.get(tabId) === queued) stateQueues.delete(tabId)
  }
}

async function recordResultInner(
  tabId: number,
  url: string,
  result: DetectionResult,
  effectiveBlock: EffectiveBlock,
  expectedUrl: string | undefined,
  revision: number
): Promise<TabState | null> {
  if (isStaleRevision(revision)) return null
  const current = await getTabState(tabId)
  if (isStaleRevision(revision)) return null
  if (expectedUrl && current && current.url !== expectedUrl) return null
  const installation = await getInstallation()
  if (isStaleRevision(revision)) return null
  // La misma navegación reutiliza el evento y sube su revisión; una
  // navegación nueva recibe un identificador distinto.
  const samePage = current?.url === url
  const eventId = samePage ? current.eventId : crypto.randomUUID()
  const eventRevision = samePage ? current.revision : 1
  let payload = buildEventPayload(result, installation, eventId, eventRevision)
  let changed = true
  if (samePage && current) {
    payload = buildEventPayload(result, installation, eventId, eventRevision)
    if (sameDetection(current.payload, payload)) {
      changed = false
      payload = current.payload
    } else {
      payload = {
        ...buildEventPayload(result, installation, eventId, current.revision + 1),
        occurredAt: current.payload.occurredAt,
      }
    }
  }
  const next: TabState = {
    tabId,
    url,
    eventId,
    revision: payload.revision,
    result,
    payload,
    effectiveBlock,
    authorized: samePage ? current?.authorized ?? false : false,
    ts: Date.now(),
  }
  if (changed) {
    if (isAuthorizedDemoOrigin(payload.reducedUrl)) {
      await enqueueEvent(payload, () => !isStaleRevision(revision))
    } else {
      await recordDiag({
        type: 'event-not-authorized',
        ts: Date.now(),
        tabId,
        url: payload.reducedUrl,
      })
    }
  }
  if (isStaleRevision(revision)) return null
  await setTabState(next)
  return next
}

async function sendPageResult(
  tabId: number,
  state: TabState,
  result?: DetectionResult
): Promise<void> {
  try {
    await browser.tabs.sendMessage(tabId, {
      type: 'PAGE_RESULT',
      result: result ?? state.result,
      effectiveBlock: state.effectiveBlock,
    })
  } catch {
    // La pestaña puede no tener content script activo.
  }
}

async function showBlockedPage(
  tabId: number,
  state: TabState,
  revision = protectionRevision
): Promise<void> {
  if (isStaleRevision(revision)) return
  const navigationId = crypto.randomUUID()
  await storeNav({
    navigationId,
    tabId,
    url: state.url,
    decision: 'block',
    result: state.result,
    payload: state.payload,
    revision: state.revision,
    ts: Date.now(),
  })
  if (isStaleRevision(revision)) {
    await clearNav(navigationId)
    return
  }
  await browser.tabs.update(tabId, {
    url: browser.runtime.getURL(`/blocked.html?navigationId=${navigationId}`),
  })
}

async function updateUserDecision(
  tabId: number,
  decision: 'allowed' | 'warned' | 'blocked'
): Promise<boolean> {
  const revision = protectionRevision
  const local = await getLocalConfig()
  if (isStaleRevision(revision) || !local.protectionEnabled) return false
  const state = await getTabState(tabId)
  if (isStaleRevision(revision)) return false
  if (!state || state.payload.userDecision === decision) return false
  const payload = {
    ...state.payload,
    userDecision: decision,
    revision: state.revision + 1,
  }
  const next: TabState = {
    ...state,
    revision: payload.revision,
    payload,
    authorized: decision === 'warned' ? true : state.authorized,
    effectiveBlock:
      decision === 'warned' || decision === 'allowed'
        ? 'none'
        : state.effectiveBlock,
    ts: Date.now(),
  }
  await enqueueEvent(payload, () => !isStaleRevision(revision))
  if (isStaleRevision(revision)) return false
  await setTabState(next)
  return true
}

async function statusSnapshot(): Promise<StatusSnapshot> {
  const local = await getLocalConfig()
  const base = await getEngineConfig()
  const effective = await getEffectiveConfig(local)
  const queue = await getQueueStatus()
  return {
    protectionEnabled: effective.protectionEnabled,
    localPause: !local.protectionEnabled,
    remoteDisabled: !base.protectionEnabled,
    sensitivity: effective.sensitivity,
    configVersion: effective.configVersion,
    apiOnline: await isApiOnline(),
    queueSize: queue.size,
    lastSyncAt: queue.lastSyncAt ?? (await getLastSync()),
    apiBaseUrl: local.apiBaseUrl,
    dashboardUrl: local.dashboardUrl,
  }
}

function tabSnapshot(state: TabState | null): TabStateSnapshot {
  if (!state) {
    return {
      ok: false,
      url: '',
      domain: '',
      score: 0,
      maxPossibleScore: 0,
      riskLevel: 'none',
      action: 'allow',
      actionReason: '',
      effectiveBlock: 'none',
      stage: 'url',
      indicators: 0,
      criticalConditions: 0,
      indicatorDetails: [],
      criticalConditionDetails: [],
      authorized: false,
      updatedAt: 0,
    }
  }
  return {
    ok: true,
    url: state.url,
    domain: state.result.domain,
    score: state.result.score,
    maxPossibleScore: state.result.maxPossibleScore,
    riskLevel: state.result.riskLevel,
    action: state.result.action,
    actionReason: state.result.actionReason,
    effectiveBlock: state.effectiveBlock,
    stage: state.result.stage,
    indicators: state.result.indicators.length,
    criticalConditions: state.result.criticalConditions.length,
    indicatorDetails: state.result.indicators,
    criticalConditionDetails: state.payload.criticalConditions,
    authorized: state.authorized,
    updatedAt: state.ts,
  }
}

function forceTestDecision(
  result: DetectionResult,
  decision: 'block' | 'warn'
): DetectionResult {
  if (result.score > 0) return { ...result, action: decision }
  return {
    ...result,
    score: 1,
    riskLevel: 'low',
    action: decision,
    indicators: [
      {
        code: 'IND05',
        name: 'Host de prueba',
        weight: 1,
        reason: 'Host reservado para pruebas de aceptacion',
      },
    ],
    actionReason: 'Host reservado para pruebas de aceptacion',
  }
}

async function handleMainNavigation(details: {
  tabId: number
  frameId: number
  url: string
}): Promise<void> {
  const previous = navigationQueues.get(details.tabId) ?? Promise.resolve()
  const current = previous
    .catch(() => undefined)
    .then(async () => {
      pendingNavigations.set(details.tabId, details.url)
      try {
        await handleMainNavigationInner(details)
      } finally {
        if (pendingNavigations.get(details.tabId) === details.url) {
          pendingNavigations.delete(details.tabId)
        }
      }
    })
  navigationQueues.set(details.tabId, current)
  try {
    await current
  } finally {
    if (navigationQueues.get(details.tabId) === current) {
      navigationQueues.delete(details.tabId)
    }
  }
}

async function handleMainNavigationInner(details: {
  tabId: number
  frameId: number
  url: string
}): Promise<void> {
  const revision = protectionRevision
  const url = parseUrl(details.url)
  if (!url) return
  await clearFrameForms(details.tabId)
  if (isStaleRevision(revision)) return
  const { local, engine } = await loadContext()
  if (isStaleRevision(revision)) return
  if (!engine.protectionEnabled) {
    await clearTabState(details.tabId)
    if (isStaleRevision(revision)) return
    const result = evaluate({ url: details.url, stage: 'url' }, engine)
    try {
      await browser.tabs.sendMessage(details.tabId, {
        type: 'PAGE_RESULT',
        result,
        effectiveBlock: 'none',
      })
    } catch {
      // La pestaña puede no tener content script activo.
    }
    return
  }
  // La autorización vale solo para la URL y la navegación autorizadas;
  // se consume al continuar y no se reutiliza en visitas posteriores.
  const auth = await getAuth(details.tabId)
  if (isStaleRevision(revision)) return
  if (auth) {
    if (auth.url === details.url && Date.now() < auth.expiresAt) {
      await clearAuth(details.tabId)
      if (isStaleRevision(revision)) return
      const state = await getTabState(details.tabId)
      if (isStaleRevision(revision)) return
      if (state && state.url === details.url) {
        await setTabState({ ...state, authorized: true, ts: Date.now() })
      }
      await recordDiag({
        type: 'authorized',
        ts: Date.now(),
        tabId: details.tabId,
        url: details.url,
      })
      return
    }
    await clearAuth(details.tabId)
    if (isStaleRevision(revision)) return
  }

  let result = evaluate({ url: details.url, stage: 'url' }, engine)
  // Los hosts de prueba permiten forzar advertencia o bloqueo sin alterar
  // el motor ni depender de la puntuación del fixture.
  const forced =
    url.hostname === local.urlBlockHost ||
    url.searchParams.get('wgblock') === '1'
      ? 'block'
      : url.hostname === local.urlWarnHost ||
          url.searchParams.get('wgwarn') === '1'
        ? 'warn'
        : null
  if (forced) result = forceTestDecision(result, forced)

  await recordDiag({
    type: 'navigate',
    ts: Date.now(),
    tabId: details.tabId,
    url: details.url,
    score: result.score,
    riskLevel: result.riskLevel,
    action: result.action,
  })
  if (isStaleRevision(revision)) return

  if (result.action === 'allow') {
    const state = await recordResult(
      details.tabId,
      details.url,
      result,
      'none',
      undefined,
      revision
    )
    if (!state || isStaleRevision(revision)) return
    await sendPageResult(details.tabId, state)
    await reevaluateFrameForms(details.tabId, 0, revision)
    return
  }

  const navigationId = crypto.randomUUID()
  const state = await recordResult(
    details.tabId,
    details.url,
    result,
    'navigation',
    undefined,
    revision
  )
  if (!state || isStaleRevision(revision)) return
  await storeNav({
    navigationId,
    tabId: details.tabId,
    url: details.url,
    decision: result.action === 'warn' ? 'warn' : 'block',
    result,
    payload: state.payload,
    revision: state.revision,
    ts: Date.now(),
  })
  if (isStaleRevision(revision)) {
    await clearNav(navigationId)
    return
  }
  // La navegación se sustituye antes de que el documento original llegue
  // a mostrarse; por eso el bloqueo de navegación no necesita el DOM.
  const page = result.action === 'warn' ? 'warning.html' : 'blocked.html'
  const target = browser.runtime.getURL(
    `/${page}?navigationId=${navigationId}`
  )
  await recordDiag({
    type: 'preempt',
    ts: Date.now(),
    tabId: details.tabId,
    decision: result.action,
    url: details.url,
    navigationId,
    score: result.score,
  })
  if (isStaleRevision(revision)) {
    await clearNav(navigationId)
    return
  }
  try {
    await browser.tabs.update(details.tabId, { url: target })
    if (result.action === 'warn') {
      const latest = await getTabState(details.tabId)
      if (latest?.result.action === 'block') {
        await showBlockedPage(details.tabId, latest, revision)
      }
    }
  } catch (error) {
    await recordDiag({
      type: 'preempt-error',
      ts: Date.now(),
      message: String(error),
    })
  }
}

async function reevaluateFrameForms(
  tabId: number,
  frameId = 0,
  revision = protectionRevision
): Promise<void> {
  if (isStaleRevision(revision)) return
  const current = await getTabState(tabId)
  if (isStaleRevision(revision)) return
  let targetUrl = current?.url
  if (!targetUrl && frameId === 0) {
    const tab = await browser.tabs.get(tabId).catch(() => null)
    if (isStaleRevision(revision)) return
    const parsed = parseUrl(tab?.url)
    if (!parsed) return
    targetUrl = parsed.toString()
  }
  if (!targetUrl) return
  const { engine } = await loadContext()
  if (isStaleRevision(revision) || !engine.protectionEnabled) return
  const allForms = await getFrameForms(tabId, targetUrl)
  if (isStaleRevision(revision)) return
  let result = evaluate(
    { url: targetUrl, forms: allForms, stage: 'dom' },
    engine
  )
  // Una autorización temporal mantiene la navegación permitida mientras
  // la reevaluación no detecte un bloqueo.
  if (current?.authorized && result.action !== 'block') {
    result = { ...result, action: 'allow', actionReason: 'Autorizacion temporal' }
    if (frameId === 0) await sendPageResult(tabId, current, result)
    return
  }
  if (
    current &&
    current.effectiveBlock !== 'none' &&
    result.action === 'allow'
  ) {
    if (frameId === 0) await sendPageResult(tabId, current)
    return
  }
  if (result.action === 'allow' && frameId !== 0) return
  const effectiveBlock: EffectiveBlock =
    result.action === 'allow' ? 'none' : 'dom'
  const next = await recordResult(
    tabId,
    targetUrl,
    result,
    effectiveBlock,
    targetUrl,
    revision
  )
  if (!next || isStaleRevision(revision)) return
  if (result.action === 'block') {
    const tab = await browser.tabs.get(tabId).catch(() => null)
    if (tab?.url?.includes('/warning.html')) {
      await showBlockedPage(tabId, next, revision)
      return
    }
  }
  if (frameId === 0 || result.action !== 'allow') {
    await sendPageResult(tabId, next)
  }
}

async function reevaluateActiveTabs(revision: number): Promise<void> {
  if (isStaleRevision(revision)) return
  const tabs = await browser.tabs.query({ active: true })
  for (const tab of tabs) {
    if (isStaleRevision(revision)) return
    if (typeof tab.id !== 'number' || !parseUrl(tab.url)) continue
    await reevaluateFrameForms(tab.id, 0, revision)
  }
}

async function handlePageForms(
  tabId: number,
  frameId: number,
  message: Record<string, unknown>
): Promise<void> {
  const url = parseUrl(message.url)
  if (!url) return
  const forms = parseForms(message.forms)
  await storeFrameForms(tabId, frameId, url.toString(), forms)
  await reevaluateFrameForms(tabId, frameId)
}

async function refreshRemoteConfiguration(): Promise<{
  config: EngineConfig
  local: LocalConfig
  engine: EngineConfig
}> {
  const revision = protectionRevision
  const initial = await getLocalConfig()
  const { config } = await refreshConfiguration(initial)
  const local = await getLocalConfig()
  const engine = await getEffectiveConfig(local)
  await syncDnr(local, engine, revision)
  return { config, local, engine }
}

async function bootstrap(): Promise<void> {
  await refreshRemoteConfiguration()
  await flushQueue()
  browser.alarms.create('wg-sync', { periodInMinutes: 1 })
}

export default defineBackground(() => {
  void bootstrap()

  browser.runtime.onInstalled.addListener(() => {
    void bootstrap()
  })

  browser.runtime.onStartup.addListener(() => {
    void bootstrap()
  })

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'wg-sync') void flushQueue()
  })

  browser.tabs.onRemoved.addListener((tabId) => {
    void clearTabState(tabId)
  })

  browser.webNavigation.onBeforeNavigate.addListener((details) => {
    void (async () => {
      if (details.frameId === 0) {
        await handleMainNavigation(details)
      } else {
        await clearFrameForms(details.tabId, details.frameId)
      }
    })()
  })

  browser.webNavigation.onCommitted.addListener((details) => {
    if (details.frameId !== 0) return
    void (async () => {
      const revision = protectionRevision
      const local = await getLocalConfig()
      if (isStaleRevision(revision) || !local.protectionEnabled) return
      const state = await getTabState(details.tabId)
      if (isStaleRevision(revision)) return
      // Si el usuario aceptó una advertencia y el DOM eleva el riesgo a
      // bloqueo, se reemplaza la página de advertencia por la de bloqueo.
      if (
        details.url.includes('/warning.html') &&
        state?.result.action === 'block'
      ) {
        await showBlockedPage(details.tabId, state, revision)
        return
      }
      if (pendingNavigations.get(details.tabId) === details.url) return
      if (state?.url === details.url) return
      await handleMainNavigation({
        tabId: details.tabId,
        frameId: 0,
        url: details.url,
      })
    })()
  })

  browser.runtime.onMessage.addListener((message, sender) => {
    return (async () => {
      if (!isRecord(message)) return { ok: false, reason: 'invalid-message' }
      const msg = message
      switch (msg.type) {
        case 'GET_CONFIG': {
          const status = await statusSnapshot()
          return {
            protectionEnabled: status.protectionEnabled,
            sensitivity: status.sensitivity,
            configVersion: status.configVersion,
            apiOnline: status.apiOnline,
          }
        }
        case 'GET_STATUS':
          return await statusSnapshot()
        case 'GET_TAB_STATE': {
          let tabId = typeof msg.tabId === 'number' ? msg.tabId : undefined
          if (tabId === undefined) {
            const [tab] = await browser.tabs.query({
              active: true,
              currentWindow: true,
            })
            tabId = tab?.id
          }
          if (tabId === undefined) return tabSnapshot(null)
          return tabSnapshot(await getTabState(tabId))
        }
        case 'SET_PROTECTION': {
          // Cambiar la protección invalida autorizaciones y resultados
          // pendientes que se calcularon con el estado anterior.
          const enabled = pickBoolean(msg.enabled) ?? true
          const revision = markProtectionChange()
          const local = await saveLocalConfig({ protectionEnabled: enabled })
          const engine = await getEffectiveConfig(local)
          await syncDnr(local, engine, revision)
          if (isStaleRevision(revision)) {
            return {
              protectionEnabled: local.protectionEnabled && engine.protectionEnabled,
            }
          }
          await clearAllAuthorizations()
          if (!local.protectionEnabled) {
            await clearProtectionSessionState()
          }
          if (isStaleRevision(revision)) {
            return {
              protectionEnabled: local.protectionEnabled && engine.protectionEnabled,
            }
          }
          if (local.protectionEnabled) {
            await reevaluateActiveTabs(revision)
          }
          await recordDiag({
            type: 'set-protection',
            ts: Date.now(),
            enabled,
          })
          return {
            protectionEnabled: local.protectionEnabled && engine.protectionEnabled,
          }
        }
        case 'SET_SENSITIVITY': {
          const sensitivity = msg.sensitivity
          if (
            sensitivity !== 'low' &&
            sensitivity !== 'balanced' &&
            sensitivity !== 'high'
          ) {
            return { ok: false, reason: 'invalid-sensitivity' }
          }
          const local = await getLocalConfig()
          const online = await patchRemoteSensitivity(
            local,
            sensitivity as Sensitivity
          )
          if (online) {
            await saveLocalConfig({ sensitivityOverride: undefined })
            await refreshConfiguration(local)
          } else {
            await saveLocalConfig({
              sensitivityOverride: sensitivity as Sensitivity,
            })
          }
          return { ok: true, online, ...(await statusSnapshot()) }
        }
        case 'SYNC_NOW': {
          const summary = await flushQueue(true)
          return { ...summary, ...(await statusSnapshot()) }
        }
        case 'REFRESH_CONFIG': {
          const { config } = await refreshRemoteConfiguration()
          return {
            ok: true,
            version: config.configVersion,
            ...(await statusSnapshot()),
          }
        }
        case 'PAGE_FORMS': {
          const tabId = sender.tab?.id
          const frameId = sender.frameId ?? 0
          if (tabId === undefined) return { ok: false }
          await handlePageForms(tabId, frameId, msg)
          return { ok: true }
        }
        case 'USER_DECISION': {
          const tabId = sender.tab?.id
          if (tabId === undefined) return { ok: false }
          const decision = msg.decision
          if (
            decision !== 'allowed' &&
            decision !== 'warned' &&
            decision !== 'blocked'
          ) {
            return { ok: false, reason: 'invalid-decision' }
          }
          await updateUserDecision(tabId, decision)
          return { ok: true }
        }
        case 'GET_NAV': {
          const nav = await getNav(String(msg.navigationId ?? ''))
          if (!nav) return { ok: false }
          const local = await getLocalConfig()
          let host = ''
          try {
            host = new URL(nav.url).hostname
          } catch {
            host = ''
          }
          return {
            ok: true,
            decision: nav.decision,
            url: nav.url,
            reducedUrl: nav.result.reducedUrl,
            path: nav.result.path,
            host,
            navigationId: nav.navigationId,
            eventId: nav.payload.id,
            occurredAt: nav.payload.occurredAt,
            score: nav.result.score,
            maxPossibleScore: nav.result.maxPossibleScore,
            riskLevel: nav.result.riskLevel,
            actionReason: nav.result.actionReason,
            indicators: nav.result.indicators,
            criticalConditions: nav.result.criticalConditions,
            dashboardUrl: local.dashboardUrl,
          }
        }
        case 'CONTINUE_NAV': {
          const revision = protectionRevision
          const nav = await getNav(String(msg.navigationId ?? ''))
          if (!nav) return { ok: false, reason: 'navigation-not-found' }
          if (isStaleRevision(revision)) {
            return { ok: false, reason: 'protection-changed' }
          }
          const local = await getLocalConfig()
          if (isStaleRevision(revision)) {
            return { ok: false, reason: 'protection-changed' }
          }
          if (!local.protectionEnabled) {
            await clearNav(nav.navigationId)
            try {
              await browser.tabs.update(nav.tabId, { url: nav.url })
              return { ok: true, paused: true }
            } catch (error) {
              return { ok: false, reason: String(error) }
            }
          }
          // La autorización se guarda en session storage, no en storage.local,
          // para que no sobreviva al cierre de la sesión del navegador.
          await setAuth(nav.tabId, {
            navigationId: nav.navigationId,
            url: nav.url,
            expiresAt: Date.now() + local.warnExpiryMs,
          })
          if (isStaleRevision(revision)) {
            await clearAuth(nav.tabId)
            return { ok: false, reason: 'protection-changed' }
          }
          const state = await getTabState(nav.tabId)
          if (isStaleRevision(revision)) {
            await clearAuth(nav.tabId)
            return { ok: false, reason: 'protection-changed' }
          }
          if (state && state.url === nav.url) {
            const updated = await updateUserDecision(nav.tabId, 'warned')
            if (!updated || isStaleRevision(revision)) {
              await clearAuth(nav.tabId)
              return { ok: false, reason: 'decision-not-applied' }
            }
          } else {
            const payload = {
              ...nav.payload,
              revision: nav.revision + 1,
              userDecision: 'warned' as const,
            }
            await enqueueEvent(payload, () => !isStaleRevision(revision))
            if (isStaleRevision(revision)) {
              await clearAuth(nav.tabId)
              return { ok: false, reason: 'protection-changed' }
            }
            await setTabState({
              tabId: nav.tabId,
              url: nav.url,
              eventId: payload.id,
              revision: payload.revision,
              result: nav.result,
              payload,
              effectiveBlock: 'none',
              authorized: true,
              ts: Date.now(),
            })
            if (isStaleRevision(revision)) {
              await clearAuth(nav.tabId)
              return { ok: false, reason: 'protection-changed' }
            }
          }
          await recordDiag({
            type: 'authorize',
            ts: Date.now(),
            tabId: nav.tabId,
            url: nav.url,
            navigationId: nav.navigationId,
          })
          await clearNav(nav.navigationId)
          try {
            await browser.tabs.update(nav.tabId, { url: nav.url })
            return { ok: true }
          } catch (error) {
            return { ok: false, reason: String(error) }
          }
        }
        case 'DOM_SEEN':
        case 'DOM_BLOCKED': {
          await recordDiag({
            type: msg.type === 'DOM_BLOCKED' ? 'dom-blocked' : 'dom-seen',
            ts: Date.now(),
            tabId: sender.tab?.id ?? -1,
            url: String(msg.url ?? ''),
            reason: String(msg.reason ?? ''),
          })
          return { ok: true }
        }
        case 'GET_DIAG':
          return await getDiag()
        case 'CLEAR_DIAG':
          await clearDiag()
          return { ok: true }
        default:
          return { ok: false, reason: 'unknown-message' }
      }
    })()
  })
})
