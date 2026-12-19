import { ICommand, commands } from '@constants'
import mongoose from 'mongoose'
import { fmtDuration, isOwner, normJid, numberOf, parseNumbers, sleep, targetsOf, toJid } from '../../lib/perm'
import { FEATURES, featureStates, flush, getBotName, getPrefix, setAllFeatures, setBotName, setPrefix, usage, chatCount } from '../../lib/store'

const own = { ownerOnly: true, category: 'Owner' } as const

export const multi: Record<string, ICommand> = {
    restart: {
        ...own,
        description: 'Restart the bot process (the host must restart it automatically)',
        callback: async ({ msg }) => {
            await msg.reply('Restarting...')
            flush()
            setTimeout(() => process.exit(1), 1500) // non-zero so Railway/pm2 restart policies bring it back
        },
    },
    shutdown: {
        ...own,
        aliases: ['poweroff'],
        description: 'Stop the bot process',
        use: 'shutdown',
        callback: async ({ msg }) => {
            await msg.reply('Shutting down. It will stay off unless the host restarts the service.')
            flush()
            setTimeout(() => process.exit(0), 1500)
        },
    },
    broadcast: {
        ...own,
        aliases: ['bc'],
        description: 'Send a message to every group the bot is in',
        use: 'broadcast <text>',
        cooldown: 30,
        callback: async ({ client, msg, args }) => {
            const text = args.join(' ').trim()
            if (!text) return msg.reply('Give the message: broadcast <text>')
            const groups = Object.keys(await client.groupFetchAllParticipating())
            await msg.reply(`Broadcasting to ${groups.length} group(s)...`)
            let ok = 0
            for (const g of groups) {
                await client.sendMessage(g, { text: `*${getBotName()} broadcast*\n\n${text}` }).then(() => ok++).catch(() => {})
                await sleep(2500)
            }
            await msg.reply(`Broadcast done: ${ok}/${groups.length} delivered.`)
        },
    },
    join: {
        ...own,
        description: 'Join a group from its invite link',
        use: 'join https://chat.whatsapp.com/XXXX',
        callback: async ({ client, msg, args }) => {
            const code = args.join(' ').match(/chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9_-]{20,24})/)?.[1]
            if (!code) return msg.reply('Give a valid group invite link.')
            try {
                const id = await client.groupAcceptInvite(code)
                await msg.reply(`Joined ${id || 'the group'}.`)
            } catch (e: any) {
                await msg.reply(`Could not join: ${/gone|expired|invalid|404/i.test(e?.message || '') ? 'the link is invalid or revoked' : /forbidden|403/i.test(e?.message || '') ? 'I was removed from that group or cannot join' : e?.message || 'unknown error'}.`)
            }
        },
    },
    leave: {
        ...own,
        description: 'Leave the current group (or a group JID)',
        use: 'leave [group jid]',
        callback: async ({ client, msg, args }) => {
            const target = args[0] || (msg.isGroup ? msg.from : '')
            if (!target.endsWith('@g.us')) return msg.reply('Use this inside a group, or give a group JID ending in @g.us')
            if (target === msg.from) await client.sendMessage(target, { text: 'Goodbye.' })
            await client.groupLeave(target).catch((e) => msg.reply(`Could not leave: ${e?.message}`))
            if (target !== msg.from) await msg.reply('Left the group.')
        },
    },
    block: {
        ...own,
        description: 'Block a WhatsApp user',
        use: 'block <number> | reply',
        callback: async ({ client, msg, args }) => {
            const t = (targetsOf(msg, args)[0] || (!msg.isGroup ? msg.from : '')) as string
            if (!t) return msg.reply('Give a number, mention or reply: block 923001234567')
            if (isOwner(t, msg.myId)) return msg.reply('I will not block the owner or myself.')
            await client.updateBlockStatus(t, 'block')
            await msg.reply(`Blocked +${numberOf(t)}.`)
        },
    },
    unblock: {
        ...own,
        description: 'Unblock a WhatsApp user',
        use: 'unblock <number>',
        callback: async ({ client, msg, args }) => {
            const t = (targetsOf(msg, args)[0] || (!msg.isGroup ? msg.from : '')) as string
            if (!t) return msg.reply('Give a number: unblock 923001234567')
            await client.updateBlockStatus(t, 'unblock')
            await msg.reply(`Unblocked +${numberOf(t)}.`)
        },
    },
    setprefix: {
        ...own,
        description: 'Change the command prefix',
        use: 'setprefix !',
        callback: async ({ msg, args }) => {
            const p = args[0]
            if (!p || p.length > 3 || /\s|[a-z0-9]/i.test(p)) return msg.reply('Prefix must be 1-3 symbols (no letters, digits or spaces), e.g. setprefix !')
            setPrefix(p)
            await msg.reply(`Prefix changed to *${p}*. Saved permanently. Send "prefix" any time to see it.`)
        },
    },
    setname: {
        ...own,
        description: 'Change the bot WhatsApp profile name',
        use: 'setname <name>',
        callback: async ({ client, msg, args }) => {
            const n = args.join(' ').trim()
            if (!n || n.length > 25) return msg.reply('Name must be 1-25 characters.')
            await client.updateProfileName(n)
            setBotName(n)
            await msg.reply(`Name changed to ${n}.`)
        },
    },
    setbio: {
        ...own,
        description: 'Change the bot WhatsApp bio',
        use: 'setbio <text>',
        callback: async ({ client, msg, args }) => {
            const b = args.join(' ').trim()
            if (!b || b.length > 139) return msg.reply('Bio must be 1-139 characters.')
            await client.updateProfileStatus(b)
            await msg.reply('Bio updated.')
        },
    },
    onall: {
        ...own,
        description: `Enable all optional features (${FEATURES.join(', ')}) globally`,
        callback: async ({ msg }) => {
            setAllFeatures(true)
            await msg.reply(`Optional features enabled globally: ${FEATURES.join(', ')}.\nEach chat still has its own on/off setting. Core functions (connection, commands, owner tools) are never affected.`)
        },
    },
    offall: {
        ...own,
        description: 'Disable all optional features globally (keeps connection, security and owner tools)',
        callback: async ({ msg }) => {
            setAllFeatures(false)
            await msg.reply(`Optional features disabled globally: ${FEATURES.join(', ')}.\nCommands, the connection and owner tools keep working. Use onall to re-enable.`)
        },
    },
    stats: {
        ...own,
        description: 'Bot usage statistics',
        callback: async ({ client, msg }) => {
            const u = Object.entries(usage()).sort((a, b) => b[1] - a[1])
            const total = u.reduce((s, [, n]) => s + n, 0)
            const f = featureStates()
            const groups = Object.keys(await client.groupFetchAllParticipating().catch(() => ({}))).length
            await msg.reply(
                `*${getBotName()} stats*\nUptime: ${fmtDuration(process.uptime())}\nRegistered commands: ${commands.size}\nCommands run: ${total}\nTop: ${u.slice(0, 5).map(([c, n]) => `${c} (${n})`).join(', ') || '-'}\nGroups: ${groups}\nChats with settings: ${chatCount()}\nPrefix: ${getPrefix()}\nFeatures: ${FEATURES.map((k) => `${k}=${f[k] ? 'on' : 'off'}`).join(', ')}\nMemory: ${(process.memoryUsage().rss / 1048576).toFixed(0)} MB\nDatabase: ${mongoose.connection.readyState === 1 ? 'connected' : 'not connected'}`
            )
        },
    },
}
