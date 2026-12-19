import { BRAND } from './brand'
import { WASocket } from 'baileys-pair'

/** strip device suffix: 123:4@s.whatsapp.net -> 123@s.whatsapp.net */
export const normJid = (jid = '') => (jid.includes(':') ? jid.split(':')[0] + '@' + jid.split('@')[1] : jid)
export const numberOf = (jid = '') => normJid(jid).split('@')[0]
export const toJid = (num: string) => num.replace(/\D/g, '') + '@s.whatsapp.net'

export const ownerNumbers = (): string[] =>
    (process.env.OWNER_NUMBER || '')
        .split(',')
        .map((v) => v.replace(/\D/g, ''))
        .filter(Boolean)
export const ownerName = () => BRAND.ownerName

/** true only for numbers configured in OWNER_NUMBER (or the connected account itself) */
export const isOwner = (jid: string, myId?: string) => {
    const n = numberOf(jid)
    if (!n) return false
    if (myId && n === numberOf(myId)) return true
    return ownerNumbers().includes(n)
}

/** every identifier (phone JID or LID) of the connected account, set on connect */
export const selfIds = new Set<string>()
export const setSelf = (user: any) => {
    selfIds.clear()
    for (const v of [user?.id, user?.lid]) if (v) selfIds.add(normJid(v))
}
/** admin identifiers; WhatsApp may identify participants by phone JID or by LID */
export const adminIds = (meta: any): string[] =>
    (meta?.participants || [])
        .filter((p) => p.admin)
        .flatMap((p) => [p.id, p.jid, p.phoneNumber, p.lid])
        .filter(Boolean)
        .map(normJid)
export const isAdminOf = (meta: any, jid: string) => {
    const ids = adminIds(meta)
    const j = normJid(jid)
    if (ids.includes(j)) return true
    return selfIds.has(j) && [...selfIds].some((i) => ids.includes(i))
}

/** parse a phone number list from text (e.g. "923001234567, +92 300 1234567") */
export const parseNumbers = (text: string): string[] => {
    const out = new Set<string>()
    for (const part of text.split(/[\s,;]+/)) {
        const d = part.replace(/\D/g, '')
        if (d.length >= 8 && d.length <= 15) out.add(d)
    }
    return [...out]
}

/** members a command should act on: mentions, quoted sender, or numbers in text */
export const targetsOf = (msg: any, args: string[]): string[] => {
    const set = new Set<string>()
    for (const m of msg.mentions || []) set.add(normJid(m))
    if (msg.quoted?.participant) set.add(normJid(msg.quoted.participant))
    for (const n of parseNumbers(args.filter((a) => !a.startsWith('@')).join(' '))) set.add(toJid(n))
    for (const a of args) if (/^@\d{8,15}$/.test(a)) set.add(toJid(a.slice(1)))
    return [...set]
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
export const chunk = <T>(arr: T[], n: number): T[][] => {
    const out: T[][] = []
    for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n))
    return out
}
export const fmtDuration = (s: number) => {
    s = Math.floor(s)
    const d = Math.floor(s / 86400),
        h = Math.floor((s % 86400) / 3600),
        m = Math.floor((s % 3600) / 60)
    return `${d ? d + 'd ' : ''}${h ? h + 'h ' : ''}${m ? m + 'm ' : ''}${s % 60}s`
}
export type Sock = WASocket
