import type {
  Configuration,
  DashboardData,
  DomainEntry,
  EventListResponse,
  ListType,
  Period,
  ProtectionAction,
  Rule,
  SecurityEvent,
  Sensitivity,
  Settings,
} from '@webguard/shared'

const RAW_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').trim()
export const API_BASE_URL = (RAW_BASE_URL || 'http://localhost:8000').replace(/\/$/, '')

const ADMIN_TOKEN_KEY = 'webguard.adminToken'

// El token de administración se guarda solo en sessionStorage; no se
// incluye en el bundle ni en el repositorio.
export function readAdminToken(): string {
  try {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
}

export function setAdminToken(token: string): void {
  try {
    if (token) sessionStorage.setItem(ADMIN_TOKEN_KEY, token)
    else sessionStorage.removeItem(ADMIN_TOKEN_KEY)
  } catch {
    return
  }
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

interface ErrorBody {
  error?: { code?: string; message?: string }
  detail?: { code?: string; message?: string } | string
}

function errorDetails(body: ErrorBody | null): { code: string; message: string } {
  if (body?.error) {
    return {
      code: body.error.code ?? 'api_error',
      message: body.error.message ?? 'La API devolvio un error',
    }
  }
  if (body?.detail && typeof body.detail === 'object') {
    return {
      code: body.detail.code ?? 'api_error',
      message: body.detail.message ?? 'La API devolvio un error',
    }
  }
  if (typeof body?.detail === 'string') {
    return { code: 'api_error', message: body.detail }
  }
  return { code: 'api_error', message: 'La API devolvio un error' }
}

function isWriteRequest(init: RequestInit): boolean {
  const method = (init.method ?? 'GET').toUpperCase()
  return method !== 'GET' && method !== 'HEAD'
}

// El timeout evita que una petición colgada bloquee la interfaz.
async function fetchWithTimeout(
  path: string,
  init: RequestInit,
  token: string,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timer)
  }
}

function parseError(response: Response): Promise<ErrorBody | null> {
  return response
    .json()
    .then((body) => body as ErrorBody)
    .catch(() => null)
}

export async function request<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 10_000
): Promise<T> {
  const write = isWriteRequest(init)
  try {
    let token = write ? readAdminToken() : ''
    let response = await fetchWithTimeout(path, init, token, timeoutMs)
    // El token se solicita únicamente al modificar configuración y no se
    // reutiliza para lecturas públicas.
    if (write && response.status === 401) {
      const entered = window.prompt(
        'Introduce el token de administración para modificar la configuración.'
      )
      if (entered?.trim()) {
        token = entered.trim()
        setAdminToken(token)
        response = await fetchWithTimeout(path, init, token, timeoutMs)
      }
    }
    if (!response.ok) {
      const details = errorDetails(await parseError(response))
      throw new ApiError(response.status, details.code, details.message)
    }
    if (response.status === 204) return undefined as T
    return (await response.json()) as T
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError(0, 'timeout', 'La API tardo demasiado en responder')
    }
    throw new ApiError(0, 'network_error', 'No se pudo conectar con la API')
  }
}

function queryString(params: object): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue
    search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

export interface EventQuery {
  page?: number
  pageSize?: number
  search?: string
  riskLevel?: string
  action?: ProtectionAction
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
}

export const api = {
  configuration: () => request<Configuration>('/api/configuration'),
  dashboard: (period: Period) =>
    request<DashboardData>(`/api/dashboard${queryString({ period })}`),
  events: (params: EventQuery) =>
    request<EventListResponse>(`/api/events${queryString(params)}`),
  event: (id: string) => request<SecurityEvent>(`/api/events/${id}`),
  exportEvents: async (params: Omit<EventQuery, 'page' | 'pageSize'>) => {
    const response = await fetch(
      `${API_BASE_URL}/api/events/export${queryString(params)}`
    )
    if (!response.ok) {
      throw new ApiError(response.status, 'export_failed', 'No se pudo exportar el historial')
    }
    return response.blob()
  },
  rules: () => request<Rule[]>('/api/rules'),
  patchRule: (code: string, body: { enabled?: boolean; weight?: number }) =>
    request<Rule>(`/api/rules/${code}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  settings: () => request<Settings>('/api/settings'),
  patchSettings: (body: {
    protectionEnabled?: boolean
    sensitivity?: Sensitivity
    preferences?: Record<string, unknown>
  }) =>
    request<Settings>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  resetSettings: () =>
    request<Settings>('/api/settings/reset', { method: 'POST' }),
  domains: (listType?: ListType) =>
    request<DomainEntry[]>(
      `/api/domains${queryString({ listType })}`
    ),
  createDomain: (body: {
    domain: string
    listType: ListType
    includeSubdomains: boolean
  }) =>
    request<DomainEntry>('/api/domains', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  deleteDomain: (id: string) =>
    request<void>(`/api/domains/${id}`, { method: 'DELETE' }),
}
