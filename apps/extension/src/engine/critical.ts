import { fuzzyBrandTyposquat } from './indicators'
import type { CriticalCode, FormInput, RawIndicator, UrlContext } from './types'

export function evaluateCriticalConditions(
  context: UrlContext,
  raw: Record<string, RawIndicator>,
  credentialHttp: boolean
): CriticalCode[] {
  const codes: CriticalCode[] = []
  const ind07 = Boolean(raw.IND07?.active)
  const ind08 = Boolean(raw.IND08?.active)
  if (ind08 && (ind07 || fuzzyBrandTyposquat(context))) {
    codes.push('CC01')
  }
  if (
    raw.IND09?.active &&
    (ind07 ||
      ind08 ||
      (Boolean(raw.IND03?.active) &&
        (Boolean(raw.IND05?.active) || Boolean(raw.IND06?.active))))
  ) {
    codes.push('CC02')
  }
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
