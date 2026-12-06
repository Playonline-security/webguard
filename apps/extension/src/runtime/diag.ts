import { browser } from 'wxt/browser'

export interface DiagEntry {
  type: string
  ts: number
  [key: string]: unknown
}

const DIAG_KEY = 'wgDiag'
const MAX_DIAG = 500

export async function recordDiag(entry: DiagEntry): Promise<void> {
  try {
    const stored = await browser.storage.local.get(DIAG_KEY)
    const list = (stored[DIAG_KEY] ?? []) as DiagEntry[]
    list.push(entry)
    if (list.length > MAX_DIAG) list.splice(0, list.length - MAX_DIAG)
    await browser.storage.local.set({ [DIAG_KEY]: list })
  } catch {
    // El diagnóstico nunca debe interrumpir la navegación.
  }
}

export async function getDiag(): Promise<DiagEntry[]> {
  const stored = await browser.storage.local.get(DIAG_KEY)
  return (stored[DIAG_KEY] ?? []) as DiagEntry[]
}

export async function clearDiag(): Promise<void> {
  await browser.storage.local.set({ [DIAG_KEY]: [] })
}
