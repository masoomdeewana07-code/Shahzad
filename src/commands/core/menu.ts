import { ICommand, commands } from '@constants'
import os from 'os'
import mongoose from 'mongoose'
import { fmtDuration, ownerName, ownerNumbers } from '../../lib/perm'
import { getBotName, getPrefix } from '../../lib/store'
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

const menu: ICommand['callback'] = async ({ client, msg, args }) => {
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
    const owner = ownerNumbers()[0]
    const connected = (client as any).ws?.readyState === 1 || !!client.user
    const header =
        `╭━━━ *${getBotName()}* ━━━╮\n` +
        `Hi ${msg.pushName || 'there'}!\n\n` +
        `Owner: ${ownerName()}${owner ? ` (wa.me/${owner})` : ''}\n` +
        `Status: ${connected ? 'Connected' : 'Disconnected'}\n` +
        `Runtime: ${fmtDuration(process.uptime())}\n` +
        `Prefix: ${p}\n` +
        `Commands: *${total}* registered (+${aliasCount()} aliases)\n` +
        `Memory: ${(process.memoryUsage().rss / 1048576).toFixed(0)} MB / ${(os.totalmem() / 1073741824).toFixed(1)} GB\n` +
        `Database: ${mongoose.connection.readyState === 1 ? 'MongoDB' : 'local storage'}\n` +
        `╰━━━━━━━━━━━━━━━━━╯\n` +
        `Tip: ${p}menu <category> or ${p}menu <command> for details.`
    await msg.reply(header)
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
