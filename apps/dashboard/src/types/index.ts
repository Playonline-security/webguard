export type {
  Configuration,
  CriticalCode,
  CriticalCondition,
  DashboardData,
  DomainEntry,
  EventIndicator,
  EventListResponse,
  IndicatorCode,
  ListMatch,
  ListType,
  Period,
  ProtectionAction,
  RiskLevel,
  Rule,
  SecurityEvent,
  Sensitivity,
  Settings,
  TopIndicator,
  TrendPoint,
  UserDecision,
} from '@webguard/shared'

export type AnalysisResult = 'allowed' | 'warned' | 'blocked'

export type RuleCategory = 'url' | 'connection' | 'content'

export type DomainListKind = 'allowlist' | 'blocklist'
