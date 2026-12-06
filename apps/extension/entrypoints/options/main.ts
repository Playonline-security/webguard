import { browser } from 'wxt/browser'
import { DEFAULT_SERVICE_URLS } from '../../src/runtime/defaults'
import type { LocalConfig } from '../../src/runtime/types'

const API_KEY = 'apiBaseUrl'
const DASHBOARD_KEY = 'dashboardUrl'
const TOKEN_KEY = 'ingestToken'
const CONFIG_KEY = 'wgConfig'

const apiEl = document.getElementById('api') as HTMLInputElement
const dashboardEl = document.getElementById('dashboard') as HTMLInputElement
const tokenEl = document.getElementById('token') as HTMLInputElement
const saveEl = document.getElementById('save') as HTMLButtonElement
const clearEl = document.getElementById('clear') as HTMLButtonElement
const statusEl = document.getElementById('status') as HTMLElement

let tokenDirty = false

function setStatus(message: string, error = false): void {
  statusEl.textContent = message
  statusEl.classList.toggle('error', error)
}

function normalizeBaseUrl(value: string): string {
  const url = new URL(value.trim())
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('La URL debe usar http:// o https://')
  }
  return url.toString().replace(/\/$/, '')
}

function normalizeDashboardUrl(value: string): string {
  const url = new URL(value.trim())
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('La URL debe usar http:// o https://')
  }
  return url.toString()
}

async function load(): Promise<void> {
  const stored = await browser.storage.local.get(CONFIG_KEY)
  const config = {
    ...DEFAULT_SERVICE_URLS,
    ...((stored[CONFIG_KEY] ?? {}) as Partial<LocalConfig>),
  }
  apiEl.value = config.apiBaseUrl
  dashboardEl.value = config.dashboardUrl
  tokenEl.placeholder = config[TOKEN_KEY]
    ? 'Token configurado (dejar vacío para conservarlo)'
    : 'Token de la extensión'
}

async function save(): Promise<void> {
  saveEl.disabled = true
  setStatus('')
  try {
    const apiBaseUrl = normalizeBaseUrl(apiEl.value)
    const dashboardUrl = normalizeDashboardUrl(dashboardEl.value)
    const stored = await browser.storage.local.get(CONFIG_KEY)
    const current = (stored[CONFIG_KEY] ?? {}) as Partial<LocalConfig>
    const next: Partial<LocalConfig> = {
      ...current,
      [API_KEY]: apiBaseUrl,
      [DASHBOARD_KEY]: dashboardUrl,
    }
    if (tokenDirty) {
      next[TOKEN_KEY] = tokenEl.value.trim()
      tokenEl.value = ''
    }
    await browser.storage.local.set({ [CONFIG_KEY]: next })
    apiEl.value = apiBaseUrl
    dashboardEl.value = dashboardUrl
    tokenDirty = false
    try {
      await browser.runtime.sendMessage({ type: 'REFRESH_CONFIG' })
    } catch {
      setStatus('Configuración guardada. La comprobación remota no respondió.', true)
      return
    }
    setStatus('Configuración guardada y comprobación remota solicitada.')
  } catch (error) {
    setStatus(error instanceof Error ? error.message : 'No se pudo guardar.', true)
  } finally {
    saveEl.disabled = false
  }
}

tokenEl.addEventListener('input', () => {
  tokenDirty = true
})

saveEl.addEventListener('click', () => {
  void save()
})

clearEl.addEventListener('click', () => {
  tokenDirty = true
  tokenEl.value = ''
  setStatus('El token se borrará al guardar.')
})

void load()
