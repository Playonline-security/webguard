export type RiskLevel = 'none' | 'low' | 'medium' | 'high' | 'critical'
export type ProtectionAction = 'allow' | 'warn' | 'block'
export type Sensitivity = 'low' | 'balanced' | 'high'
export type ListMatch = 'none' | 'allowlist' | 'blocklist'
export type EvaluationStage = 'url' | 'dom' | 'reevaluation'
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

export interface UrlContext {
  rawUrl: string
  protocol: string
  hostnameAscii: string
  hostnameUnicode: string
  registrableDomain: string
  publicSuffix: string
  subdomainLabels: string[]
  username: string
  password: string
  pathname: string
  search: string
  hash: string
  isIp: boolean
  ipVersion?: 4 | 6
}

export interface FormInput {
  actionRaw?: string
  formActionRaw?: string
  method?: string
  formMethod?: string
  hasPassword?: boolean
  hasCredentialField?: boolean
  hasSensitiveAutocomplete?: boolean
  hasHiddenPassword?: boolean
  hasOtp?: boolean
  hasPaymentField?: boolean
  hasIdentityField?: boolean
}

export interface FormFeatures {
  actionRaw: string
  actionUrl: string
  actionProtocol: string
  actionHostAscii: string
  actionRegistrableDomain: string
  method: string
  hasPassword: boolean
  hasCredential: boolean
  hasSensitiveAutocomplete: boolean
  hasSensitiveField: boolean
  actionIsIp: boolean
  actionTldRisky: boolean
  sameRegistrableDomain: boolean
  actionSchemeUnsafe: boolean
  actionRisk?: boolean
  officialIdp?: boolean
  crossOriginSuspicious?: boolean
  formActionDiverts?: boolean
  pageContext: UrlContext
}

export interface RuleSetting {
  code: IndicatorCode
  weight: number
  enabled: boolean
  parameters?: Record<string, unknown>
}

export interface DomainEntry {
  domain: string
  listType: 'allow' | 'block'
  includeSubdomains: boolean
}

export interface EngineConfig {
  protectionEnabled: boolean
  sensitivity: Sensitivity
  rules: RuleSetting[]
  allowlist: DomainEntry[]
  blocklist: DomainEntry[]
  tldCatalog: string[]
  configVersion: number
}

export interface DetectionInput {
  url: string
  forms?: FormInput[]
  stage?: EvaluationStage
  now?: string
}

export interface DetectedIndicator {
  code: IndicatorCode
  name: string
  weight: number
  reason: string
}

export interface DetectionResult {
  domain: string
  reducedUrl: string
  path: string
  score: number
  maxPossibleScore: number
  sensitivity: Sensitivity
  riskLevel: RiskLevel
  action: ProtectionAction
  indicators: DetectedIndicator[]
  criticalConditions: CriticalCode[]
  listMatch: ListMatch
  stage: EvaluationStage
  analyzedAt: string
  configVersion: number
  actionReason: string
}

export interface RawIndicator {
  code: IndicatorCode
  active: boolean
  reason: string
  context?: UrlContext
}
