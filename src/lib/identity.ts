import { ownerNumbers, normJid, selfIds } from './perm'

export interface OwnerInfo {
    number: string
    jid: string | null // only set when WhatsApp confirms the number is registered
    verified: boolean
}
const cache = new Map<string, { at: number; v: OwnerInfo }>()

/** Configured owner numbers (OWNER_NUMBER), each checked against WhatsApp with onWhatsApp. Never invents a JID. */
export const verifiedOwners = async (client: any): Promise<OwnerInfo[]> => {
    const out: OwnerInfo[] = []
    for (const number of ownerNumbers()) {
        const c = cache.get(number)
        if (c && Date.now() - c.at < 10 * 60000) { out.push(c.v); continue }
        let v: OwnerInfo = { number, jid: null, verified: false }
        try {
            const r = await client.onWhatsApp(number)
            const hit = r?.find((x: any) => x.exists)
            if (hit?.jid) v = { number, jid: normJid(hit.jid), verified: true }
            cache.set(number, { at: Date.now(), v })
        } catch { /* lookup failed: leave unverified, do not cache */ }
        out.push(v)
    }
    return out
}
export const ownerLine = (o?: OwnerInfo) => (!o ? 'not configured (set OWNER_NUMBER)' : o.verified ? `${o.jid} (verified on WhatsApp)` : `${o.number}@s.whatsapp.net (configured, not verified)`)

/** the connected account's own identifiers */
export const botIds = (client: any) => {
    const ids = new Set<string>(selfIds)
    if (client?.user?.id) ids.add(normJid(client.user.id))
    if (client?.user?.lid) ids.add(normJid(client.user.lid))
    return [...ids]
}
