import { ICommand, commands } from '@constants'
import { fmtDuration } from '../../lib/perm'
import { BRAND, getMenuDp } from '../../lib/brand'
import { OwnerInfo, verifiedOwners } from '../../lib/identity'
import { getPrefix } from '../../lib/store'
import { chunk } from '../../lib/perm'

const ORDER = ['Group', 'Sticker', 'Downloader', 'Audio', 'Reaction', 'Info', 'Utility', 'Owner']
const nice = (c = 'Other') => {
    const s = c.replace(/[_-]+/g, ' ').trim()
    return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
}

/** group registered commands by category from the live registry */
export const catalog = () => {
    const cats = new Map<string, { name: string; cmd: ICommand }[]>()
    commands.forEach((cmd, name) => {
        if (typeof cmd.callback !== 'function') return
        const c = nice(cmd.category)
        if (!cats.has(c)) cats.set(c, [])
        cats.get(c)!.push({ name: String(name), cmd })
    })
    for (const l of cats.values()) l.sort((a, b) => a.name.localeCompare(b.name))
    return [...cats.entries()].sort((a, b) => {
        const ia = ORDER.map((o) => o.toLowerCase()).indexOf(a[0].toLowerCase())
        const ib = ORDER.map((o) => o.toLowerCase()).indexOf(b[0].toLowerCase())
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a[0].localeCompare(b[0])
    })
}
export const aliasCount = () => {
    let n = 0
    commands.forEach((c) => (n += (c.aliases || []).length))
    return n
}

const line = (p: string, { name, cmd }) => {
    const flags = [cmd.ownerOnly ? 'owner' : '', cmd.adminGroup ? 'admin' : '', cmd.nsfw ? '18+' : ''].filter(Boolean)
    const al = cmd.aliases?.length ? ` (${cmd.aliases.map((a) => p + a).join(', ')})` : ''
    return `• ${p}${name}${al}${flags.length ? ` [${flags.join(', ')}]` : ''} - ${cmd.description || cmd.category}`
}

/** compact category list that fits the 1000-character caption budget; the full lists follow as text */
const catLine = (cats: ReturnType<typeof catalog>) => {
    const items = cats.map(([c, l]) => `${c} ${l.length}`)
    let out = ''
    for (let i = 0; i < items.length; i++) {
        const next = out ? out + ' • ' + items[i] : items[i]
        if (next.length > 330) return out + ` • +${items.length - i} more (full list below)`
        out = next
    }
    return out
}

const menu: ICommand['callback'] = async ({ client, msg, message, args }) => {
    const p = getPrefix()
    const cats = catalog()
    const wanted = args[0]?.toLowerCase()
    if (wanted) {
        const hit = cats.find(([c]) => c.toLowerCase() === wanted)
        if (hit) return msg.reply(`*${hit[0]}* (${hit[1].length})\n\n${hit[1].map((c) => line(p, c)).join('\n')}`)
        const cmd = commands.get(wanted) || commands.find((v) => v.aliases?.includes(wanted))
        if (cmd) return msg.reply(`*${p}${cmd['__name'] || wanted}*\n${cmd.description || ''}\nCategory: ${nice(cmd.category)}${cmd.aliases?.length ? `\nAliases: ${cmd.aliases.map((a) => p + a).join(', ')}` : ''}${cmd.use ? `\nUsage: ${p}${cmd.use}` : ''}${cmd.ownerOnly ? '\nOwner only' : cmd.adminGroup ? '\nGroup admins only' : ''}`)
        return msg.reply(`No category or command named "${wanted}". Categories: ${cats.map(([c]) => c).join(', ')}`)
    }
    const total = commands.size
    const connected = (client as any).ws?.readyState === 1 || !!client.user
    const owners = await Promise.race([verifiedOwners(client), new Promise<OwnerInfo[]>((r) => setTimeout(() => r([]), 4000))]).catch(() => [] as OwnerInfo[])
    const o = owners[0]
    const caption =
        `╭━━━〔 *${BRAND.botName}* 〕━━━╮\n` +
        `┃ Hi ${msg.pushName || 'there'}\n` +
        `┃ Owner: ${BRAND.ownerName}${o?.verified ? ' ✔ verified' : ''}\n` +
        `┃ Version: ${BRAND.version}\n` +
        `┃ Status: ${connected ? 'Online' : 'Offline'}\n` +
        `┃ Uptime: ${fmtDuration(process.uptime())}\n` +
        `┃ Prefix: ${p}\n` +
        `┃ Commands: ${total} registered\n` +
        `╰━━━━━━━━━━━━━━━━━━╯\n\n` +
        `📢 *Channel:* ${BRAND.channel.name}\n${BRAND.channel.link}\n` +
        `🆔 ${BRAND.channel.jid}\n\n` +
        `*Categories*\n${catLine(cats)}\n\n` +
        `Use ${p}menu <category> or ${p}menu <command> for details.`
    const dp = await getMenuDp()
    if (dp) {
        await client
            .sendMessage(
                msg.from,
                {
                    image: dp.buf,
                    caption: caption.slice(0, 1000),
                    contextInfo: { externalAdReply: { title: `${BRAND.botName} • ${BRAND.version}`, body: `Channel: ${BRAND.channel.name}`, sourceUrl: BRAND.channel.link, mediaType: 1, renderLargerThumbnail: false } },
                } as any,
                { quoted: message }
            )
            .catch(async () => msg.reply(caption))
    } else {
        await msg.reply(caption)
    }
    // category blocks, packed into messages under ~3500 characters
    const blocks = cats.flatMap(([c, l]) => {
        const lines = l.map((x) => line(p, x))
        return chunk(lines, 25).map((part, i) => `*━ ${c.toUpperCase()}${i ? ' (cont.)' : ` (${l.length})`} ━*\n${part.join('\n')}`)
    })
    let buf = ''
    for (const b of blocks) {
        if (buf && (buf + '\n\n' + b).length > 3500) await msg.reply(buf), (buf = '')
        buf = buf ? buf + '\n\n' + b : b
    }
    if (buf) await msg.reply(buf)
}

export const multi: Record<string, ICommand> = {
    menu: { aliases: ['m', 'help', 'h', 'commands'], category: 'Info', description: 'Show all commands by category', use: 'menu [category|command]', cooldown: 5, callback: menu },
}
