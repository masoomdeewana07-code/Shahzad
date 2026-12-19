import { ICommand } from '@constants'
import { adminIds, isOwner, normJid } from '../../lib/perm'
import { featureMaster, peekChat, setChat } from '../../lib/store'

const canToggle = (msg, User) => !msg.isGroup || User.owner || adminIds(msg.groupMetadata).includes(normJid(msg.sender))

const toggleCmd = (feature: 'react' | 'autoreact', desc: string): ICommand => ({
    category: 'Reaction',
    description: desc,
    use: `${feature} on | ${feature} off`,
    callback: async ({ msg, args, User }) => {
        const a = (args[0] || '').toLowerCase()
        const cur = feature === 'react' ? peekChat(msg.from).react !== false : peekChat(msg.from)[feature]
        if (!['on', 'off'].includes(a)) return msg.reply(`${feature} is *${cur ? 'on' : 'off'}* in this chat. Use: ${feature} on | ${feature} off`)
        if (!canToggle(msg, User)) return msg.reply('Only group admins can change this.')
        setChat(msg.from, { [feature]: a === 'on' })
        await msg.reply(`${feature} ${a === 'on' ? 'enabled' : 'disabled'} for this chat.${a === 'on' && !featureMaster(feature) ? '\nNote: globally disabled by the owner (offall) until onall is used.' : ''}`)
    },
})

const emojiCmd = (emoji: string, aliases: string[] = []): ICommand => ({
    aliases,
    category: 'Reaction',
    description: `React ${emoji} to the replied message (or to your command)`,
    use: 'reply to a message',
    cooldown: 2,
    callback: async ({ client, msg, message }) => {
        const key = msg.quoted
            ? { remoteJid: msg.from, id: msg.quoted.key.id, fromMe: msg.quoted.key.fromMe, participant: msg.isGroup ? msg.quoted.participant : undefined }
            : message.key
        await client.sendMessage(msg.from, { react: { text: emoji, key } })
    },
})

export const multi: Record<string, ICommand> = {
    react: toggleCmd('react', 'Bot reacts to your command messages with a per-command emoji (default on)'),
    autoreact: toggleCmd('autoreact', 'Bot randomly reacts to normal messages in this chat (throttled)'),
    like: emojiCmd('👍', ['thumbsup']),
    heart: emojiCmd('❤️', ['love']),
    fire: emojiCmd('🔥'),
    sad: emojiCmd('😢'),
    angry: emojiCmd('😡'),
}
