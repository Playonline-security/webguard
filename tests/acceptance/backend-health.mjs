export const ACCEPTANCE_DATABASE = 'webguard_acceptance'

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function waitForAcceptanceBackend(baseUrl, timeoutMs = 30000) {
  const started = Date.now()
  let lastError = 'sin respuesta'
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`${baseUrl}/api/health`)
      if (response.ok) {
        const body = await response.json()
        if (body.databaseName !== ACCEPTANCE_DATABASE) {
          throw new Error(
            `Backend incompatible en ${baseUrl}: usa "${body.databaseName}" y el entorno automatizado exige "${ACCEPTANCE_DATABASE}". Detén el backend manual antes de ejecutar pruebas.`
          )
        }
        return body
      }
      lastError = `HTTP ${response.status}`
    } catch (error) {
      if (String(error?.message).includes('Backend incompatible')) throw error
      lastError = String(error?.message ?? error)
    }
    await sleep(500)
  }
  throw new Error(`Backend no disponible en ${baseUrl}: ${lastError}`)
}
