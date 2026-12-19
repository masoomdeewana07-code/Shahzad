import { WASocket } from 'baileys-pair'
import { isActive } from '../lib/store'
import { getBotName } from '../lib/store'
import { normJid } from '../lib/perm'

export class GroupHandler {
    async joinhandler(data: { id: string; participants: string[]; action: string }, client: WASocket) {
        try {
            const myId = normJid(client.user.id)
            const people = data.participants.map(normJid).filter((p) => p !== myId)
            if (!people.length) return
            if (data.action !== 'add' && data.action !== 'remove') return
            if (!isActive(data.id, 'welcome')) return
            const meta = await client.groupMetadata(data.id).catch(() => null)
            const names = people.map((p) => '@' + p.split('@')[0]).join(' ')
            const text =
                data.action === 'add'
                    ? `Welcome ${names} to *${meta?.subject || 'the group'}*.${meta?.desc ? `\n\n${String(meta.desc).slice(0, 300)}` : ''}\n\n_${getBotName()}_`
                    : `Goodbye ${names}.`
            await client.sendMessage(data.id, { text, mentions: people })
        } catch (e: any) {
            console.log('[welcome] failed:', e?.message)
        }
    }
}
