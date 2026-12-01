// src/app/api/settings/backup/restore/route.ts
//
// Functions: backupCiphertexts, batchInsert, POST, runRestore, firstBackupCiphertext,
// hashFileName, reencryptField, prowlarrPinFields, restoredApiPath

import { createHash } from "node:crypto"
import { eq } from "drizzle-orm"
import { NextResponse } from "next/server"
import { DEFAULT_API_PATHS } from "@/data/platform-types"
import { registryEntryFor } from "@/data/tracker-registry"
import { authenticate } from "@/lib/api-helpers"
import { verifyPassword } from "@/lib/auth"
import {
  type BackupPayload,
  decryptBackupPayload,
  type EncryptedBackupEnvelope,
  normalizeBackupHistory,
  validateBackupJson,
} from "@/lib/backup"
import { decrypt, deriveKey, reencrypt } from "@/lib/crypto"
import { remapAlertKey } from "@/lib/dashboard"
import { stripTrailingSlash } from "@/lib/data-transforms"
import { db } from "@/lib/db"
import { backfillRegistrySlugs } from "@/lib/db/backfill-registry-slug"
import {
  appCoverageGaps,
  appSettings,
  clientSnapshots,
  clientUptimeBuckets,
  dismissedAlerts,
  downloadClients,
  integrationTokens,
  notificationDeliveryState,
  notificationTargets,
  prowlarrIndexers,
  prowlarrInstances,
  tagGroupMembers,
  tagGroups,
  torrentDailyCheckpoints,
  trackerDailyCheckpoints,
  trackerOutages,
  trackerRoles,
  trackerSnapshots,
  trackers,
} from "@/lib/db/schema"
import { errMsg } from "@/lib/error-utils"
import { normalizeIntegrationIdentityMode } from "@/lib/integration-scopes"
import {
  BACKUP_PASSWORD_MAX,
  BACKUP_PASSWORD_MISMATCH_ERROR,
  BACKUP_RESTORE_MAX_BYTES,
  BACKUP_RESTORE_TOO_LARGE_ERROR,
  LOCKOUT_DURATION_DEFAULT,
  LOCKOUT_THRESHOLD_DEFAULT,
  PASSWORD_MAX,
  PASSWORD_MIN,
  POLL_INTERVAL_DEFAULT,
} from "@/lib/limits"
import { checkLockout, recordFailedAttempt, resetFailedAttempts } from "@/lib/lockout"
import { log } from "@/lib/logger"
import { NOTIFY_TOGGLE_KEYS } from "@/lib/notifications/types"
import { normalizeRecruitmentState, serializeRecruitmentState } from "@/lib/recruitment-state"
import { acquireRestoreLock, RestoreBusyError } from "@/lib/restore-lock"
import { ensureSchedulerRunning, stopScheduler } from "@/lib/scheduler"
import { backfillTrackerCheckpoints } from "@/lib/today"
import { UNLINKED_RESTORE_ERROR } from "@/lib/tracker-status"

const BATCH_SIZE = 500
// Room for the multipart boundaries, part headers and passwords around the file.
const MULTIPART_OVERHEAD_BYTES = 64 * 1024
const RESTORE_RUNNING_ERROR =
  "A restore or backup check is already running. Try again when it finishes."
const CONTENT_LENGTH_REQUIRED_ERROR =
  "Restore needs the upload's size (the Content-Length header). If a reverse proxy sits in front of the app, let it pass that header through."

// One restore or dry run at a time, since each holds the backup in memory several times over.
const g = globalThis as typeof globalThis & { __restoreRunning?: boolean }

type TxType = Parameters<typeof db.transaction>[0] extends (tx: infer T) => unknown ? T : never

function hashFileName(fileName: string): string {
  return createHash("sha256").update(fileName).digest("hex").substring(0, 16)
}

// A wrong backup password fails only the AES-GCM tag check, which can't tell it
// from a damaged ciphertext. Either way that password doesn't open the file.
function failedTagCheck(err: unknown): boolean {
  return err instanceof Error && /unable to authenticate data/.test(err.message)
}

async function batchInsert<T extends Record<string, unknown>>(
  tx: TxType,
  table: Parameters<TxType["insert"]>[0],
  rows: T[]
): Promise<void> {
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE)
    if (batch.length > 0) {
      await tx.insert(table).values(batch)
    }
  }
}

// Every non-empty encrypted value in the backup, in a stable order.
// The probe below takes the first, and the dry run
// counts how many of them the derived key can actually open.
function backupCiphertexts(payload: BackupPayload, authenticated: boolean): string[] {
  const settings = payload.settings
  const candidates: unknown[] = [
    ...payload.trackers.map((t) => (t as Record<string, unknown>).encryptedApiToken),
    // Nullable, and absent entirely from backups written before the vault
    // existed. The typeof/length filter at the bottom drops both cases.
    ...payload.trackers.map((t) => (t as Record<string, unknown>).encryptedCredentials),
    // A plain file restores no Mousehole token, so the preview leaves it out too.
    ...(authenticated
      ? payload.trackers.map((t) => (t as Record<string, unknown>).encryptedMouseholeToken)
      : []),
    ...payload.trackers.map((t) => (t as Record<string, unknown>).encryptedProfileCookie),
    ...payload.downloadClients.flatMap((c) => [
      (c as Record<string, unknown>).encryptedUsername,
      (c as Record<string, unknown>).encryptedPassword,
      (c as Record<string, unknown>).encryptedApiKey,
      (c as Record<string, unknown>).encryptedUrlPath,
    ]),
    ...(Array.isArray(payload.notificationTargets)
      ? payload.notificationTargets.map((n) => (n as Record<string, unknown>).encryptedConfig)
      : []),
    // Nullable and absent from older backups, like encryptedCredentials.
    ...(Array.isArray(payload.prowlarrInstances)
      ? payload.prowlarrInstances.map((p) => (p as Record<string, unknown>).encryptedApiKey)
      : []),
    settings.encryptedProxyPassword,
    settings.encryptedBackupPassword,
    settings.encryptedOeimgApiKey,
    settings.encryptedImgbbApiKey,
    settings.totpSecret,
  ]

  return candidates.filter((c): c is string => typeof c === "string" && c.length > 0)
}

// The first non-empty encrypted value, or null if the backup holds none.
// Used as a probe to prove a key actually opens this backup's ciphertext.
function firstBackupCiphertext(payload: BackupPayload, authenticated: boolean): string | null {
  return backupCiphertexts(payload, authenticated)[0] ?? null
}

/**
 * Zero every derived key still in memory. The normal path runs this in a
 * finally; the dry run returns before reaching that finally, so it calls this
 * itself. When the backup and current salts matched, both names point at one
 * buffer and it is zeroed once.
 */
function zeroDerivedKeys(backupKey: Buffer, currentKey: Buffer): void {
  if (backupKey.length > 0) backupKey.fill(0)
  if (currentKey !== backupKey && currentKey.length > 0) currentKey.fill(0)
}

// Attempt to decrypt a field with the backup key and re-encrypt with the current key.
// Returns the re-encrypted ciphertext, or "" if the field is empty or re-encryption fails.
function reencryptField(
  ciphertext: string,
  backupKey: Buffer,
  currentKey: Buffer,
  context: string
): string {
  if (!ciphertext) return ""
  try {
    return reencrypt(ciphertext, backupKey, currentKey)
  } catch (err) {
    log.warn(
      { error: errMsg(err), field: context },
      "Failed to re-encrypt field during restore, value will be cleared"
    )
    return ""
  }
}

// What a restore lost for one download client, or null when it came back whole.
// A stale backup key loses the credentials and the path together, and naming
// only the credentials would leave the client polling the bare host once re-enabled.
function clientRestoreError(credentialsCleared: boolean, urlPathCleared: boolean): string | null {
  if (credentialsCleared && urlPathCleared) {
    return "Credentials and URL path cleared during restore. Re-enter both and re-enable"
  }
  if (credentialsCleared) return "Credentials cleared during restore. Re-enter and re-enable"
  if (urlPathCleared) return "URL path cleared during restore. Re-enter it and re-enable"
  return null
}

// Gazelle, MAM and GGn build the request with new URL(apiPath, baseUrl), so
// anything but a path on the row's own site would send its token elsewhere.
function restoredApiPath(
  apiPath: string | undefined,
  baseUrl: string,
  platformType: string | undefined
): string | undefined {
  if (apiPath === undefined) return undefined
  try {
    if (apiPath.startsWith("/") && new URL(apiPath, baseUrl).origin === new URL(baseUrl).origin) {
      return apiPath
    }
  } catch {
    // security-audit-ignore: a path the URL parser refuses gets the platform default below.
  }
  return (platformType && DEFAULT_API_PATHS[platformType]) || "/"
}

// Instance ids are reassigned on restore. A pin whose instance is not in the
// backup goes back to hostname matching.
function prowlarrPinFields(fields: Record<string, unknown>, instanceIdMap: Map<number, number>) {
  const oldId = fields.prowlarrInstanceId
  const instanceId = typeof oldId === "number" ? (instanceIdMap.get(oldId) ?? null) : null
  const indexerId = fields.prowlarrIndexerId
  return {
    prowlarrInstanceId: instanceId,
    prowlarrIndexerId: instanceId !== null && typeof indexerId === "number" ? indexerId : null,
    prowlarrOptOut: fields.prowlarrOptOut === true,
  }
}

export async function POST(request: Request) {
  // Step 1: Authenticate. The proxy skips this route, so nothing may read the body first.
  const auth = await authenticate()
  if (auth instanceof NextResponse) return auth

  // Without a Content-Length, formData() would buffer the whole body before any size check.
  // When the header is there, Node's parser has already made sure it is a plain decimal.
  const declaredBytes = request.headers.get("content-length")
  if (declaredBytes === null) {
    return NextResponse.json({ error: CONTENT_LENGTH_REQUIRED_ERROR }, { status: 411 })
  }
  if (Number(declaredBytes) > BACKUP_RESTORE_MAX_BYTES + MULTIPART_OVERHEAD_BYTES) {
    return NextResponse.json({ error: BACKUP_RESTORE_TOO_LARGE_ERROR }, { status: 400 })
  }

  if (g.__restoreRunning) {
    return NextResponse.json({ error: RESTORE_RUNNING_ERROR }, { status: 409 })
  }
  g.__restoreRunning = true
  try {
    return await runRestore(request, auth)
  } finally {
    g.__restoreRunning = false
  }
}

async function runRestore(request: Request, auth: { encryptionKey: string }) {
  // Step 2: Parse multipart form data
  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 })
  }

  const file = formData.get("file")
  const masterPassword = formData.get("masterPassword")
  const backupPassword = formData.get("backupPassword")
  // Opt-in only: anything other than the exact string "true" performs a real restore,
  // so a malformed value can never silently turn a restore into a no-op.
  const dryRun = formData.get("dryRun") === "true"

  if (!(file instanceof Blob)) {
    return NextResponse.json({ error: "Backup file is required" }, { status: 400 })
  }

  if (file.size > BACKUP_RESTORE_MAX_BYTES) {
    return NextResponse.json({ error: BACKUP_RESTORE_TOO_LARGE_ERROR }, { status: 400 })
  }

  // Step 3: Verify master password is present before parsing the backup payload.
  if (
    !masterPassword ||
    typeof masterPassword !== "string" ||
    masterPassword.length < PASSWORD_MIN ||
    masterPassword.length > PASSWORD_MAX
  ) {
    return NextResponse.json(
      { error: "Master password is required to restore backups" },
      { status: 400 }
    )
  }

  // Step 4: Parse and validate backup JSON
  let text: string
  try {
    text = await (file as Blob).text()
  } catch {
    return NextResponse.json({ error: "Failed to read backup file" }, { status: 400 })
  }

  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return NextResponse.json({ error: "Invalid JSON in backup file" }, { status: 400 })
  }

  let payload: BackupPayload
  let isEncrypted = false
  try {
    const envelope = raw as Record<string, unknown>
    if (envelope.format === "tracker-tracker-encrypted-backup") {
      isEncrypted = true
      if (!backupPassword || typeof backupPassword !== "string" || backupPassword.length === 0) {
        return NextResponse.json(
          { error: "Backup password is required for encrypted backups" },
          { status: 400 }
        )
      }
      if (backupPassword.length > BACKUP_PASSWORD_MAX) {
        return NextResponse.json(
          { error: "Backup password must be 128 characters or fewer" },
          { status: 400 }
        )
      }

      const backupEnvelope = envelope as unknown as EncryptedBackupEnvelope
      if (!backupEnvelope.encryptionSalt || typeof backupEnvelope.encryptionSalt !== "string") {
        throw new Error("Missing or invalid encryptionSalt in backup envelope")
      }

      const decryptionKey = await deriveKey(backupPassword, backupEnvelope.encryptionSalt)
      payload = decryptBackupPayload(backupEnvelope, decryptionKey)
    } else {
      validateBackupJson(raw)
      payload = raw as BackupPayload
    }
  } catch (err) {
    log.error(
      { route: "POST /api/settings/backup/restore", error: String(err) },
      "backup file validation or decryption failed"
    )
    const mismatch = isEncrypted && failedTagCheck(err)
    return NextResponse.json(
      { error: mismatch ? BACKUP_PASSWORD_MISMATCH_ERROR : "Invalid or corrupted backup file" },
      { status: 400 }
    )
  }

  // v1 carries no delivery or checkpoint history. Keep that distinction for the
  // response and logs instead of presenting an empty v2 dataset as a faithful
  // restore of state the source never had.
  const history = normalizeBackupHistory(payload)

  // Step 5: Get current settings for ID
  const [currentSettings] = await db.select().from(appSettings).limit(1)
  if (!currentSettings) {
    return NextResponse.json({ error: "Not configured" }, { status: 400 })
  }

  const lockout = checkLockout(currentSettings)
  if (lockout) return lockout

  const isPasswordValid = await verifyPassword(currentSettings.passwordHash, masterPassword)
  if (!isPasswordValid) {
    await recordFailedAttempt(currentSettings.id, currentSettings)

    const fileName = file instanceof File ? file.name : "unknown"
    log.warn(
      {
        event: "restore_unauthorized",
        reason: "invalid_master_password",
        fileNameHash: hashFileName(fileName),
        encrypted: isEncrypted,
      },
      "Restore attempt with invalid master password"
    )

    return NextResponse.json({ error: "Invalid master password" }, { status: 401 })
  }

  await resetFailedAttempts(currentSettings.id)

  const fileName = file instanceof File ? file.name : "unknown"
  log.info(
    {
      event: "restore_starting",
      fileNameHash: hashFileName(fileName),
      fileSize: file.size,
      encrypted: isEncrypted,
    },
    "Restore operation authorized and starting"
  )

  // Step 6: Derive encryption keys for token re-encryption.
  // The backup's encryptionSalt may differ from the current instance's salt (after a
  // nuke and re-setup). We derive the backup key from masterPassword + backupSalt, and the
  // current key from masterPassword + currentSalt. Matching salts make the two keys identical.
  const backupSalt = payload.settings.encryptionSalt as string
  const currentSalt = currentSettings.encryptionSalt
  const sameSalt = backupSalt === currentSalt

  let backupKey: Buffer
  let currentKey: Buffer
  try {
    backupKey = await deriveKey(masterPassword, backupSalt)
    currentKey = sameSalt ? backupKey : await deriveKey(masterPassword, currentSalt)
  } catch (err) {
    log.error({ error: errMsg(err) }, "Backup restore aborted: encryption key derivation failed")
    return NextResponse.json(
      { error: "Failed to derive encryption keys. Restore cannot proceed safely." },
      { status: 500 }
    )
  }

  const canReencrypt = backupKey.length === 32

  // Matching salts prove the two keys are identical. They do not prove that key is the one
  // this backup's ciphertext was written with: POST /api/auth/change-password re-encrypts
  // every field under a new key while reusing the existing encryptionSalt. A backup taken
  // before such a change therefore carries a matching salt and old-key ciphertext, and
  // copying it through verbatim would fill the DB with credentials nothing can decrypt.
  // So probe one field first, and only pass ciphertext through once the key is proven.
  //
  // When the probe fails we fall through to reencryptField with backupKey === currentKey,
  // which re-checks each field individually: anything that still decrypts is preserved, and
  // only the dead fields are cleared and flagged. Do not "optimise" this probe away.
  let canPassThrough = sameSalt
  if (sameSalt) {
    const probe = firstBackupCiphertext(payload, isEncrypted)
    if (probe !== null) {
      try {
        decrypt(probe, backupKey)
      } catch {
        canPassThrough = false
        log.warn(
          { event: "restore_stale_ciphertext" },
          "Backup predates a master password change, so credentials that cannot be re-encrypted will be cleared"
        )
      }
    }
  }

  // Step 6b: Dry run. Report what a real restore would preserve, and stop.
  //
  // This must stay above stopScheduler(), the first side effect, so a dry run
  // touches nothing.
  if (dryRun) {
    const ciphertexts = backupCiphertexts(payload, isEncrypted)
    let recoverable = 0
    for (const ciphertext of ciphertexts) {
      try {
        decrypt(ciphertext, backupKey)
        recoverable++
      } catch {
        // security-audit-ignore: counted as at-risk below; a failure here is the answer, not an error.
      }
    }
    const body = {
      dryRun: true,
      sameSalt,
      canPassThrough,
      credentialsTotal: ciphertexts.length,
      credentialsRecoverable: recoverable,
      credentialsAtRisk: ciphertexts.length - recoverable,
    }
    // This return skips the finally that zeroes a real restore's keys. Leaving
    // them live until GC is the same exposure, just harder to see.
    zeroDerivedKeys(backupKey, currentKey)
    return NextResponse.json(body)
  }

  // Step 7: Stop schedulers (key is zeroed inside stopScheduler)
  stopScheduler()

  // Step 8: Execute restore in a transaction
  const currentSettingsId = currentSettings.id
  let tokensPreserved = 0
  let tokensCleared = 0
  let clientCredentialsCleared = 0
  let totpDisabledOnRestore = false
  let orphanedRecordsSkipped = 0
  let mouseholeCleared = 0
  // The rows each table handed to its insert, so orphans and malformed entries
  // the file held are not reported as restored.
  const restored = {
    trackers: 0,
    trackerSnapshots: 0,
    trackerRoles: 0,
    downloadClients: 0,
    tagGroups: 0,
    tagGroupMembers: 0,
    clientSnapshots: 0,
    clientUptimeBuckets: 0,
    appCoverageGaps: 0,
    trackerOutages: 0,
    dismissedAlerts: 0,
    notificationTargets: 0,
    notificationDeliveryState: 0,
    trackerDailyCheckpoints: 0,
    torrentDailyCheckpoints: 0,
    prowlarrInstances: 0,
  }

  try {
    await db.transaction(async (tx) => {
      // Serialize against every other app instance. Background cycles hold the
      // shared form; other restores hold the exclusive form. The lock is
      // transaction-scoped and released on commit or rollback.
      await acquireRestoreLock(tx)

      // Delete all existing data in FK-safe order (children before parents)
      // Integration tokens are intentionally not backed up; a restore grants no
      // previously issued token a second life.
      await tx.delete(integrationTokens)
      await tx.delete(dismissedAlerts)
      // app_liveness is intentionally absent here and from the backup payload:
      // it belongs to the running process, not to the data being restored. See
      // the exclusion comment in backup.ts.
      await tx.delete(appCoverageGaps)
      await tx.delete(clientUptimeBuckets)
      await tx.delete(clientSnapshots)
      await tx.delete(trackerSnapshots)
      await tx.delete(trackerRoles)
      await tx.delete(trackerDailyCheckpoints)
      await tx.delete(tagGroupMembers)
      await tx.delete(tagGroups)
      await tx.delete(notificationDeliveryState)
      await tx.delete(notificationTargets)
      await tx.delete(torrentDailyCheckpoints)
      await tx.delete(downloadClients)
      await tx.delete(prowlarrIndexers)
      await tx.delete(prowlarrInstances)
      await tx.delete(trackers)

      // Insert Prowlarr instances first: tracker rows reference their ids.
      // The API key follows the vault's null-or-ciphertext rule.
      const prowlarrIdMap = new Map<number, number>()
      for (const pi of Array.isArray(payload.prowlarrInstances) ? payload.prowlarrInstances : []) {
        const { id: oldId, ...fields } = pi as Record<string, unknown> & { id: number }
        const stored = (fields.encryptedApiKey as string | null | undefined) || null
        let apiKey: string | null
        if (canPassThrough) {
          apiKey = stored
        } else if (canReencrypt && stored) {
          apiKey =
            reencryptField(stored, backupKey, currentKey, `prowlarr '${fields.name}' apiKey`) ||
            null
        } else {
          apiKey = null
        }
        const keyCleared = stored !== null && apiKey === null
        const [inserted] = await tx
          .insert(prowlarrInstances)
          .values({
            name: fields.name as string,
            url: fields.url as string,
            encryptedApiKey: apiKey,
            // Anything but a boolean true restores the instance disabled.
            enabled: !keyCleared && fields.enabled === true,
            lastError: keyCleared ? "API key cleared during restore. Re-enter and re-enable" : null,
            createdAt: new Date(fields.createdAt as string),
            updatedAt: new Date(fields.updatedAt as string),
          })
          .returning({ id: prowlarrInstances.id })
        prowlarrIdMap.set(oldId, inserted.id)
        restored.prowlarrInstances++
      }

      // Insert trackers with token re-encryption
      const trackerIdMap = new Map<number, number>()
      const restoredAt = new Date()
      for (const t of payload.trackers) {
        const { id: oldId, ...fields } = t as Record<string, unknown> & { id: number }

        let apiToken: string
        if (canPassThrough) {
          // Same instance. Keep ciphertext as-is.
          apiToken = (fields.encryptedApiToken as string) || ""
        } else if (canReencrypt) {
          apiToken = reencryptField(
            fields.encryptedApiToken as string,
            backupKey,
            currentKey,
            `tracker '${fields.name}' apiToken`
          )
        } else {
          apiToken = ""
        }

        if (apiToken) tokensPreserved++
        else if (fields.encryptedApiToken) tokensCleared++

        // The credential vault. Every branch ends at ciphertext or null, never "":
        // reencryptField() returns "" on failure or empty input, and this column
        // holds only null or ciphertext. Backups predating the vault land on null.
        let credentials: string | null
        if (canPassThrough) {
          credentials = (fields.encryptedCredentials as string) || null
        } else if (canReencrypt) {
          credentials =
            reencryptField(
              (fields.encryptedCredentials as string | null | undefined) ?? "",
              backupKey,
              currentKey,
              `tracker '${fields.name}' credentials`
            ) || null
        } else {
          credentials = null
        }

        // The Mousehole API token, under the vault's null-or-ciphertext rule.
        let mouseholeToken: string | null
        if (canPassThrough) {
          mouseholeToken = (fields.encryptedMouseholeToken as string) || null
        } else if (canReencrypt) {
          mouseholeToken =
            reencryptField(
              (fields.encryptedMouseholeToken as string | null | undefined) ?? "",
              backupKey,
              currentKey,
              `tracker '${fields.name}' mouseholeToken`
            ) || null
        } else {
          mouseholeToken = null
        }

        if (!isEncrypted && (fields.mouseholeUrl || fields.encryptedMouseholeToken)) {
          mouseholeCleared++
        }

        // The token is sent wherever these three point, so a slug the registry
        // knows takes them from its entry and never from the file.
        const entry = registryEntryFor({
          registrySlug: (fields.registrySlug as string | null) ?? null,
        })
        // Backups predate the write-time strip and carry whatever was stored
        // then, so a restore is a write path like any other.
        const fileBaseUrl = stripTrailingSlash((fields.baseUrl as string).trim())
        const endpoint = entry
          ? { baseUrl: entry.url, apiPath: entry.apiPath, platformType: entry.platform }
          : {
              baseUrl: fileBaseUrl,
              apiPath: restoredApiPath(
                fields.apiPath as string | undefined,
                fileBaseUrl,
                fields.platformType as string | undefined
              ),
              platformType: fields.platformType as string | undefined,
            }
        // The profile-reading session cookie, same null-or-ciphertext rule.
        let profileCookie: string | null
        if (canPassThrough) {
          profileCookie = (fields.encryptedProfileCookie as string) || null
        } else if (canReencrypt) {
          profileCookie =
            reencryptField(
              (fields.encryptedProfileCookie as string | null | undefined) ?? "",
              backupKey,
              currentKey,
              `tracker '${fields.name}' profileCookie`
            ) || null
        } else {
          profileCookie = null
        }

        // The export selects the whole tracker row minus five runtime fields, so
        // a column missing from this list travels in the file and never comes
        // back. restore-route.test.ts derives the required set from the schema.
        const [inserted] = await tx
          .insert(trackers)
          .values({
            name: fields.name as string,
            ...endpoint,
            // Absent from backups taken before the column existed, and dropped
            // when the registry does not know it. The backfill after the commit
            // matches both by host.
            registrySlug: entry?.slug ?? null,
            // Until that backfill links it, the row stays paused and says why.
            ...(entry
              ? {}
              : {
                  pausedAt: restoredAt,
                  lastError: UNLINKED_RESTORE_ERROR,
                  lastErrorAt: restoredAt,
                }),
            encryptedApiToken: apiToken,
            encryptedCredentials: credentials,
            isActive: fields.isActive as boolean,
            // The only record that the user paused this tracker: pollAllTrackers
            // drops it through getPauseState, and pruneOldSnapshots spares its
            // history. Dropped, a restore silently resumes and then prunes.
            userPausedAt: fields.userPausedAt ? new Date(fields.userPausedAt as string) : null,
            color: (fields.color as string | null) ?? null,
            qbtTag: (fields.qbtTag as string | null) ?? null,
            remoteUserId: (fields.remoteUserId as number | null) ?? null,
            platformMeta: (fields.platformMeta as string | null) ?? null,
            // A plain file can be edited, and no registry vouches for a Mousehole
            // address, so only an authenticated file may pair it with the token.
            mouseholeUrl: isEncrypted ? ((fields.mouseholeUrl as string | null) ?? null) : null,
            encryptedMouseholeToken: isEncrypted ? mouseholeToken : null,
            profileReadingEnabled: Boolean(fields.profileReadingEnabled),
            encryptedProfileCookie: profileCookie,
            avatarData: (fields.avatarData as string | null) ?? null,
            avatarMimeType: (fields.avatarMimeType as string | null) ?? null,
            avatarCachedAt: fields.avatarCachedAt
              ? new Date(fields.avatarCachedAt as string)
              : null,
            avatarRemoteUrl: (fields.avatarRemoteUrl as string | null) ?? null,
            useProxy: fields.useProxy as boolean,
            countCrossSeedUnsatisfied: (fields.countCrossSeedUnsatisfied as boolean) ?? false,
            hideUnreadBadges: (fields.hideUnreadBadges as boolean) ?? false,
            isFavorite: (fields.isFavorite as boolean) ?? false,
            sortOrder: (fields.sortOrder as number | null) ?? null,
            joinedAt: (fields.joinedAt as string | null) ?? null,
            lastAccessAt: (fields.lastAccessAt as string | null) ?? null,
            lastAccessSource:
              fields.lastAccessSource === "detected" || fields.lastAccessSource === "manual"
                ? fields.lastAccessSource
                : null,
            lastAccessField: (fields.lastAccessField as string | null) ?? null,
            lastAccessUpdatedAt: fields.lastAccessUpdatedAt
              ? new Date(fields.lastAccessUpdatedAt as string)
              : null,
            profileUrl: (fields.profileUrl as string | null) ?? null,
            ...prowlarrPinFields(fields, prowlarrIdMap),
            createdAt: new Date(fields.createdAt as string),
            updatedAt: new Date(fields.updatedAt as string),
          })
          .returning({ id: trackers.id })
        trackerIdMap.set(oldId, inserted.id)
        restored.trackers++
      }

      // Insert downloadClients with credential re-encryption
      const clientIdMap = new Map<number, number>()
      for (const c of payload.downloadClients) {
        const { id: oldId, ...fields } = c as Record<string, unknown> & { id: number }

        // Backups written before API-key auth existed have no authMethod and
        // could only ever have held a username/password pair.
        const clientAuthMethod =
          (fields.authMethod as string | undefined) === "apikey" ? "apikey" : "password"

        let encUsername: string
        let encPassword: string
        let encApiKey: string
        let encUrlPath: string
        if (canPassThrough) {
          encUsername = (fields.encryptedUsername as string) || ""
          encPassword = (fields.encryptedPassword as string) || ""
          encApiKey = (fields.encryptedApiKey as string) || ""
          encUrlPath = (fields.encryptedUrlPath as string) || ""
        } else if (canReencrypt) {
          encUsername = reencryptField(
            fields.encryptedUsername as string,
            backupKey,
            currentKey,
            `downloadClient '${fields.name}' username`
          )
          encPassword = reencryptField(
            fields.encryptedPassword as string,
            backupKey,
            currentKey,
            `downloadClient '${fields.name}' password`
          )
          encApiKey = fields.encryptedApiKey
            ? reencryptField(
                fields.encryptedApiKey as string,
                backupKey,
                currentKey,
                `downloadClient '${fields.name}' apiKey`
              )
            : ""
          encUrlPath = fields.encryptedUrlPath
            ? reencryptField(
                fields.encryptedUrlPath as string,
                backupKey,
                currentKey,
                `downloadClient '${fields.name}' urlPath`
              )
            : ""
        } else {
          encUsername = ""
          encPassword = ""
          encApiKey = ""
          encUrlPath = ""
        }

        // Only the columns the client's own mode reads decide whether it came
        // back usable. A password client legitimately has no API key.
        const credentialsCleared =
          clientAuthMethod === "apikey" ? !encApiKey : !encUsername || !encPassword
        // A path lost in re-encryption would leave the client polling the bare
        // host. It is disabled like a cleared credential, but keeps its mode.
        const urlPathCleared = Boolean(fields.encryptedUrlPath) && !encUrlPath
        const disabledOnRestore = credentialsCleared || urlPathCleared
        const [inserted] = await tx
          .insert(downloadClients)
          .values({
            name: fields.name as string,
            type: fields.type as string,
            enabled: disabledOnRestore ? false : (fields.enabled as boolean),
            host: fields.host as string,
            port: fields.port as number,
            useSsl: fields.useSsl as boolean,
            // A cleared key would otherwise leave the client sending an empty
            // Bearer header forever, so fall back to the mode the "re-enter
            // and re-enable" message below actually tells the user to fix.
            authMethod: credentialsCleared ? "password" : clientAuthMethod,
            encryptedUsername: encUsername,
            encryptedPassword: encPassword,
            encryptedApiKey: encApiKey,
            encryptedUrlPath: encUrlPath,
            pollIntervalSeconds: fields.pollIntervalSeconds as number,
            isDefault: fields.isDefault as boolean,
            crossSeedTags: Array.isArray(fields.crossSeedTags)
              ? (fields.crossSeedTags as string[])
              : (() => {
                  try {
                    return JSON.parse(fields.crossSeedTags as string) as string[]
                  } catch {
                    log.warn(
                      { client: fields.name },
                      "Malformed crossSeedTags in backup, defaulting to empty"
                    )
                    return []
                  }
                })(),
            lastError: clientRestoreError(credentialsCleared, urlPathCleared),
            createdAt: new Date(fields.createdAt as string),
            updatedAt: new Date(fields.updatedAt as string),
          })
          .returning({ id: downloadClients.id })
        clientIdMap.set(oldId, inserted.id)
        restored.downloadClients++
        if (disabledOnRestore) clientCredentialsCleared++
      }

      // Insert tagGroups
      const tagGroupIdMap = new Map<number, number>()
      for (const g of payload.tagGroups) {
        const { id: oldId, ...fields } = g as Record<string, unknown> & { id: number }
        const [inserted] = await tx
          .insert(tagGroups)
          .values({
            name: fields.name as string,
            emoji: (fields.emoji as string | null) ?? null,
            chartType: (fields.chartType as string) ?? "bar",
            description: (fields.description as string | null) ?? null,
            sortOrder: (fields.sortOrder as number) ?? 0,
            countUnmatched: (fields.countUnmatched as boolean) ?? false,
            createdAt: new Date(fields.createdAt as string),
            updatedAt: new Date(fields.updatedAt as string),
          })
          .returning({ id: tagGroups.id })
        tagGroupIdMap.set(oldId, inserted.id)
        restored.tagGroups++
      }

      // Batch insert trackerSnapshots (remap trackerId)
      const snapshotRows: Record<string, unknown>[] = []
      for (const s of payload.trackerSnapshots) {
        const fields = s as Record<string, unknown>
        const newTrackerId = trackerIdMap.get(fields.trackerId as number)
        if (!newTrackerId) {
          orphanedRecordsSkipped++
          continue
        }
        snapshotRows.push({
          trackerId: newTrackerId,
          polledAt: new Date(fields.polledAt as string),
          uploadedBytes: BigInt(fields.uploadedBytes as string),
          downloadedBytes: BigInt(fields.downloadedBytes as string),
          ratio: (fields.ratio as number | null) ?? null,
          bufferBytes: fields.bufferBytes ? BigInt(fields.bufferBytes as string) : null,
          seedingCount: (fields.seedingCount as number | null) ?? null,
          leechingCount: (fields.leechingCount as number | null) ?? null,
          seedbonus: (fields.seedbonus as number | null) ?? null,
          hitAndRuns: (fields.hitAndRuns as number | null) ?? null,
          requiredRatio: (fields.requiredRatio as number | null) ?? null,
          warned: (fields.warned as boolean | null) ?? null,
          freeleechTokens: (fields.freeleechTokens as number | null) ?? null,
          shareScore: (fields.shareScore as number | null) ?? null,
          username: (fields.username as string | null) ?? null,
          group: (fields.group as string | null) ?? null,
          // Same whole-row export as the trackers insert above. Dropped, every
          // restored snapshot loses the Manual badge PollLog keys on.
          isManual: (fields.isManual as boolean) ?? false,
        })
      }
      await batchInsert(tx, trackerSnapshots, snapshotRows)
      restored.trackerSnapshots = snapshotRows.length

      // Batch insert trackerOutages (remap trackerId). Must follow the tracker
      // insert above so the FK resolves; rows whose tracker did not survive the
      // restore are dropped as orphans, exactly like snapshots. These explain
      // the snapshots just written, because dropping them would restore the flat
      // stretches with no reason attached.
      if (Array.isArray(payload.trackerOutages) && payload.trackerOutages.length > 0) {
        const outageRows: Record<string, unknown>[] = []
        for (const o of payload.trackerOutages) {
          const fields = o as Record<string, unknown>
          const newTrackerId = trackerIdMap.get(fields.trackerId as number)
          if (!newTrackerId) {
            orphanedRecordsSkipped++
            continue
          }
          if (typeof fields.startedAt !== "string" || typeof fields.endedAt !== "string") continue
          outageRows.push({
            trackerId: newTrackerId,
            startedAt: new Date(fields.startedAt),
            endedAt: new Date(fields.endedAt),
            reason: typeof fields.reason === "string" ? fields.reason : "poll",
          })
        }
        await batchInsert(tx, trackerOutages, outageRows)
        restored.trackerOutages = outageRows.length
      }

      // Insert trackerRoles (remap trackerId)
      for (const r of payload.trackerRoles) {
        const fields = r as Record<string, unknown>
        const newTrackerId = trackerIdMap.get(fields.trackerId as number)
        if (!newTrackerId) {
          orphanedRecordsSkipped++
          continue
        }
        await tx.insert(trackerRoles).values({
          trackerId: newTrackerId,
          roleName: fields.roleName as string,
          achievedAt: new Date(fields.achievedAt as string),
          notes: (fields.notes as string | null) ?? null,
        })
        restored.trackerRoles++
      }

      // Insert tagGroupMembers (remap groupId)
      for (const m of payload.tagGroupMembers) {
        const fields = m as Record<string, unknown>
        const newGroupId = tagGroupIdMap.get(fields.groupId as number)
        if (!newGroupId) {
          orphanedRecordsSkipped++
          continue
        }
        await tx.insert(tagGroupMembers).values({
          groupId: newGroupId,
          tag: fields.tag as string,
          label: fields.label as string,
          color: (fields.color as string | null) ?? null,
          sortOrder: (fields.sortOrder as number) ?? 0,
        })
        restored.tagGroupMembers++
      }

      // Batch insert clientSnapshots (remap clientId)
      const clientSnapshotRows: Record<string, unknown>[] = []
      for (const cs of payload.clientSnapshots) {
        const fields = cs as Record<string, unknown>
        const newClientId = clientIdMap.get(fields.clientId as number)
        if (!newClientId) {
          orphanedRecordsSkipped++
          continue
        }
        clientSnapshotRows.push({
          clientId: newClientId,
          polledAt: new Date(fields.polledAt as string),
          totalSeedingCount: (fields.totalSeedingCount as number | null) ?? null,
          totalLeechingCount: (fields.totalLeechingCount as number | null) ?? null,
          uploadSpeedBytes: fields.uploadSpeedBytes
            ? BigInt(fields.uploadSpeedBytes as string)
            : null,
          downloadSpeedBytes: fields.downloadSpeedBytes
            ? BigInt(fields.downloadSpeedBytes as string)
            : null,
          tagStats: (fields.tagStats as string | null) ?? null,
        })
      }
      await batchInsert(tx, clientSnapshots, clientSnapshotRows)
      restored.clientSnapshots = clientSnapshotRows.length

      // Batch insert clientUptimeBuckets (remap clientId, optional for older backups)
      if (Array.isArray(payload.clientUptimeBuckets) && payload.clientUptimeBuckets.length > 0) {
        const uptimeRows: { clientId: number; bucketTs: Date; ok: number; fail: number }[] = []
        for (const ub of payload.clientUptimeBuckets) {
          const fields = ub as Record<string, unknown>
          const newClientId = clientIdMap.get(fields.clientId as number)
          if (!newClientId) {
            orphanedRecordsSkipped++
            continue
          }
          uptimeRows.push({
            clientId: newClientId,
            bucketTs: new Date(fields.bucketTs as string),
            ok: (fields.ok as number) ?? 0,
            fail: (fields.fail as number) ?? 0,
          })
        }
        for (let i = 0; i < uptimeRows.length; i += BATCH_SIZE) {
          const batch = uptimeRows.slice(i, i + BATCH_SIZE)
          if (batch.length > 0) {
            await tx.insert(clientUptimeBuckets).values(batch).onConflictDoNothing()
          }
        }
        restored.clientUptimeBuckets = uptimeRows.length
      }

      // Batch insert appCoverageGaps (optional, absent in older backups).
      // No id remap: these are app-global, not keyed to any client or tracker.
      if (Array.isArray(payload.appCoverageGaps) && payload.appCoverageGaps.length > 0) {
        const gapRows: { startedAt: Date; endedAt: Date; reason: string }[] = []
        for (const cg of payload.appCoverageGaps) {
          const fields = cg as Record<string, unknown>
          if (typeof fields.startedAt !== "string" || typeof fields.endedAt !== "string") continue
          gapRows.push({
            startedAt: new Date(fields.startedAt),
            endedAt: new Date(fields.endedAt),
            reason: typeof fields.reason === "string" ? fields.reason : "unclean",
          })
        }
        await batchInsert(tx, appCoverageGaps, gapRows)
        restored.appCoverageGaps = gapRows.length
      }

      // Insert dismissedAlerts (optional, absent in older backups). A key naming a
      // tracker or client moves to its new id, or is skipped when that row is gone.
      if (Array.isArray(payload.dismissedAlerts) && payload.dismissedAlerts.length > 0) {
        const alertRows: { alertKey: string; alertType: string; dismissedAt: Date }[] = []
        for (const a of payload.dismissedAlerts) {
          // A malformed entry is skipped, as one with a bad key type is.
          if (a === null || typeof a !== "object") continue
          const fields = a as Record<string, unknown>
          if (typeof fields.alertKey !== "string" || typeof fields.alertType !== "string") continue
          const alertKey = remapAlertKey(fields.alertKey, fields.alertType, {
            tracker: trackerIdMap,
            client: clientIdMap,
          })
          if (alertKey === null) {
            orphanedRecordsSkipped++
            continue
          }
          // A missing or unparseable dismissedAt dates from now. The insert would
          // throw on an invalid Date and fail the whole restore.
          const parsed = fields.dismissedAt ? new Date(fields.dismissedAt as string) : null
          alertRows.push({
            alertKey,
            alertType: fields.alertType,
            dismissedAt: parsed && !Number.isNaN(parsed.getTime()) ? parsed : new Date(),
          })
        }
        for (let i = 0; i < alertRows.length; i += BATCH_SIZE) {
          const batch = alertRows.slice(i, i + BATCH_SIZE)
          if (batch.length > 0) {
            await tx.insert(dismissedAlerts).values(batch).onConflictDoNothing()
          }
        }
        restored.dismissedAlerts = alertRows.length
      }

      // Insert notificationTargets with config re-encryption (optional, absent in older backups)
      const notificationTargetIdMap = new Map<number, number>()
      if (Array.isArray(payload.notificationTargets) && payload.notificationTargets.length > 0) {
        for (const nt of payload.notificationTargets) {
          const { id: oldTargetId, ...fields } = nt as Record<string, unknown> & { id: number }

          let encryptedConfig: string
          if (canPassThrough) {
            encryptedConfig = (fields.encryptedConfig as string) || ""
          } else if (canReencrypt) {
            encryptedConfig = reencryptField(
              fields.encryptedConfig as string,
              backupKey,
              currentKey,
              `notificationTarget '${fields.name}' config`
            )
          } else {
            encryptedConfig = ""
          }

          const configCleared = !encryptedConfig
          // Derived from NOTIFY_TOGGLE_KEYS, which a test pins to the schema, so a new
          // toggle column restores with no edit here.
          const toggles = Object.fromEntries(
            NOTIFY_TOGGLE_KEYS.map((key) => [key, (fields[key] as boolean) ?? false])
          ) as Record<(typeof NOTIFY_TOGGLE_KEYS)[number], boolean>

          // Scope holds source tracker ids. Restoring the array verbatim would
          // point the target at unrelated trackers after id remapping. v2
          // validation has already proved every entry exists; v1 keeps the
          // historical best-effort drop for stale ids.
          const sourceScope = Array.isArray(fields.scope) ? (fields.scope as number[]) : null
          const restoredScope = sourceScope
            ? sourceScope
                .map((oldTrackerId) => trackerIdMap.get(oldTrackerId))
                .filter((id): id is number => id !== undefined)
            : null

          const [insertedTarget] = await tx
            .insert(notificationTargets)
            .values({
              name: fields.name as string,
              type: fields.type as string,
              enabled: configCleared ? false : (fields.enabled as boolean),
              encryptedConfig,
              ...toggles,
              thresholds: (fields.thresholds as Record<string, unknown> | null) ?? null,
              includeTrackerName: (fields.includeTrackerName as boolean) ?? true,
              scope: restoredScope,
              lastDeliveryError: configCleared
                ? "Config cleared during restore. Re-enter and re-enable"
                : null,
              createdAt: new Date(fields.createdAt as string),
              updatedAt: new Date(fields.updatedAt as string),
            })
            .returning({ id: notificationTargets.id })
          notificationTargetIdMap.set(oldTargetId, insertedTarget.id)
          restored.notificationTargets++
        }
      }

      // Notification delivery state (v2). Durable cooldown history, not an
      // in-flight lease: lastNotifiedAt and snoozedUntil are restored as they
      // were. Rows whose target/tracker did not survive are counted, matching
      // the historical child-row behavior; v2 validation rejects those before
      // the transaction.
      if (history.notificationDeliveryState && history.notificationDeliveryState.length > 0) {
        const deliveryRows: Record<string, unknown>[] = []
        for (const state of history.notificationDeliveryState) {
          const fields = state as Record<string, unknown>
          const newTargetId = notificationTargetIdMap.get(fields.targetId as number)
          const oldTrackerId =
            fields.trackerId === null || fields.trackerId === undefined
              ? null
              : (fields.trackerId as number)
          const newTrackerId = oldTrackerId === null ? null : trackerIdMap.get(oldTrackerId)
          if (!newTargetId || (oldTrackerId !== null && newTrackerId === undefined)) {
            orphanedRecordsSkipped++
            continue
          }
          deliveryRows.push({
            targetId: newTargetId,
            trackerId: newTrackerId ?? null,
            eventType: fields.eventType as string,
            lastNotifiedAt: new Date(fields.lastNotifiedAt as string),
            snoozedUntil: fields.snoozedUntil ? new Date(fields.snoozedUntil as string) : null,
          })
        }
        await batchInsert(tx, notificationDeliveryState, deliveryRows)
        restored.notificationDeliveryState = deliveryRows.length
      }

      // Tracker daily checkpoints (v2). checkpointDate is a PostgreSQL date and
      // stays a YYYY-MM-DD string; the byte totals round-trip as BigInt.
      if (history.trackerDailyCheckpoints && history.trackerDailyCheckpoints.length > 0) {
        const checkpointRows: Record<string, unknown>[] = []
        for (const checkpoint of history.trackerDailyCheckpoints) {
          const fields = checkpoint as Record<string, unknown>
          const newTrackerId = trackerIdMap.get(fields.trackerId as number)
          if (!newTrackerId) {
            orphanedRecordsSkipped++
            continue
          }
          checkpointRows.push({
            trackerId: newTrackerId,
            checkpointDate: fields.checkpointDate as string,
            uploadedBytesEnd: BigInt(fields.uploadedBytesEnd as string),
            downloadedBytesEnd: BigInt(fields.downloadedBytesEnd as string),
            bufferBytesEnd: fields.bufferBytesEnd ? BigInt(fields.bufferBytesEnd as string) : null,
            ratioEnd: (fields.ratioEnd as number | null) ?? null,
            seedbonusEnd: (fields.seedbonusEnd as number | null) ?? null,
            snapshotCount: (fields.snapshotCount as number) ?? 0,
          })
        }
        await batchInsert(tx, trackerDailyCheckpoints, checkpointRows)
        restored.trackerDailyCheckpoints = checkpointRows.length
      }

      // Torrent daily checkpoints (v2). Keyed by the remapped client id and the
      // torrent hash; the checkpoint date is the day's start baseline.
      if (history.torrentDailyCheckpoints && history.torrentDailyCheckpoints.length > 0) {
        const checkpointRows: Record<string, unknown>[] = []
        for (const checkpoint of history.torrentDailyCheckpoints) {
          const fields = checkpoint as Record<string, unknown>
          const newClientId = clientIdMap.get(fields.clientId as number)
          if (!newClientId) {
            orphanedRecordsSkipped++
            continue
          }
          checkpointRows.push({
            clientId: newClientId,
            hash: fields.hash as string,
            name: fields.name as string,
            checkpointDate: fields.checkpointDate as string,
            uploadedStart: BigInt(fields.uploadedStart as string),
            downloadedStart: BigInt(fields.downloadedStart as string),
          })
        }
        await batchInsert(tx, torrentDailyCheckpoints, checkpointRows)
        restored.torrentDailyCheckpoints = checkpointRows.length
      }

      // Re-encrypt proxy password if possible
      let proxyPassword: string | null = null
      if (payload.settings.encryptedProxyPassword) {
        if (canPassThrough) {
          proxyPassword = payload.settings.encryptedProxyPassword as string
        } else if (canReencrypt) {
          const result = reencryptField(
            payload.settings.encryptedProxyPassword as string,
            backupKey,
            currentKey,
            "settings proxyPassword"
          )
          proxyPassword = result || null
        }
      }

      // Re-encrypt backup password if possible
      let backupPasswordEncrypted: string | null = null
      if (payload.settings.encryptedBackupPassword) {
        if (canPassThrough) {
          backupPasswordEncrypted = payload.settings.encryptedBackupPassword as string
        } else if (canReencrypt) {
          const result = reencryptField(
            payload.settings.encryptedBackupPassword as string,
            backupKey,
            currentKey,
            "settings backupPassword"
          )
          backupPasswordEncrypted = result || null
        }
      }

      // Re-encrypt image hosting API keys if possible. A backup's PTPImg key
      // (that host is gone) is not read.
      let encryptedOeimgApiKey: string | null = null
      if (payload.settings.encryptedOeimgApiKey) {
        if (canPassThrough) {
          encryptedOeimgApiKey = payload.settings.encryptedOeimgApiKey as string
        } else if (canReencrypt) {
          encryptedOeimgApiKey =
            reencryptField(
              payload.settings.encryptedOeimgApiKey as string,
              backupKey,
              currentKey,
              "settings oeimgApiKey"
            ) || null
        }
      }

      let encryptedImgbbApiKey: string | null = null
      if (payload.settings.encryptedImgbbApiKey) {
        if (canPassThrough) {
          encryptedImgbbApiKey = payload.settings.encryptedImgbbApiKey as string
        } else if (canReencrypt) {
          encryptedImgbbApiKey =
            reencryptField(
              payload.settings.encryptedImgbbApiKey as string,
              backupKey,
              currentKey,
              "settings imgbbApiKey"
            ) || null
        }
      }

      // Re-encrypt TOTP secret if possible
      let totpSecret: string | null = null
      let totpBackupCodes: string | null = null
      if (payload.settings.totpSecret) {
        if (canPassThrough) {
          totpSecret = payload.settings.totpSecret as string
          totpBackupCodes = (payload.settings.totpBackupCodes as string | null) ?? null
        } else if (canReencrypt) {
          const reencryptedSecret = reencryptField(
            payload.settings.totpSecret as string,
            backupKey,
            currentKey,
            "settings totpSecret"
          )
          if (reencryptedSecret) {
            totpSecret = reencryptedSecret
            totpBackupCodes = payload.settings.totpBackupCodes
              ? reencryptField(
                  payload.settings.totpBackupCodes as string,
                  backupKey,
                  currentKey,
                  "settings totpBackupCodes"
                ) || null
              : null
          } else {
            totpDisabledOnRestore = true
          }
        } else {
          totpDisabledOnRestore = true
        }
      }

      // Detect TOTP being silently wiped: live instance has TOTP but backup predates it
      if (currentSettings.totpSecret && !totpSecret) {
        totpDisabledOnRestore = true
      }

      // Update appSettings in place. Never delete + re-insert.
      const rawDigestTargetIds = payload.settings.digestTargetIds as string | null
      let restoredDigestTargetIds: string | null = null
      if (rawDigestTargetIds) {
        try {
          const parsed = JSON.parse(rawDigestTargetIds) as unknown
          if (Array.isArray(parsed)) {
            const mapped = parsed
              .map((id) => (typeof id === "number" ? notificationTargetIdMap.get(id) : undefined))
              .filter((id): id is number => id !== undefined)
            restoredDigestTargetIds = mapped.length > 0 ? JSON.stringify(mapped) : null
          }
        } catch (err) {
          log.warn(
            { event: "restore_digest_targets_invalid", error: errMsg(err) },
            "Discarding invalid digest target selection"
          )
          restoredDigestTargetIds = null
        }
      }

      let restoredDigestState: string | null = null
      if (payload.settings.digestState) {
        try {
          const parsed = JSON.parse(payload.settings.digestState as string) as Record<
            string,
            unknown
          >
          const mapped: Record<string, unknown> = {}
          for (const [oldId, value] of Object.entries(parsed)) {
            const newId = notificationTargetIdMap.get(Number(oldId))
            if (newId !== undefined) mapped[String(newId)] = value
          }
          restoredDigestState = Object.keys(mapped).length > 0 ? JSON.stringify(mapped) : null
        } catch (err) {
          log.warn(
            { event: "restore_digest_state_invalid", error: errMsg(err) },
            "Discarding invalid digest state"
          )
          restoredDigestState = null
        }
      }

      let restoredRankGoals: string | null = null
      if (payload.settings.rankGoals) {
        try {
          const parsed = JSON.parse(payload.settings.rankGoals as string) as Record<
            string,
            { targetRank?: unknown }
          >
          const mapped: Record<string, { targetRank: string }> = {}
          for (const [oldTrackerId, goal] of Object.entries(parsed)) {
            const newTrackerId = trackerIdMap.get(Number(oldTrackerId))
            if (newTrackerId === undefined) continue
            if (
              goal &&
              typeof goal === "object" &&
              typeof goal.targetRank === "string" &&
              goal.targetRank.trim()
            ) {
              mapped[String(newTrackerId)] = { targetRank: goal.targetRank.trim() }
            }
          }
          restoredRankGoals = Object.keys(mapped).length > 0 ? JSON.stringify(mapped) : null
        } catch (err) {
          log.warn(
            { event: "restore_rank_goals_invalid", error: errMsg(err) },
            "Discarding invalid rank goals"
          )
          restoredRankGoals = null
        }
      }

      await tx
        .update(appSettings)
        .set({
          username: (payload.settings.username as string | null) ?? null,
          storeUsernames: payload.settings.storeUsernames as boolean,
          totpSecret,
          totpBackupCodes,
          sessionTimeoutMinutes: (payload.settings.sessionTimeoutMinutes as number | null) ?? null,
          lockoutEnabled: (payload.settings.lockoutEnabled as boolean) ?? true,
          lockoutThreshold:
            (payload.settings.lockoutThreshold as number) ?? LOCKOUT_THRESHOLD_DEFAULT,
          lockoutDurationMinutes:
            (payload.settings.lockoutDurationMinutes as number) ?? LOCKOUT_DURATION_DEFAULT,
          failedLoginAttempts: 0,
          lockedUntil: null,
          snapshotRetentionDays: (payload.settings.snapshotRetentionDays as number | null) ?? null,
          // Carried over so a restore does not re-ask a question the backup already
          // answers. Without it, restoring onto a fresh install prompts again and the
          // answer overwrites the retention policy that was just restored. Backups
          // predating this column restore as null, which correctly means "ask".
          retentionPromptedAt: payload.settings.retentionPromptedAt
            ? new Date(payload.settings.retentionPromptedAt as string)
            : null,
          trackerPollIntervalMinutes:
            (payload.settings.trackerPollIntervalMinutes as number) ?? POLL_INTERVAL_DEFAULT,
          proxyEnabled: payload.settings.proxyEnabled as boolean,
          proxyType: payload.settings.proxyType as string,
          proxyHost: (payload.settings.proxyHost as string | null) ?? null,
          proxyPort: (payload.settings.proxyPort as number | null) ?? null,
          proxyUsername: (payload.settings.proxyUsername as string | null) ?? null,
          encryptedProxyPassword: proxyPassword,
          qbitmanageEnabled: payload.settings.qbitmanageEnabled as boolean,
          qbitmanageTags: (payload.settings.qbitmanageTags as string | null) ?? null,
          backupScheduleEnabled: payload.settings.backupScheduleEnabled as boolean,
          backupScheduleFrequency: payload.settings.backupScheduleFrequency as string,
          backupRetentionCount: payload.settings.backupRetentionCount as number,
          backupEncryptionEnabled: payload.settings.backupEncryptionEnabled as boolean,
          encryptedBackupPassword: backupPasswordEncrypted,
          backupStoragePath: (payload.settings.backupStoragePath as string | null) ?? null,
          encryptedOeimgApiKey,
          encryptedImgbbApiKey,
          draftQuicklinks: (payload.settings.draftQuicklinks as string | null) ?? null,
          dashboardSettings: (payload.settings.dashboardSettings as string | null) ?? null,
          rankGoals: restoredRankGoals,
          recruitmentState: payload.settings.recruitmentState
            ? serializeRecruitmentState(
                normalizeRecruitmentState(payload.settings.recruitmentState)
              )
            : null,
          digestEnabled: (payload.settings.digestEnabled as boolean) ?? false,
          digestTime: (payload.settings.digestTime as string | null) ?? "09:00",
          digestTimezone: (payload.settings.digestTimezone as string | null) ?? "UTC",
          digestEmptyBehavior: (payload.settings.digestEmptyBehavior as string | null) ?? "skip",
          digestTargetIds: restoredDigestTargetIds,
          digestState: restoredDigestState,
          quietHoursEnabled: (payload.settings.quietHoursEnabled as boolean) ?? false,
          quietHoursStart: (payload.settings.quietHoursStart as string | null) ?? "22:00",
          quietHoursEnd: (payload.settings.quietHoursEnd as string | null) ?? "07:00",
          quietHoursTimezone: (payload.settings.quietHoursTimezone as string | null) ?? "UTC",
          quietHoursCriticalBypass: (payload.settings.quietHoursCriticalBypass as boolean) ?? false,
          // Restored because this .set() names its columns and an omitted one keeps
          // the restoring install's value, off on a fresh install. Vault credentials
          // restore intact either way, but a sheet showing storage off reads as lost
          // passkeys. Backups predating this column restore as off, the fail-closed
          // default.
          credentialVaultEnabled: (payload.settings.credentialVaultEnabled as boolean) ?? false,
          integrationIdentityMode: normalizeIntegrationIdentityMode(
            payload.settings.integrationIdentityMode
          ),
          // passwordHash: never updated from backup
          // encryptionSalt: never updated from backup
          encryptedSchedulerKey: null,
        })
        .where(eq(appSettings.id, currentSettingsId))
    })
  } catch (err) {
    // A restore that could not get the cross-process lock never touched data.
    // Report it as contention, not corruption, and put the scheduler back.
    if (err instanceof RestoreBusyError) {
      log.warn(
        { event: "restore_busy", fileNameHash: hashFileName(fileName) },
        "Restore skipped because a background cycle or another restore holds the lock"
      )
      ensureSchedulerRunning(auth.encryptionKey)
      return NextResponse.json(
        { error: "Backup restore is temporarily unavailable. Try again shortly." },
        { status: 503 }
      )
    }

    log.error(
      {
        event: "restore_failed",
        error: errMsg(err),
        fileNameHash: hashFileName(fileName),
      },
      "Restore operation failed"
    )

    // Transaction rolled back, DB unchanged. Restart the scheduler we stopped.
    ensureSchedulerRunning(auth.encryptionKey)

    return NextResponse.json({ error: "Backup restore failed" }, { status: 500 })
  } finally {
    zeroDerivedKeys(backupKey, currentKey)
  }

  // The boot-time backfill ran long before these rows existed, so a tracker from
  // a backup older than registry_slug would stay unlinked and never poll. Each
  // row it links also loses the pause and marker the insert gave it.
  await backfillRegistrySlugs({ force: true })

  // Deleting the trackers cascaded to Today at a Glance's daily checkpoints. The backfill
  // skips a table with any row, and the first poll writes today's, so rebuild before polling.
  try {
    await backfillTrackerCheckpoints()
  } catch (err) {
    log.error(
      { event: "restore_checkpoints_failed", error: errMsg(err) },
      "Today at a Glance history was not rebuilt after the restore"
    )
  }

  // Taken after the backfill, which lifts the reason from every row it links, so
  // only the rows still waiting for a check are named. Every row now comes from
  // the backup.
  let unlinkedTrackers: string[] = []
  try {
    const rows = await db
      .select({ name: trackers.name })
      .from(trackers)
      .where(eq(trackers.lastError, UNLINKED_RESTORE_ERROR))
    unlinkedTrackers = rows.map((row) => row.name)
  } catch (err) {
    log.error(
      { event: "restore_unlinked_lookup_failed", error: errMsg(err) },
      "Could not list the trackers the restore left unlinked"
    )
  }

  // Restart the scheduler we stopped in Step 7, mirroring the failure path above.
  // Restarting here means a direct API caller does not depend on a page load to
  // revive polling.
  // encryptedSchedulerKey stays null (see scheduler-key-store.ts:54-58): polling runs now,
  // but will not survive a process restart until the next login re-persists the key.
  ensureSchedulerRunning(auth.encryptionKey)

  if (totpDisabledOnRestore) {
    log.warn(
      { event: "restore_totp_cleared" },
      "TOTP secret could not be re-encrypted, so 2FA has been disabled"
    )
  }

  const historyStatus = {
    version: history.version,
    notificationDeliveryState:
      history.notificationDeliveryState === null ? "unavailable" : "restored",
    trackerDailyCheckpoints: history.trackerDailyCheckpoints === null ? "unavailable" : "restored",
    torrentDailyCheckpoints: history.torrentDailyCheckpoints === null ? "unavailable" : "restored",
  }

  log.info(
    {
      event: "restore_completed",
      fileNameHash: hashFileName(fileName),
      tokensPreserved,
      tokensCleared,
      clientCredentialsCleared,
      mouseholeCleared,
      totpDisabledOnRestore,
      orphanedRecordsSkipped,
      restored,
      history: historyStatus,
    },
    "Restore operation completed successfully"
  )

  return NextResponse.json({
    success: true,
    restored,
    history: historyStatus,
    legacyHistoryUnavailable: history.version === 1,
    tokensPreserved,
    tokensCleared,
    clientCredentialsCleared,
    mouseholeCleared,
    totpDisabledOnRestore,
    orphanedRecordsSkipped,
    unlinkedTrackers,
    requiresRelogin: false,
  })
}
