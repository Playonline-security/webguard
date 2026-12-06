import { browser } from 'wxt/browser'
import { isAuthorizedDemoOrigin } from '@webguard/shared'
import {
  authHeaders,
  getLastSync,
  getLocalConfig,
  setApiOnline,
  setLastSync,
  fetchWithTimeout,
} from './config'
import { recordDiag } from './diag'
import type { EventPayload, PendingEvent } from './types'

// La cola tiene un límite para no crecer indefinidamente si la API
// permanece inaccesible.
const QUEUE_KEY = 'wgEventQueue'
const MAX_QUEUE = 500
const BATCH_SIZE = 50
const MAX_BACKOFF_MS = 300_000

// Evita que dos flush simultáneos envíen el mismo lote.
let syncing = false

export async function getQueue(): Promise<PendingEvent[]> {
  const stored = await browser.storage.local.get(QUEUE_KEY)
  return Array.isArray(stored[QUEUE_KEY])
    ? (stored[QUEUE_KEY] as PendingEvent[])
    : []
}

async function saveQueue(queue: PendingEvent[]): Promise<void> {
  await browser.storage.local.set({ [QUEUE_KEY]: queue })
}

// La revisión distingue actualizaciones del mismo evento de un duplicado.
function eventKey(payload: EventPayload): string {
  return `${payload.id}:${payload.revision}`
}

export async function enqueueEvent(
  payload: EventPayload,
  canEnqueue?: () => boolean
): Promise<void> {
  if (!isAuthorizedDemoOrigin(payload.reducedUrl)) {
    await recordDiag({
      type: 'event-not-authorized',
      ts: Date.now(),
      domain: payload.domain,
      url: payload.reducedUrl,
    })
    return
  }
  const queue = await getQueue()
  const key = eventKey(payload)
  if (queue.some((item) => eventKey(item.payload) === key)) return
  if (canEnqueue && !canEnqueue()) return
  queue.push({ payload, attempts: 0, nextAttemptAt: 0 })
  if (queue.length > MAX_QUEUE) {
    const removed = queue.splice(0, queue.length - MAX_QUEUE)
    await recordDiag({
      type: 'queue-overflow',
      ts: Date.now(),
      removed: removed.length,
    })
  }
  await saveQueue(queue)
  void flushQueue().then((summary) => {
    if (summary.skipped) setTimeout(() => void flushQueue(), 500)
  })
}

// El backoff se aplica solo a los eventos del lote fallido, sin retrasar
// los que todavía no se habían intentado.
async function markFailure(batch: PendingEvent[]): Promise<void> {
  const queue = await getQueue()
  const now = Date.now()
  const keys = new Set(batch.map((item) => eventKey(item.payload)))
  const next = queue.map((item) => {
    if (!keys.has(eventKey(item.payload))) return item
    const attempts = item.attempts + 1
    return {
      ...item,
      attempts,
      nextAttemptAt: now + Math.min(MAX_BACKOFF_MS, 5_000 * 2 ** attempts),
    }
  })
  await saveQueue(next)
}

export interface FlushSummary {
  sent: number
  rejected: number
  skipped: boolean
}

export async function flushQueue(force = false): Promise<FlushSummary> {
  if (syncing) return { sent: 0, rejected: 0, skipped: true }
  syncing = true
  try {
    const queue = await getQueue()
    const now = Date.now()
    const batch = queue
      .filter((item) => force || item.nextAttemptAt <= now)
      .slice(0, BATCH_SIZE)
    if (batch.length === 0) return { sent: 0, rejected: 0, skipped: false }
    const local = await getLocalConfig()
    try {
      const response = await fetchWithTimeout(
        `${local.apiBaseUrl}/api/events/sync`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            ...authHeaders(local),
          },
          body: JSON.stringify({
            events: batch.map((item) => item.payload),
          }),
        }
      )
      if (!response.ok) {
        // Un lote rechazado por validación no se reintenta: sus eventos
        // nunca podrán persistirse con el formato actual.
        if (response.status === 413 || response.status === 422) {
          const keys = new Set(batch.map((item) => eventKey(item.payload)))
          const remaining = queue.filter(
            (item) => !keys.has(eventKey(item.payload))
          )
          await saveQueue(remaining)
          await recordDiag({
            type: 'sync-batch-rejected',
            ts: Date.now(),
            status: response.status,
          })
          return { sent: 0, rejected: batch.length, skipped: false }
        }
        await markFailure(batch)
        await setApiOnline(false)
        return { sent: 0, rejected: 0, skipped: false }
      }
      const body = (await response.json()) as {
        summary?: { rejected?: number }
        results?: Array<{ status?: string; reason?: string; id?: string; revision?: number }>
      }
      const keys = new Set(batch.map((item) => eventKey(item.payload)))
      const remaining = queue.filter(
        (item) => !keys.has(eventKey(item.payload))
      )
      await saveQueue(remaining)
      await setApiOnline(true)
      await setLastSync(Date.now())
      // Si el backoff ya venció para otros eventos, se continúa sin esperar
      // al siguiente alarm.
      if (remaining.some((item) => item.nextAttemptAt <= Date.now())) {
        setTimeout(() => void flushQueue(), 250)
      }
      const rejected = body.summary?.rejected ?? 0
      if (rejected > 0) {
        await recordDiag({
          type: 'sync-items-rejected',
          ts: Date.now(),
          rejected,
          details: (body.results ?? []).filter((item) => item.status === 'rejected'),
        })
      }
      return { sent: batch.length - rejected, rejected, skipped: false }
    } catch (error) {
      await markFailure(batch)
      await setApiOnline(false)
      await recordDiag({
        type: 'sync-error',
        ts: Date.now(),
        message: String(error),
      })
      return { sent: 0, rejected: 0, skipped: false }
    }
  } finally {
    syncing = false
  }
}

export async function getQueueStatus(): Promise<{
  size: number
  lastSyncAt: number | null
}> {
  return { size: (await getQueue()).length, lastSyncAt: await getLastSync() }
}
