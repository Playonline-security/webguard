import { browser } from 'wxt/browser'
import { defaultEngineConfig } from '../engine'
import type {
  DomainEntry,
  EngineConfig,
  IndicatorCode,
  RuleSetting,
  Sensitivity,
} from '../engine'
import { recordDiag } from './diag'
import { DEFAULT_SERVICE_URLS } from './defaults'
import type { EngineCache, LocalConfig } from './types'

export const DEFAULT_LOCAL_CONFIG: LocalConfig = {
  protectionEnabled: true,
  ...DEFAULT_SERVICE_URLS,
  ingestToken: '',
  dnrBlockHost: 'dnr-blocked.test',
  urlBlockHost: 'url-block.test',
  urlWarnHost: 'warn.test',
  domBlockHost: 'dom-block.test',
  warnExpiryMs: 60_000,
}

const LOCAL_KEY = 'wgConfig'
const ENGINE_KEY = 'wgEngineConfig'
const API_ONLINE_KEY = 'wgApiOnline'
const LAST_SYNC_KEY = 'wgLastSync'

interface BackendRule {
  code: string
  name: string
  description: string
  enabled: boolean
  weight: number
  parameters: Record<string, unknown>
}

interface BackendDomain {
  domain: string
  listType: 'allowlist' | 'blocklist'
  includeSubdomains: boolean
}

interface BackendConfiguration {
  protectionEnabled: boolean
  sensitivity: Sensitivity
  preferences: Record<string, unknown>
  version: number
  rules: BackendRule[]
  allowlist: BackendDomain[]
  blocklist: BackendDomain[]
}

const RULE_CODES: IndicatorCode[] = [
  'IND01',
  'IND02',
  'IND03',
  'IND04',
  'IND05',
  'IND06',
  'IND07',
  'IND08',
  'IND09',
]

export async function fetchWithTimeout(
  input: string,
  init: RequestInit = {},
  timeoutMs = 5_000
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(input, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

export function authHeaders(local: LocalConfig): Record<string, string> {
  return local.ingestToken
    ? { Authorization: `Bearer ${local.ingestToken}` }
    : {}
}

export async function getLocalConfig(): Promise<LocalConfig> {
  const stored = await browser.storage.local.get(LOCAL_KEY)
  const partial = (stored[LOCAL_KEY] ?? {}) as Partial<LocalConfig>
  return { ...DEFAULT_LOCAL_CONFIG, ...partial }
}

// Serializa las escrituras para que dos cambios seguidos no se pisen
// al leer y volver a guardar la misma configuración.
let localWriteQueue: Promise<void> = Promise.resolve()

export function saveLocalConfig(
  partial: Partial<LocalConfig>
): Promise<LocalConfig> {
  const task = localWriteQueue
    .catch(() => undefined)
    .then(async () => {
      const next = { ...(await getLocalConfig()), ...partial }
      await browser.storage.local.set({ [LOCAL_KEY]: next })
      return next
    })
  localWriteQueue = task.then(
    () => undefined,
    () => undefined
  )
  return task
}

export async function getEngineConfig(): Promise<EngineConfig> {
  const stored = await browser.storage.local.get(ENGINE_KEY)
  const cache = stored[ENGINE_KEY] as EngineCache | undefined
  return cache?.config ?? defaultEngineConfig()
}

export async function getEffectiveConfig(
  local: LocalConfig
): Promise<EngineConfig> {
  const base = await getEngineConfig()
  return {
    ...base,
    protectionEnabled: local.protectionEnabled && base.protectionEnabled,
    sensitivity: local.sensitivityOverride ?? base.sensitivity,
  }
}

function mapDomains(items: BackendDomain[]): DomainEntry[] {
  return items.map((item) => ({
    domain: item.domain,
    listType: item.listType === 'blocklist' ? 'block' : 'allow',
    includeSubdomains: item.includeSubdomains,
  }))
}

export function convertConfiguration(payload: BackendConfiguration): EngineConfig {
  const fallback = defaultEngineConfig()
  const incoming = new Map(payload.rules.map((rule) => [rule.code, rule]))
  const rules: RuleSetting[] = RULE_CODES.map((code) => {
    const rule = incoming.get(code)
    const base = fallback.rules.find((item) => item.code === code)
    return {
      code,
      weight: rule?.weight ?? base?.weight ?? 1,
      enabled: rule?.enabled ?? true,
      parameters: rule?.parameters,
    }
  })
  const tldRule = incoming.get('IND06')
  const catalog = tldRule?.parameters?.tldCatalog
  const tldCatalog = Array.isArray(catalog)
    ? catalog.filter((item): item is string => typeof item === 'string')
    : fallback.tldCatalog
  return {
    protectionEnabled: payload.protectionEnabled,
    sensitivity: payload.sensitivity,
    rules,
    allowlist: mapDomains(payload.allowlist),
    blocklist: mapDomains(payload.blocklist),
    tldCatalog,
    configVersion: payload.version,
  }
}

export async function setApiOnline(online: boolean): Promise<void> {
  await browser.storage.local.set({ [API_ONLINE_KEY]: online })
}

export async function isApiOnline(): Promise<boolean> {
  const stored = await browser.storage.local.get(API_ONLINE_KEY)
  return stored[API_ONLINE_KEY] !== false
}

export async function setLastSync(at: number): Promise<void> {
  await browser.storage.local.set({ [LAST_SYNC_KEY]: at })
}

export async function getLastSync(): Promise<number | null> {
  const stored = await browser.storage.local.get(LAST_SYNC_KEY)
  return typeof stored[LAST_SYNC_KEY] === 'number'
    ? stored[LAST_SYNC_KEY]
    : null
}

// Si la API falla se conserva la última configuración válida en caché;
// el resto de la extensión puede seguir evaluando con esos valores.
export async function refreshConfiguration(
  local: LocalConfig
): Promise<{ config: EngineConfig; online: boolean }> {
  try {
    const response = await fetchWithTimeout(
      `${local.apiBaseUrl}/api/configuration`,
      { headers: { Accept: 'application/json' } }
    )
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const payload = (await response.json()) as BackendConfiguration
    const config = convertConfiguration(payload)
    await browser.storage.local.set({
      [ENGINE_KEY]: { config, fetchedAt: Date.now() } satisfies EngineCache,
    })
    await setApiOnline(true)
    return { config, online: true }
  } catch (error) {
    await setApiOnline(false)
    await recordDiag({
      type: 'config-offline',
      ts: Date.now(),
      message: String(error),
    })
    return { config: await getEngineConfig(), online: false }
  }
}

export async function patchRemoteSensitivity(
  local: LocalConfig,
  sensitivity: Sensitivity
): Promise<boolean> {
  try {
    const response = await fetchWithTimeout(
      `${local.apiBaseUrl}/api/settings`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...authHeaders(local),
        },
        body: JSON.stringify({ sensitivity }),
      }
    )
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    await setApiOnline(true)
    return true
  } catch (error) {
    await setApiOnline(false)
    await recordDiag({
      type: 'sensitivity-offline',
      ts: Date.now(),
      message: String(error),
    })
    return false
  }
}
