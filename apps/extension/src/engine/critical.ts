import { fuzzyBrandTyposquat } from './indicators'
import type { CriticalCode, FormInput, RawIndicator, UrlContext } from './types'

// Las condiciones críticas agrupan combinaciones que no deben depender
// del umbral de sensibilidad y siempre fuerzan bloqueo.
export function evaluateCriticalConditions(
  context: UrlContext,
  raw: Record<string, RawIndicator>,
  credentialHttp: boolean
): CriticalCode[] {
  const codes: CriticalCode[] = []
  const ind07 = Boolean(raw.IND07?.active)
  const ind08 = Boolean(raw.IND08?.active)
  // CC01: imitación visual de una marca fuera de su dominio oficial.
  if (ind08 && (ind07 || fuzzyBrandTyposquat(context))) {
    codes.push('CC01')
  }
  // CC02: formulario sensible dirigido a un destino estructuralmente riesgoso.
  if (
    raw.IND09?.active &&
    (ind07 ||
      ind08 ||
      (Boolean(raw.IND03?.active) &&
        (Boolean(raw.IND05?.active) || Boolean(raw.IND06?.active))))
  ) {
    codes.push('CC02')
  }
  // CC03: credenciales enviadas sin cifrar.
  if (credentialHttp) {
    codes.push('CC03')
  }
  return codes
}

export function hasCredentialForm(forms: FormInput[] | undefined): boolean {
  return (forms ?? []).some(
    (form) =>
      Boolean(form.hasPassword) ||
      Boolean(form.hasCredentialField) ||
      Boolean(form.hasOtp) ||
      Boolean(form.hasSensitiveAutocomplete)
  )
}
