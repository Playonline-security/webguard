import type {
  CriticalCode,
  DetectedIndicator,
  DetectionResult,
  EngineConfig,
  FormInput,
  ListMatch,
  ProtectionAction,
  RiskLevel,
  Sensitivity,
} from '../engine'

export interface LocalConfig {
  protectionEnabled: boolean
  apiBaseUrl: string
  dashboardUrl: string
  ingestToken?: string
  sensitivityOverride?: Sensitivity
  dnrBlockHost: string
  urlBlockHost: string
  urlWarnHost: string
  domBlockHost: string
  warnExpiryMs: number
}

export interface CriticalConditionPayload {
  code: CriticalCode
  name: string
  reason: string
}

export interface EventPayload {
  id: string
  installationId: string
  domain: string
  reducedUrl: string
  path: string
  score: number
  maxPossibleScore: number
  sensitivity: Sensitivity
  riskLevel: RiskLevel
  indicators: DetectedIndicator[]
  criticalConditions: CriticalConditionPayload[]
  action: ProtectionAction
  userDecision: 'allowed' | 'warned' | 'blocked' | null
  listMatch: ListMatch
  browser: 'chrome'
  occurredAt: string
  configVersion: number
  revision: number
}

export interface PendingEvent {
  payload: EventPayload
  attempts: number
  nextAttemptAt: number
}

export type EffectiveBlock = 'none' | 'network' | 'navigation' | 'dom'

export interface TabState {
  tabId: number
  url: string
  eventId: string
  revision: number
  result: DetectionResult
  payload: EventPayload
  effectiveBlock: EffectiveBlock
  authorized: boolean
  ts: number
}

export interface NavRecord {
  navigationId: string
  tabId: number
  url: string
  decision: 'block' | 'warn'
  result: DetectionResult
  payload: EventPayload
  revision: number
  ts: number
}

export interface FrameForms {
  tabId: number
  frameId: number
  url: string
  forms: FormInput[]
  ts: number
}

export interface StatusSnapshot {
  protectionEnabled: boolean
  localPause: boolean
  remoteDisabled: boolean
  sensitivity: Sensitivity
  configVersion: number
  apiOnline: boolean
  queueSize: number
  lastSyncAt: number | null
  apiBaseUrl: string
  dashboardUrl: string
}

export interface TabStateSnapshot {
  ok: boolean
  url: string
  domain: string
  score: number
  maxPossibleScore: number
  riskLevel: RiskLevel
  action: ProtectionAction
  actionReason: string
  effectiveBlock: EffectiveBlock
  stage: string
  indicators: number
  criticalConditions: number
  indicatorDetails: DetectedIndicator[]
  criticalConditionDetails: CriticalConditionPayload[]
  authorized: boolean
  updatedAt: number
}

export interface EngineCache {
  config: EngineConfig
  fetchedAt: number
}
