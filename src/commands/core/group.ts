import { ICommand } from '@constants'
import { adminIds, chunk, isOwner, normJid, numberOf, parseNumbers, sleep, targetsOf, toJid } from '../../lib/perm'
import { addWarn, getWarns, resetWarns, allWarns, setChat, peekChat, featureMaster } from '../../lib/store'

const WARN_LIMIT = 3
const MAX_TAG = 1024 // WhatsApp practical mention ceiling
const TAG_CHUNK = 100
const pending = new Map<string, { by: string; expires: number }>()

const mention = (jids: string[]) => jids.map((j) => '@' + numberOf(j)).join(' ')
const fresh = (client, id) => client.groupMetadata(id)
const toggle = (arg?: string) => (arg === 'on' ? true : arg === 'off' ? false : null)

export const multi: Record<string, ICommand> = {
    kick: {
        aliases: ['remove'],
        category: 'Group',
        description: 'Remove members (mention, reply or numbers). Admins are never removed',
        use: 'kick @user | reply with kick',
        adminGroup: true,
        groupOnly: true,
        isBotAdmin: true,
        callback: async ({ client, msg, args }) => {
            const meta = await fresh(client, msg.from)
            const admins = adminIds(meta)
            const targets: string[] = targetsOf(msg, args)
            if (!targets.length) return msg.reply('Mention, reply to, or give the number of the member to remove.')
            const skippedAdmin = targets.filter((t) => admins.includes(t) || t === normJid(msg.myId) || isOwner(t, msg.myId))
            const notMember: string[] = targets.filter((t) => !skippedAdmin.includes(t) && !meta.participants.some((p) => normJid(p.id) === t))
            const ok: string[] = targets.filter((t) => !skippedAdmin.includes(t) && !notMember.includes(t))
            let removed: string[] = []
            let failed: string[] = []
            if (ok.length) {
                const res: any = await client.groupParticipantsUpdate(msg.from, ok as string[], 'remove').catch(() => null)
                if (Array.isArray(res)) res.forEach((r) => (String(r.status) === '200' ? removed.push(r.jid) : failed.push(r.jid)))
                else if (res === null) failed = ok
                else removed = ok
            }
            const lines: string[] = []
            if (removed.length) lines.push(`Removed: ${mention(removed)}`)
            if (skippedAdmin.length) lines.push(`Not removed (admin, owner or me): ${mention(skippedAdmin)}`)
            if (notMember.length) lines.push(`Not in this group: ${mention(notMember)}`)
            if (failed.length) lines.push(`Failed: ${mention(failed)}`)
            await client.sendMessage(msg.from, { text: lines.join('\n'), mentions: [...removed, ...skippedAdmin, ...notMember, ...failed] })
        },
    },
    kickall: {
        category: 'Group',
        description: 'Remove ALL non-admin members (needs explicit confirmation)',
        use: 'kickall, then kickall confirm within 60s',
        adminGroup: true,
        groupOnly: true,
        isBotAdmin: true,
        cooldown: 10,
        callback: async ({ client, msg, args, prefix }) => {
            const meta = await fresh(client, msg.from)
            const admins = adminIds(meta)
            const eligible: string[] = meta.participants.map((p) => normJid(p.id)).filter((j) => !admins.includes(j) && j !== normJid(msg.myId) && !isOwner(j, msg.myId))
            if (args[0] !== 'confirm') {
                if (!eligible.length) return msg.reply('There are no non-admin members to remove.')
                pending.set(msg.from, { by: msg.sender, expires: Date.now() + 60000 })
                return msg.reply(`This will remove ${eligible.length} non-admin member(s). Admins, the owner and I are kept.\nTo proceed, send *${prefix}kickall confirm* within 60 seconds. Ignore this message to cancel.`)
            }
            const p = pending.get(msg.from)
            if (!p || p.by !== msg.sender || p.expires < Date.now()) return msg.reply(`No pending request from you. Send *${prefix}kickall* first.`)
            pending.delete(msg.from)
            await msg.reply(`Removing ${eligible.length} member(s)...`)
            let removed = 0
            let failed = 0
            for (const part of chunk(eligible, 5)) {
                const res: any = await client.groupParticipantsUpdate(msg.from, part, 'remove').catch(() => null)
                if (Array.isArray(res)) res.forEach((r) => (String(r.status) === '200' ? removed++ : failed++))
                else if (res === null) failed += part.length
                else removed += part.length
                await sleep(2000)
            }
            await msg.reply(`Done. Removed ${removed}, failed ${failed}.`)
        },
    },
    add: {
        category: 'Group',
        description: 'Add members by phone number (country code, no +)',
        use: 'add 923001234567',
        adminGroup: true,
        groupOnly: true,
        isBotAdmin: true,
        callback: async ({ client, msg, args }) => {
            const nums = parseNumbers(args.join(' '))
            if (!nums.length) return msg.reply('Give a phone number with country code, e.g. add 923001234567')
            if (nums.length > 10) return msg.reply('Add at most 10 numbers at a time.')
            const lines: string[] = []
            for (const n of nums) {
                const jid = toJid(n)
                const res: any = await client.groupParticipantsUpdate(msg.from, [jid], 'add').catch((e) => ({ err: e }))
                const st = Array.isArray(res) ? String(res[0]?.status) : res?.err ? 'err' : '200'
                lines.push(`+${n}: ${st === '200' ? 'added' : st === '403' ? 'privacy settings block adding; send them the invite link instead' : st === '408' ? 'recently left, cannot re-add yet' : st === '409' ? 'already in the group' : st === '404' ? 'not on WhatsApp' : 'failed'}`)
                await sleep(1500)
            }
            await msg.reply(lines.join('\n'))
        },
    },
    promote: {
        category: 'Group',
        description: 'Make members group admins',
        use: 'promote @user',
        adminGroup: true,
        groupOnly: true,
        isBotAdmin: true,
        callback: async ({ client, msg, args }) => {
            const meta = await fresh(client, msg.from)
            const admins = adminIds(meta)
            const t = targetsOf(msg, args).filter((j) => meta.participants.some((p) => normJid(p.id) === j))
            if (!t.length) return msg.reply('Mention or reply to a group member to promote.')
            const todo = t.filter((j) => !admins.includes(j))
            if (!todo.length) return msg.reply('They are already admins.')
            await client.groupParticipantsUpdate(msg.from, todo, 'promote')
            await client.sendMessage(msg.from, { text: `Promoted ${mention(todo)} to admin.`, mentions: todo })
        },
    },
    demote: {
        category: 'Group',
        description: 'Remove admin rights from members',
        use: 'demote @user',
        adminGroup: true,
        groupOnly: true,
        isBotAdmin: true,
        callback: async ({ client, msg, args }) => {
            const meta = await fresh(client, msg.from)
            const admins = adminIds(meta)
            const t = targetsOf(msg, args)
            if (!t.length) return msg.reply('Mention or reply to an admin to demote.')
            if (t.includes(normJid(meta.owner || ''))) return msg.reply('The group creator cannot be demoted.')
            const todo = t.filter((j) => admins.includes(j) && j !== normJid(msg.myId))
            if (!todo.length) return msg.reply('None of them are demotable admins.')
            await client.groupParticipantsUpdate(msg.from, todo, 'demote')
            await client.sendMessage(msg.from, { text: `Demoted ${mention(todo)}.`, mentions: todo })
        },
    },
    tagall: {
        aliases: ['everyone'],
        category: 'Group',
        description: 'Mention every member (sent in batches)',
        use: 'tagall [message]',
        adminGroup: true,
        groupOnly: true,
        cooldown: 30,
        callback: async ({ client, msg, args }) => {
            const ids = msg.groupMetadata.participants.map((p) => normJid(p.id))
            if (ids.length > MAX_TAG) return msg.reply(`This group has ${ids.length} members; tagall supports up to ${MAX_TAG}. Use hidetag instead.`)
            const note = args.join(' ') || 'Attention everyone'
            const parts = chunk(ids, TAG_CHUNK)
            for (let i = 0; i < parts.length; i++) {
                await client.sendMessage(msg.from, { text: `*${note}*${parts.length > 1 ? ` (${i + 1}/${parts.length})` : ''}\n\n${mention(parts[i])}`, mentions: parts[i] })
                if (i < parts.length - 1) await sleep(1500)
            }
        },
    },
    hidetag: {
        aliases: ['ht', 'notify'],
        category: 'Group',
        description: 'Notify everyone without showing a member list',
        use: 'hidetag [message] (or reply to a message)',
        adminGroup: true,
        groupOnly: true,
        cooldown: 15,
        callback: async ({ client, msg, args }) => {
            const ids = msg.groupMetadata.participants.map((p) => normJid(p.id))
            const q: any = msg.quoted?.message
            const quotedText = q?.conversation || q?.extendedTextMessage?.text || q?.imageMessage?.caption || q?.videoMessage?.caption
            const text = args.join(' ') || quotedText || '\u200e'
            await client.sendMessage(msg.from, { text, mentions: ids })
        },
    },
    tag: {
        category: 'Group',
        description: 'Mention specific members with an optional message',
        use: 'tag @user1 @user2 [message]',
        groupOnly: true,
        adminGroup: true,
        callback: async ({ client, msg, args }) => {
            const t = targetsOf(msg, args).filter((j) => msg.groupMetadata.participants.some((p) => normJid(p.id) === j))
            if (!t.length) return msg.reply('Mention members (or reply to one) to tag them.')
            if (t.length > 50) return msg.reply('Tag at most 50 members at once; use tagall for everyone.')
            const note = args.filter((a) => !a.startsWith('@') && !/^\+?\d{8,15}$/.test(a)).join(' ')
            await client.sendMessage(msg.from, { text: `${note ? note + '\n' : ''}${mention(t)}`, mentions: t })
        },
    },
    mute: {
        category: 'Group',
        description: 'Bot ignores commands from non-admins in this group',
        groupOnly: true,
        adminGroup: true,
        callback: async ({ msg }) => {
            setChat(msg.from, { mute: true })
            await msg.reply('Muted: only admins can use bot commands here. Use unmute to undo.')
        },
    },
    unmute: {
        category: 'Group',
        description: 'Let everyone use bot commands again',
        groupOnly: true,
        adminGroup: true,
        callback: async ({ msg }) => {
            setChat(msg.from, { mute: false })
            await msg.reply('Unmuted: everyone can use bot commands.')
        },
    },
    warn: {
        category: 'Group',
        description: `Warn a member; ${WARN_LIMIT} warnings removes them`,
        use: 'warn @user [reason]',
        groupOnly: true,
        adminGroup: true,
        callback: async ({ client, msg, args }) => {
            const meta = await fresh(client, msg.from)
            const t = targetsOf(msg, args)[0]
            if (!t) return msg.reply('Mention or reply to the member to warn.')
            if (adminIds(meta).includes(t) || isOwner(t, msg.myId) || t === normJid(msg.myId)) return msg.reply('Admins, the owner and the bot cannot be warned.')
            const reason = args.filter((a) => !a.startsWith('@')).join(' ') || 'no reason given'
            const n = addWarn(msg.from, t)
            let text = `@${numberOf(t)} warned (${n}/${WARN_LIMIT}). Reason: ${reason}`
            if (n >= WARN_LIMIT) {
                const botAdmin = adminIds(meta).includes(normJid(msg.myId))
                if (botAdmin) {
                    await client.groupParticipantsUpdate(msg.from, [t], 'remove').catch(() => {})
                    resetWarns(msg.from, t)
                    text += '\nWarning limit reached, member removed.'
                } else text += '\nWarning limit reached, but I am not an admin so I cannot remove them.'
            }
            await client.sendMessage(msg.from, { text, mentions: [t] })
        },
    },
    warnings: {
        aliases: ['warns'],
        category: 'Group',
        description: 'Show warnings for a member, or everyone with warnings',
        groupOnly: true,
        callback: async ({ client, msg, args }) => {
            const t = targetsOf(msg, args)[0]
            if (t) return client.sendMessage(msg.from, { text: `@${numberOf(t)} has ${getWarns(msg.from, t)}/${WARN_LIMIT} warnings.`, mentions: [t] })
            const all = Object.entries(allWarns(msg.from))
            if (!all.length) return msg.reply('Nobody has warnings in this group.')
            await client.sendMessage(msg.from, { text: all.map(([j, n]) => `@${numberOf(j)}: ${n}/${WARN_LIMIT}`).join('\n'), mentions: all.map(([j]) => j) })
        },
    },
    resetwarn: {
        aliases: ['clearwarn'],
        category: 'Group',
        description: 'Clear warnings for a member',
        groupOnly: true,
        adminGroup: true,
        callback: async ({ client, msg, args }) => {
            const t = targetsOf(msg, args)[0]
            if (!t) return msg.reply('Mention or reply to the member.')
            resetWarns(msg.from, t)
            await client.sendMessage(msg.from, { text: `Warnings cleared for @${numberOf(t)}.`, mentions: [t] })
        },
    },
    group: {
        aliases: ['gc'],
        category: 'Group',
        description: 'Open or close the group for member messages',
        use: 'group open | group close',
        groupOnly: true,
        adminGroup: true,
        isBotAdmin: true,
        callback: async ({ client, msg, args }) => {
            const a = (args[0] || '').toLowerCase()
            if (!['open', 'close'].includes(a)) return msg.reply('Use: group open or group close')
            await client.groupSettingUpdate(msg.from, a === 'open' ? 'not_announcement' : 'announcement')
            await msg.reply(a === 'open' ? 'Group opened: everyone can send messages.' : 'Group closed: only admins can send messages.')
        },
    },
    link: {
        aliases: ['linkgc', 'invite'],
        category: 'Group',
        description: 'Get the group invite link',
        groupOnly: true,
        adminGroup: true,
        isBotAdmin: true,
        callback: async ({ client, msg }) => {
            const code = await client.groupInviteCode(msg.from)
            if (!code) return msg.reply('Could not fetch the invite link.')
            await msg.reply(`https://chat.whatsapp.com/${code}`)
        },
    },
    revoke: {
        aliases: ['resetlink', 'revokelink'],
        category: 'Group',
        description: 'Reset the group invite link',
        groupOnly: true,
        adminGroup: true,
        isBotAdmin: true,
        callback: async ({ client, msg }) => {
            const code = await client.groupRevokeInvite(msg.from)
            await msg.reply(code ? `Old link revoked. New link:\nhttps://chat.whatsapp.com/${code}` : 'Old link revoked.')
        },
    },
    admins: {
        aliases: ['listadmin'],
        category: 'Group',
        description: 'List group admins',
        groupOnly: true,
        callback: async ({ client, msg }) => {
            const a = adminIds(msg.groupMetadata)
            await client.sendMessage(msg.from, { text: `*Admins (${a.length})*\n${a.map((j, i) => `${i + 1}. @${numberOf(j)}`).join('\n')}`, mentions: a })
        },
    },
    members: {
        aliases: ['listmembers'],
        category: 'Group',
        description: 'Show member counts (and the list for small groups)',
        groupOnly: true,
        callback: async ({ msg }) => {
            const ps = msg.groupMetadata.participants
            const adm = ps.filter((p) => p.admin).length
            let text = `*${msg.groupMetadata.subject}*\nMembers: ${ps.length}\nAdmins: ${adm}\nRegular: ${ps.length - adm}`
            if (ps.length <= 50) text += '\n\n' + ps.map((p, i) => `${i + 1}. +${numberOf(p.id)}${p.admin ? ' (admin)' : ''}`).join('\n')
            await msg.reply(text)
        },
    },
    groupinfo: {
        aliases: ['ginfo'],
        category: 'Group',
        description: 'Name, JID, creator, member/admin counts and settings of this group',
        groupOnly: true,
        cooldown: 5,
        callback: async ({ client, msg, message }) => {
            const meta: any = await fresh(client, msg.from)
            const admins = (meta.participants || []).filter((p) => p.admin)
            const created = meta.creation ? new Date(meta.creation * 1000).toUTCString() : 'unknown'
            await client.sendMessage(msg.from, { mentions: meta.owner ? [meta.owner] : [], text:
                `*Group info*\nName: ${meta.subject}\nJID: ${meta.id}\nCreator: ${meta.owner ? '@' + numberOf(meta.owner) : 'unknown'}\nCreated: ${created}\nMembers: ${(meta.participants || []).length}\nAdmins: ${admins.length}\nMessages: ${meta.announce ? 'admins only' : 'all members'}\nEdit info: ${meta.restrict ? 'admins only' : 'all members'}${meta.desc ? `\nDescription: ${String(meta.desc).slice(0, 300)}` : ''}\nWelcome: ${peekChat(msg.from).welcome ? 'on' : 'off'} | Antilink: ${peekChat(msg.from).antilink ? 'on' : 'off'}` }, { quoted: message })
        },
    },
    antilink: {
        category: 'Group',
        description: 'Delete and remove non-admins who post other groups\' invite links',
        use: 'antilink on | antilink off',
        groupOnly: true,
        adminGroup: true,
        callback: async ({ msg, args }) => {
            const v = toggle(args[0]?.toLowerCase())
            if (v === null) return msg.reply(`Antilink is *${peekChat(msg.from).antilink ? 'on' : 'off'}*. Use: antilink on | antilink off`)
            setChat(msg.from, { antilink: v })
            await msg.reply(`Antilink ${v ? 'enabled. I need admin rights to delete and remove.' : 'disabled.'}${v && !featureMaster('antilink') ? '\nNote: antilink is globally disabled by the owner (offall).' : ''}`)
        },
    },
    welcome: {
        category: 'Group',
        description: 'Greet new members and say goodbye to leavers',
        use: 'welcome on | welcome off',
        groupOnly: true,
        adminGroup: true,
        callback: async ({ msg, args }) => {
            const v = toggle(args[0]?.toLowerCase())
            if (v === null) return msg.reply(`Welcome messages are *${peekChat(msg.from).welcome ? 'on' : 'off'}*. Use: welcome on | welcome off`)
            setChat(msg.from, { welcome: v })
            await msg.reply(`Welcome messages ${v ? 'enabled' : 'disabled'}.${v && !featureMaster('welcome') ? '\nNote: welcome is globally disabled by the owner (offall).' : ''}`)
        },
    },
}
