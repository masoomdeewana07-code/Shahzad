import makeWASocket, { DisconnectReason, useMultiFileAuthState, fetchLatestBaileysVersion, Browsers } from 'baileys-pair'
import type { WASocket } from 'baileys-pair'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import P from 'pino'

export type PairStatus = 'starting' | 'code_ready' | 'connected' | 'failed' | 'expired' | 'disconnected'

interface Entry {
    id: string
    phone: string
    tokenHash: string
    status: PairStatus
    code?: string
    error?: string
    createdAt: number
    codeAt?: number
    sock?: WASocket
    stopped: boolean
    restarts: number
    timer?: NodeJS.Timeout
}

const ROOT = process.env.SESSION_DIR || (process.env.RAILWAY_VOLUME_MOUNT_PATH ? path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH, 'pair-sessions') : path.resolve('session', 'web'))
const PAIR_TTL = 3 * 60 * 1000 // time the user has to enter the code
const MAX_ACTIVE = Number(process.env.MAX_PAIR_SESSIONS || 50)
const logger = P({ level: 'silent' })
const sessions = new Map<string, Entry>()
const hash = (s: string) => crypto.createHash('sha256').update(s).digest('hex')
const dirOf = (id: string) => path.join(ROOT, id)
const log = (...a: any[]) => console.log('[pairing]', ...a)

fs.mkdirSync(ROOT, { recursive: true, mode: 0o700 })

const safeEq = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))

export class PairError extends Error {
    constructor(public status: number, message: string) {
        super(message)
    }
}

function writeMeta(e: Entry) {
    fs.writeFileSync(path.join(dirOf(e.id), 'meta.json'), JSON.stringify({ id: e.id, phone: e.phone, tokenHash: e.tokenHash, createdAt: e.createdAt }), { mode: 0o600 })
}

function destroy(e: Entry, remove: boolean) {
    e.stopped = true
    if (e.timer) clearTimeout(e.timer)
    try {
        e.sock?.ev.removeAllListeners('connection.update')
        e.sock?.end(undefined)
    } catch {}
    e.sock = undefined
    if (remove) {
        fs.rmSync(dirOf(e.id), { recursive: true, force: true })
        sessions.delete(e.id)
    }
}

async function open(e: Entry, wantCode: boolean) {
    if (e.stopped) return
    const { state, saveCreds } = await useMultiFileAuthState(path.join(dirOf(e.id), 'auth'))
    const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined as any }))
    const sock = makeWASocket({ auth: state, logger, version, printQRInTerminal: false, browser: Browsers.ubuntu('Chrome'), markOnlineOnConnect: false })
    e.sock = sock
    let requested = false
    sock.ev.on('creds.update', saveCreds)
    sock.ev.on('connection.update', async (u) => {
        if (e.stopped || e.sock !== sock) return
        const { connection, lastDisconnect, qr } = u
        if (wantCode && !requested && !sock.authState.creds.registered && (qr || connection === 'connecting')) {
            if (!qr) return // wait until the socket is ready for registration
            requested = true
            try {
                e.code = await sock.requestPairingCode(e.phone)
                e.status = 'code_ready'
                e.codeAt = Date.now()
                e.timer = setTimeout(() => {
                    if (e.status === 'code_ready') {
                        e.status = 'expired'
                        e.code = undefined
                        destroy(e, true)
                    }
                }, PAIR_TTL)
            } catch (err) {
                e.status = 'failed'
                e.error = 'WhatsApp refused the pairing request. Check the number and try again.'
                log('request failed', e.id.slice(0, 6))
                destroy(e, true)
            }
        }
        if (connection === 'open') {
            if (e.timer) clearTimeout(e.timer)
            e.status = 'connected'
            e.code = undefined
            e.restarts = 0
            log('connected', e.id.slice(0, 6))
        }
        if (connection === 'close') {
            const code = (lastDisconnect?.error as any)?.output?.statusCode
            if (code === DisconnectReason.loggedOut) {
                e.status = 'disconnected'
                destroy(e, true)
            } else if (e.status === 'connected' || code === DisconnectReason.restartRequired || e.sock?.authState.creds.registered) {
                // normal after pairing (restartRequired) or network drop: reopen with saved creds
                if (e.restarts++ < 10) setTimeout(() => open(e, false).catch(() => {}), 1500)
                else {
                    e.status = 'disconnected'
                    destroy(e, false)
                }
            } else if (e.status === 'starting' || e.status === 'code_ready') {
                if (e.status === 'starting') {
                    e.status = 'failed'
                    e.error = 'Could not reach WhatsApp. Please try again.'
                    destroy(e, true)
                }
            }
        }
    })
}

export async function requestPairing(rawPhone: string) {
    const phone = String(rawPhone).replace(/\D/g, '')
    for (const e of sessions.values()) {
        if (e.phone === phone && (e.status === 'starting' || e.status === 'code_ready')) throw new PairError(409, 'A pairing request for this number is already in progress.')
        if (e.phone === phone && e.status === 'connected') throw new PairError(409, 'This number is already connected.')
    }
    if (sessions.size >= MAX_ACTIVE) throw new PairError(503, 'Server is busy. Please try again later.')
    const id = crypto.randomBytes(16).toString('hex')
    const token = crypto.randomBytes(32).toString('hex')
    const e: Entry = { id, phone, tokenHash: hash(token), status: 'starting', createdAt: Date.now(), stopped: false, restarts: 0 }
    fs.mkdirSync(dirOf(id), { recursive: true, mode: 0o700 })
    writeMeta(e)
    sessions.set(id, e)
    try {
        await open(e, true)
    } catch {
        destroy(e, true)
        throw new PairError(502, 'Could not start a WhatsApp session.')
    }
    // wait up to 25s for the real code
    const start = Date.now()
    while (Date.now() - start < 25000 && e.status === 'starting') await new Promise((r) => setTimeout(r, 300))
    if (e.status === 'failed') throw new PairError(502, e.error || 'Pairing failed.')
    if (e.status !== 'code_ready') {
        destroy(e, true)
        throw new PairError(504, 'WhatsApp did not respond in time. Please try again.')
    }
    return { sessionId: id, token, code: e.code!, expiresIn: Math.floor(PAIR_TTL / 1000) }
}

export function getSession(id: string, token: string) {
    const e = sessions.get(id)
    if (!e || !token || !safeEq(e.tokenHash, hash(token))) return null
    return e
}

export function publicView(e: Entry) {
    return {
        status: e.status,
        code: e.status === 'code_ready' ? e.code : undefined,
        phone: '+' + e.phone.slice(0, 3) + '*'.repeat(Math.max(0, e.phone.length - 5)) + e.phone.slice(-2),
        expiresIn: e.status === 'code_ready' && e.codeAt ? Math.max(0, Math.floor((PAIR_TTL - (Date.now() - e.codeAt)) / 1000)) : undefined,
    }
}

export function disconnect(e: Entry) {
    try {
        e.sock?.logout().catch(() => {})
    } catch {}
    setTimeout(() => destroy(e, true), 1000)
}

export function stats() {
    let connected = 0
    sessions.forEach((s) => s.status === 'connected' && connected++)
    return { total: sessions.size, connected }
}

/** Reopen persisted, already-registered sessions after a restart (e.g. Railway redeploy). */
export async function restoreSessions() {
    for (const id of fs.readdirSync(ROOT)) {
        try {
            if (!/^[a-f0-9]{32}$/.test(id)) continue
            const meta = JSON.parse(fs.readFileSync(path.join(dirOf(id), 'meta.json'), 'utf-8'))
            const creds = path.join(dirOf(id), 'auth', 'creds.json')
            if (!fs.existsSync(creds) || !JSON.parse(fs.readFileSync(creds, 'utf-8')).registered) {
                fs.rmSync(dirOf(id), { recursive: true, force: true }) // abandoned pairing
                continue
            }
            const e: Entry = { id, phone: meta.phone, tokenHash: meta.tokenHash, status: 'starting', createdAt: meta.createdAt, stopped: false, restarts: 0 }
            sessions.set(id, e)
            await open(e, false)
        } catch {
            log('could not restore a session')
        }
    }
}

// sweep stale never-completed entries
setInterval(() => {
    for (const e of sessions.values()) if (e.status !== 'connected' && Date.now() - e.createdAt > 10 * 60 * 1000 && e.status !== 'starting') destroy(e, true)
}, 60 * 1000).unref()
