// La ingesta solo acepta orígenes usados por los escenarios del
// laboratorio; el backend aplica la misma lista blanca.
export const AUTHORIZED_DEMO_ORIGINS = [
  'http://192.168.1.50:8787',
  'http://192.168.1.51:8787',
  'http://app.local.test:8787',
  'http://critical.test:8787',
  'http://dnr-blocked.test:8787',
  'http://dom-block.test:8787',
  'http://legit.test:8787',
  'http://login.example.test:8787',
  'http://paypal-secure---verify.example.tk:8787',
  'http://paypal-secure-verify.example.tk:8787',
  'http://secure---login.paypal.verify.account.example.tk:8787',
  'http://secure---login.paypal.verify.account.paypal-secure.example.tk:8787',
  'http://secure-paypal-verify.example.tk:8787',
  'http://url-block.test:8787',
  'http://warn.test:8787',
  'https://cl01.test:8443',
  'https://cl03.test:8443',
  'https://cl04.test:8443',
  'https://cl08-start.test:8443',
  'https://cl08a.test:8443',
  'https://cl08b.test:8443',
  'https://cl09.test:8443',
  'https://cl10.test:8443',
  'https://paypal-secure-verification.example.tk:8443',
  'https://secure-paypal-verify.example.test:8443',
  'https://www.portal.universidad.edu.test:8443',
  'https://xn--mnchen-3ya.test:8443',
  'https://xn--pypal-4ve.test:8443',
] as const

const AUTHORIZED_ORIGIN_SET = new Set<string>(AUTHORIZED_DEMO_ORIGINS)

export function isAuthorizedDemoOrigin(value: string): boolean {
  try {
    return AUTHORIZED_ORIGIN_SET.has(new URL(value).origin)
  } catch {
    return false
  }
}
