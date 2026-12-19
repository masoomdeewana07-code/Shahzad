import { ICommand } from '@constants'
import { normJid, targetsOf } from '../../lib/perm'
import { botIds, ownerLine, verifiedOwners } from '../../lib/identity'

const INVITE = /chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9]{20,24})/i

const forInvite = async (client, msg, code: string) => {
    try {
        const i: any = await client.groupGetInviteInfo(code) // read-only lookup, never joins
        await msg.reply(`*Group invite info*\nName: ${i.subject}\nGroup JID: ${i.id}\nMembers: ${i.size ?? '?'}\nOwner: ${i.owner || 'unknown'}\n${i.desc ? `Description: ${String(i.desc).slice(0, 200)}\n` : ''}I did not join this group.`)
    } catch (e: any) {
        await msg.reply('Could not read that invite link (it may be revoked, expired or invalid).')
    }
}

const jid: ICommand['callback'] = async ({ client, msg, args }) => {
    const text = args.join(' ')
    const inv = text.match(INVITE)
    if (inv) return forInvite(client, msg, inv[1])
    if (/https?:\/\//i.test(text)) return msg.reply('That is not a WhatsApp group invite link, so it has no JID I can look up. Supported: https://chat.whatsapp.com/<code>')
    if (/@newsletter/.test(text)) return msg.reply(`That is a channel (newsletter) JID: ${text.match(/\d+@newsletter/)?.[0] || text}`)
    const t = targetsOf(msg, args)[0]
    if (t) {
        const lid = t.endsWith('@lid')
        return msg.reply(`User JID: ${t}${lid ? '\n(WhatsApp hides the phone number for this user and only provides a LID.)' : ''}`)
    }
    await msg.reply(`${msg.isGroup ? 'Group' : 'Chat'} JID: ${msg.from}\nYour JID: ${msg.sender}`)
}

export const multi: Record<string, ICommand> = {
    jid: { aliases: ['getid'], category: 'Info', description: 'JID of this chat, a replied/mentioned user, or a group invite link', use: 'jid [reply | @user | invite link]', callback: jid },
    getjid: { category: 'Info', description: 'Same as jid: chat, replied user or invite-link group JID', use: 'getjid [reply | @user | invite link]', callback: jid },
    myjid: {
        category: 'Info',
        description: 'Your JID and the connected bot JID',
        callback: async ({ client, msg }) => {
            await msg.reply(`Your JID: ${msg.sender}\nBot JID: ${botIds(client).join(' | ') || 'unknown'}`)
        },
    },
    groupjid: {
        category: 'Group',
        description: 'JID of the current group',
        groupOnly: true,
        callback: async ({ msg }) => {
            await msg.reply(`Group JID: ${msg.from}${msg.groupMetadata?.subject ? `\nName: ${msg.groupMetadata.subject}` : ''}`)
        },
    },
    ownerjid: {
        category: 'Info',
        description: 'Configured and verified owner JID, plus the bot JID',
        callback: async ({ client, msg }) => {
            const owners = await verifiedOwners(client)
            await msg.reply(`*Owner JID*\n${owners.length ? owners.map((o) => ownerLine(o)).join('\n') : ownerLine()}\n\n*Connected bot JID*\n${botIds(client).join(' | ') || 'unknown'}`)
        },
    },
}
