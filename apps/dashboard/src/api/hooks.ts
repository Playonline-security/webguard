import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import type {
  ListType,
  Period,
  Sensitivity,
} from '@webguard/shared'
import { api, type EventQuery } from './client'

export const queryKeys = {
  configuration: ['configuration'] as const,
  dashboard: (period: Period) => ['dashboard', period] as const,
  events: (params: EventQuery) => ['events', params] as const,
  event: (id: string) => ['event', id] as const,
  rules: ['rules'] as const,
  settings: ['settings'] as const,
  domains: (listType?: ListType) => ['domains', listType ?? 'all'] as const,
}

export function useConfiguration() {
  return useQuery({
    queryKey: queryKeys.configuration,
    queryFn: api.configuration,
  })
}

export function useDashboard(period: Period) {
  return useQuery({
    queryKey: queryKeys.dashboard(period),
    queryFn: () => api.dashboard(period),
    placeholderData: keepPreviousData,
  })
}

export function useEvents(params: EventQuery) {
  return useQuery({
    queryKey: queryKeys.events(params),
    queryFn: () => api.events(params),
    placeholderData: keepPreviousData,
  })
}

export function useEvent(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.event(id ?? ''),
    queryFn: () => api.event(id as string),
    enabled: Boolean(id),
  })
}

export function useRules() {
  return useQuery({ queryKey: queryKeys.rules, queryFn: api.rules })
}

export function useSettings() {
  return useQuery({ queryKey: queryKeys.settings, queryFn: api.settings })
}

export function useDomains(listType?: ListType) {
  return useQuery({
    queryKey: queryKeys.domains(listType),
    queryFn: () => api.domains(listType),
  })
}

function useInvalidateAdmin() {
  const client = useQueryClient()
  return () => {
    void client.invalidateQueries({ queryKey: queryKeys.configuration })
    void client.invalidateQueries({ queryKey: queryKeys.settings })
    void client.invalidateQueries({ queryKey: ['dashboard'] })
  }
}

export function usePatchSettings() {
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: api.patchSettings,
    onSuccess: invalidate,
  })
}

export function useResetSettings() {
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: api.resetSettings,
    onSuccess: invalidate,
  })
}

export function usePatchRule() {
  const client = useQueryClient()
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: ({
      code,
      ...body
    }: {
      code: string
      enabled?: boolean
      weight?: number
    }) => api.patchRule(code, body),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.rules })
      invalidate()
    },
  })
}

export function useCreateDomain() {
  const client = useQueryClient()
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: api.createDomain,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['domains'] })
      invalidate()
    },
  })
}

export function useDeleteDomain() {
  const client = useQueryClient()
  const invalidate = useInvalidateAdmin()
  return useMutation({
    mutationFn: api.deleteDomain,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['domains'] })
      invalidate()
    },
  })
}

export function useSensitivityUpdate() {
  const patch = usePatchSettings()
  return (sensitivity: Sensitivity) => patch.mutate({ sensitivity })
}
