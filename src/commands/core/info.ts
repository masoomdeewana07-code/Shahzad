import { ICommand, commands } from '@constants'
import axios from 'axios'
import os from 'os'
import qrcode from 'qrcode'
import mongoose from 'mongoose'
import { calc } from '../../lib/calc'
import { BRAND } from '../../lib/brand'
import { verifiedOwners, ownerLine } from '../../lib/identity'
import { fmtDuration, ownerName, ownerNumbers } from '../../lib/perm'
import { getBotName, getPrefix, featureStates, chatCount } from '../../lib/store'
import { getBuf, getJSON, hostOf, isHttpUrl, isPublicHost } from '../../lib/net'

const started = Date.now()
const connected = (client) => (client as any).ws?.readyState === 1 || !!client.user

export const statusLine = (client) => `${connected(client) ? 'Connected' : 'Disconnected'}`
export const uptimeSec = () => process.uptime()

const LANGS = /^[a-z]{2}(-[a-z]{2})?$/i

export const multi: Record<string, ICommand> = {
    ping: {
        aliases: ['speed_test'],
        category: 'Info',
        description: 'Check bot response time',
        callback: async ({ client, msg }) => {
            const t0 = Date.now()
            const sent: any = await client.sendMessage(msg.from, { text: 'Pinging...' })
            const dt = Date.now() - t0
            await client.sendMessage(msg.from, { text: `Pong! ${dt} ms`, edit: sent?.key } as any).catch(() => msg.reply(`Pong! ${dt} ms`))
        },
    },
    alive: {
        category: 'Info',
        description: 'Confirm the bot is online',
        callback: async ({ client, msg }) => {
            await msg.reply(`*${getBotName()}* is alive.\nStatus: ${statusLine(client)}\nUptime: ${fmtDuration(uptimeSec())}\nPrefix: ${getPrefix()}`)
        },
    },
    runtime: {
        aliases: ['uptime'],
        category: 'Info',
        description: 'How long the bot has been running',
        callback: async ({ msg }) => {
            await msg.reply(`Runtime: ${fmtDuration(uptimeSec())}\nStarted: ${new Date(started).toUTCString()}`)
        },
    },
    owner: {
        aliases: ['creator'],
        category: 'Info',
        description: 'Verified owner contact and JID',
        callback: async ({ client, msg, message }) => {
            const owners = await verifiedOwners(client)
            if (!owners.length) return msg.reply('The owner number is not configured (OWNER_NUMBER).')
            const contacts = owners.map((o) => ({ displayName: ownerName(), vcard: `BEGIN:VCARD\nVERSION:3.0\nFN:${ownerName()}\nORG:${getBotName()};\nTEL;type=CELL;type=VOICE;waid=${o.number}:+${o.number}\nEND:VCARD` }))
            await client.sendMessage(msg.from, { contacts: { displayName: ownerName(), contacts } }, { quoted: message })
            await msg.reply(`*Owner:* ${ownerName()}\nJID: ${ownerLine(owners[0])}\nBot version: ${BRAND.version}`)
        },
    },
    info: {
        aliases: ['botinfo'],
        category: 'Info',
        description: 'Bot and server information',
        callback: async ({ client, msg }) => {
            const mem = process.memoryUsage().rss / 1048576
            await msg.reply(
                `*${getBotName()}*\nOwner: ${ownerName()}\nVersion: ${BRAND.version}\nStatus: ${statusLine(client)}\nPrefix: ${getPrefix()}\nCommands: ${commands.size}\nUptime: ${fmtDuration(uptimeSec())}\nMemory: ${mem.toFixed(0)} MB\nNode: ${process.version}\nPlatform: ${os.platform()} ${os.arch()}\nDatabase: ${mongoose.connection.readyState === 1 ? 'MongoDB connected' : 'not connected (settings use local storage)'}`
            )
        },
    },
    weather: {
        category: 'Utility',
        description: 'Current weather for a city',
        use: 'weather <city>',
        cooldown: 5,
        callback: async ({ msg, args }) => {
            const city = args.join(' ').trim()
            if (!city || city.length > 60) return msg.reply('Give a city name: weather London')
            const j: any = await getJSON(`https://wttr.in/${encodeURIComponent(city)}`, { format: 'j1' }, 20000).catch(() => null)
            const c = j?.current_condition?.[0]
            if (!c) return msg.reply(`Could not find weather for "${city}".`)
            const area = j.nearest_area?.[0]
            await msg.reply(`*Weather: ${city}* (station: ${area?.areaName?.[0]?.value || '?'}, ${area?.country?.[0]?.value || ''})\n${c.weatherDesc?.[0]?.value}\nTemperature: ${c.temp_C}°C (feels ${c.FeelsLikeC}°C)\nHumidity: ${c.humidity}%\nWind: ${c.windspeedKmph} km/h\nVisibility: ${c.visibility} km`)
        },
    },
    calc: {
        aliases: ['calculate', 'math'],
        category: 'Utility',
        description: 'Calculate an expression (+ - * / % ^, sqrt, sin, pi...)',
        use: 'calc 2*(3+4)^2',
        callback: async ({ msg, args }) => {
            const q = args.join(' ')
            if (!q.trim()) return msg.reply('Give an expression: calc 12*(3+4)')
            try {
                const r = calc(q)
                await msg.reply(`${q.trim()} = *${Number.isInteger(r) ? r : parseFloat(r.toPrecision(12))}*`)
            } catch (e: any) {
                await msg.reply(`Cannot calculate: ${e.message}`)
            }
        },
    },
    translate: {
        aliases: ['tr'],
        category: 'Utility',
        description: 'Translate text into another language',
        use: 'translate <lang code> <text>  (or reply to a message)',
        cooldown: 5,
        callback: async ({ msg, args }) => {
            const lang = args[0]
            const q: any = msg.quoted?.message
            const quoted = q?.conversation || q?.extendedTextMessage?.text || q?.imageMessage?.caption || q?.videoMessage?.caption
            const text = args.slice(1).join(' ') || quoted || ''
            if (!lang || !LANGS.test(lang) || !text) return msg.reply('Usage: translate fr Hello world\n(language codes like en, fr, es, ar, ur, hi, de)')
            if (text.length > 450) return msg.reply('Text is too long (450 characters max).')
            const j: any = await getJSON('https://api.mymemory.translated.net/get', { q: text, langpair: `autodetect|${lang}` }, 20000).catch(() => null)
            const out = j?.responseData?.translatedText
            if (!out || j.responseStatus !== 200) return msg.reply(j?.responseDetails ? `Translation failed: ${j.responseDetails}` : 'Translation service is unavailable right now.')
            await msg.reply(`*Translation (${lang})*\n${out}`)
        },
    },
    shorturl: {
        aliases: ['short', 'tinyurl'],
        category: 'Utility',
        description: 'Shorten a URL',
        use: 'shorturl https://example.com/long/path',
        callback: async ({ msg, args }) => {
            const url = args[0]
            if (!url || !isHttpUrl(url)) return msg.reply('Give a valid http(s) URL: shorturl https://example.com')
            const r = await axios.get('https://is.gd/create.php', { params: { format: 'simple', url }, timeout: 15000, validateStatus: () => true }).catch(() => null)
            if (r && r.status === 200 && /^https?:\/\//.test(String(r.data))) return msg.reply(String(r.data).trim())
            const r2 = await axios.get('https://tinyurl.com/api-create.php', { params: { url }, timeout: 15000, validateStatus: () => true }).catch(() => null)
            if (r2 && r2.status === 200 && /^https?:\/\//.test(String(r2.data))) return msg.reply(String(r2.data).trim())
            await msg.reply('Could not shorten that URL right now.')
        },
    },
    qr: {
        aliases: ['qrcode'],
        category: 'Utility',
        description: 'Generate a QR code from text or a link',
        use: 'qr <text>',
        callback: async ({ client, msg, message, args }) => {
            const text = args.join(' ')
            if (!text) return msg.reply('Give text or a link: qr https://example.com')
            if (text.length > 1000) return msg.reply('Text is too long for a QR code (1000 characters max).')
            const img = await qrcode.toBuffer(text, { scale: 8, margin: 2 })
            await client.sendMessage(msg.from, { image: img, caption: 'QR code' }, { quoted: message })
        },
    },
    ss: {
        aliases: ['screenshot', 'ssweb'],
        category: 'Utility',
        description: 'Screenshot a public website',
        use: 'ss https://example.com',
        cooldown: 10,
        callback: async ({ client, msg, message, args }) => {
            let url = args[0]
            if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url
            if (!url || !isHttpUrl(url)) return msg.reply('Give a website URL: ss https://example.com')
            if (!isPublicHost(hostOf(url))) return msg.reply('That address is not a public website.')
            try {
                const buf = await getBuf(`https://image.thum.io/get/width/1280/crop/800/noanimate/${url}`, 10 * 1024 * 1024, 45000)
                await client.sendMessage(msg.from, { image: buf, caption: url }, { quoted: message })
            } catch {
                await msg.reply('The screenshot could not be taken (site unreachable or blocked).')
            }
        },
    },
}
