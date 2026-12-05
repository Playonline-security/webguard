export * from './authorized-origins'

export type RiskLevel = 'none' | 'low' | 'medium' | 'high' | 'critical'

export type ProtectionAction = 'allow' | 'warn' | 'block'

export type UserDecision = 'allowed' | 'warned' | 'blocked' | null

export type Sensitivity = 'low' | 'balanced' | 'high'

export type ListMatch = 'none' | 'allowlist' | 'blocklist'

export type ListType = 'allowlist' | 'blocklist'

export type Period = '24h' | '7d' | '30d'

export type IndicatorCode =
  | 'IND01'
  | 'IND02'
  | 'IND03'
  | 'IND04'
  | 'IND05'
  | 'IND06'
  | 'IND07'
  | 'IND08'
  | 'IND09'

export type CriticalCode = 'CC01' | 'CC02' | 'CC03'

export const MAX_POSSIBLE_SCORE = 16

export interface EventIndicator {
  code: IndicatorCode
  name: string
  weight: number
  reason: string
}

export interface CriticalCondition {
  code: CriticalCode
  name: string
  reason: string
}

export interface SecurityEvent {
  id: string
  installationId: string
  domain: string
  reducedUrl: string
  path: string
  score: number
  maxPossibleScore: number
  sensitivity: Sensitivity
  riskLevel: RiskLevel
  indicators: EventIndicator[]
  criticalConditions: CriticalCondition[]
  action: ProtectionAction
  userDecision: UserDecision
  listMatch: ListMatch
  browser: 'chrome'
  occurredAt: string
  configVersion: number
  revision: number
  updatedAt: string
}

export interface EventListResponse {
  items: SecurityEvent[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface TopIndicator {
  code: string
  count: number
}

export interface TrendPoint {
  bucket: string
  analyzed: number
  allowed: number
  warned: number
  blocked: number
}

export interface DashboardData {
  period: Period
  since: string
  totalAnalyzed: number
  allowed: number
  warned: number
  blocked: number
  distinctDomains: number
  riskDistribution: Record<RiskLevel, number>
  topIndicators: TopIndicator[]
  recentEvents: SecurityEvent[]
  trend: TrendPoint[]
}

export interface Rule {
  code: string
  name: string
  description: string
  enabled: boolean
  weight: number
  parameters: Record<string, unknown>
  updatedAt: string
}

export interface Settings {
  protectionEnabled: boolean
  sensitivity: Sensitivity
  preferences: Record<string, unknown>
  version: number
  updatedAt: string
}

export interface DomainEntry {
  id: string
  domain: string
  listType: ListType
  includeSubdomains: boolean
  createdAt: string
}

export interface Configuration {
  protectionEnabled: boolean
  sensitivity: Sensitivity
  preferences: Record<string, unknown>
  version: number
  rules: Rule[]
  allowlist: DomainEntry[]
  blocklist: DomainEntry[]
}
