import { ICommand } from '@constants'
import axios from 'axios'
import { getBotName } from '../../lib/store'
import { ownerName } from '../../lib/perm'
import { MediaError, injectExif, stickerExif, stickerInfo, stickerToMedia, toSticker } from '../../lib/media'
import { downloadFound, extFor, mediaOf } from '../../lib/wa'
import { getBuf, getJSON } from '../../lib/net'

const MAX_IN = 25 * 1024 * 1024
const MAX_VIDEO_SECONDS = 30

const meta = (args: string[]) => {
    const [pack, author] = args.join(' ').split('|').map((s) => s.trim())
    return { pack: pack || getBotName(), author: author || ownerName() }
}

const makeSticker = (animatedOnly: boolean): ICommand['callback'] =>
    async ({ client, msg, message, args, prefix }) => {
        const f = mediaOf(msg, message)
        if (!f || !['image', 'video', 'sticker'].includes(f.kind)) return msg.reply(`Send or reply to an image, video or GIF with *${prefix}${animatedOnly ? 'as' : 's'}*. Optional: ${prefix}s pack|author`)
        if (animatedOnly && f.kind === 'image') return msg.reply('Animated stickers need a video or GIF. For a picture use the s command.')
        if (f.kind === 'video' && f.seconds && f.seconds > MAX_VIDEO_SECONDS) return msg.reply(`That video is ${f.seconds}s long. Maximum is ${MAX_VIDEO_SECONDS}s (only the first 10s are used).`)
        const buf = await downloadFound(f, MAX_IN)
        const o = meta(args)
        try {
            const out = await toSticker(buf, extFor(f), { ...o, animated: animatedOnly ? true : undefined })
            await client.sendMessage(msg.from, { sticker: out }, { quoted: message })
        } catch (e: any) {
            if (e instanceof MediaError) return msg.reply(e.message)
            throw e
        }
    }

export const multi: Record<string, ICommand> = {
    sticker: { aliases: ['s', 'stiker'], category: 'Sticker', description: 'Make a sticker from an image, video or GIF', use: 'sticker [pack|author] (send or reply to media)', cooldown: 5, callback: makeSticker(false) },
    as: { aliases: ['animsticker'], category: 'Sticker', description: 'Make an animated sticker from a video or GIF (up to 10s)', use: 'as (send or reply to a video/GIF)', cooldown: 8, callback: makeSticker(true) },
    toimg: {
        aliases: ['toimage', 'tomedia'],
        category: 'Sticker',
        description: 'Convert a sticker back to an image (or video if animated)',
        use: 'toimg (reply to a sticker)',
        callback: async ({ client, msg, message }) => {
            const f = mediaOf(msg, message)
            if (!f || f.kind !== 'sticker') return msg.reply('Reply to a sticker with toimg.')
            try {
                const r = await stickerToMedia(await downloadFound(f, 5 * 1024 * 1024))
                await client.sendMessage(msg.from, r.kind === 'image' ? { image: r.buffer } : { video: r.buffer, gifPlayback: true }, { quoted: message })
            } catch (e: any) {
                if (e instanceof MediaError) return msg.reply(e.message)
                throw e
            }
        },
    },
    take: {
        aliases: ['wm', 'steal'],
        category: 'Sticker',
        description: 'Re-pack a sticker with your pack name and author',
        use: 'take pack|author (reply to a sticker)',
        callback: async ({ client, msg, message, args }) => {
            const f = mediaOf(msg, message)
            if (!f || f.kind !== 'sticker') return msg.reply('Reply to a sticker with: take pack|author')
            const o = meta(args.length ? args : [msg.pushName || 'user'])
            const buf = await downloadFound(f, 5 * 1024 * 1024)
            await client.sendMessage(msg.from, { sticker: injectExif(buf, stickerExif(o.pack, args.length ? o.author : getBotName())) }, { quoted: message })
        },
    },
    emojimix: {
        aliases: ['mix'],
        category: 'Sticker',
        description: 'Mix two emojis into one sticker',
        use: 'emojimix 😀+😍',
        callback: async ({ client, msg, message, args }) => {
            const emojis = [...args.join(' ').matchAll(/\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu)].map((m) => m[0])
            if (emojis.length !== 2) return msg.reply('Give exactly two emojis, e.g. emojimix 😀+😍')
            let png: Buffer
            try {
                png = await getBuf(`https://emojik.vercel.app/s/${encodeURIComponent(emojis[0])}_${encodeURIComponent(emojis[1])}?size=512`, 3 * 1024 * 1024, 20000)
            } catch (e: any) {
                return msg.reply(axios.isAxiosError(e) && e.response?.status === 404 ? 'Those two emojis cannot be mixed. Try other ones.' : 'The emoji mix service is unavailable right now.')
            }
            const out = await toSticker(png, 'png', { ...meta([]), animated: false })
            await client.sendMessage(msg.from, { sticker: out }, { quoted: message })
        },
    },
    stickerinfo: {
        aliases: ['sinfo'],
        category: 'Sticker',
        description: 'Show pack, author, size and type of a sticker',
        use: 'stickerinfo (reply to a sticker)',
        callback: async ({ msg, message }) => {
            const f = mediaOf(msg, message)
            if (!f || f.kind !== 'sticker') return msg.reply('Reply to a sticker with stickerinfo.')
            const i = stickerInfo(await downloadFound(f, 5 * 1024 * 1024))
            await msg.reply(`*Sticker info*\nPack: ${i.pack || '-'}\nAuthor: ${i.author || '-'}\nType: ${i.animated ? 'animated' : 'static'}\nSize: ${(i.size / 1024).toFixed(1)} KB\nDimensions: ${i.width && i.height ? `${i.width}x${i.height}` : `${f.node?.width || '?'}x${f.node?.height || '?'}`}`)
        },
    },
    tgs: {
        aliases: ['telegramsticker'],
        category: 'Sticker',
        description: 'Import stickers from a Telegram sticker pack link (needs TELEGRAM_BOT_TOKEN)',
        use: 'tgs https://t.me/addstickers/PackName [count]',
        cooldown: 20,
        callback: async ({ client, msg, message, args }) => {
            const m = args[0]?.match(/t\.me\/addstickers\/([A-Za-z0-9_]+)/)
            if (!m) return msg.reply('Give a Telegram pack link, e.g. tgs https://t.me/addstickers/PackName')
            const token = process.env.TELEGRAM_BOT_TOKEN
            if (!token) return msg.reply('The owner has not set TELEGRAM_BOT_TOKEN, so Telegram packs cannot be fetched.')
            const count = Math.min(Math.max(parseInt(args[1]) || 5, 1), 10)
            const set: any = await getJSON(`https://api.telegram.org/bot${token}/getStickerSet`, { name: m[1] }).catch(() => null)
            if (!set?.ok) return msg.reply('Pack not found or unavailable.')
            let sent = 0
            let skipped = 0
            for (const st of set.result.stickers) {
                if (sent >= count) break
                if (st.is_animated) { skipped++; continue } // .tgs (Lottie) cannot be converted without a Lottie renderer
                const file: any = await getJSON(`https://api.telegram.org/bot${token}/getFile`, { file_id: st.file_id }).catch(() => null)
                if (!file?.ok) continue
                const buf = await getBuf(`https://api.telegram.org/file/bot${token}/${file.result.file_path}`, 3 * 1024 * 1024).catch(() => null)
                if (!buf) continue
                const out = await toSticker(buf, st.is_video ? 'webm' : 'webp', { ...meta([]), animated: !!st.is_video }).catch(() => null)
                if (!out) continue
                await client.sendMessage(msg.from, { sticker: out }, { quoted: message })
                sent++
            }
            await msg.reply(`Sent ${sent} sticker(s) from "${set.result.title}".${skipped ? ` Skipped ${skipped} animated .tgs sticker(s): they need a Lottie renderer.` : ''}`)
        },
    },
}
