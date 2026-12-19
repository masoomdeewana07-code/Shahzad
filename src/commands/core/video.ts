import { ICommand } from '@constants'
import { getBuf, isHttpUrl } from '../../lib/net'
import { cobalt, firstUrl, platformOf, Platform, ProviderError, tiktok, ytSearch } from '../../lib/providers'
import { validateMedia } from '../../lib/media'
import { downloadFound, findMedia } from '../../lib/wa'
import { fmtDuration } from '../../lib/perm'

const MAX_VIDEO = 60 * 1024 * 1024
const NO_PROVIDER = 'No YouTube/Instagram/Facebook download provider is configured on this bot. The owner must set COBALT_API_URL (a Cobalt-compatible API). TikTok works without setup.'

/** download a video URL and send it only after it is verified as a playable video */
const sendVideoFrom = async (client, msg, message, url: string, caption: string) => {
    let buf: Buffer
    try {
        buf = await getBuf(url, MAX_VIDEO, 90000)
    } catch (e: any) {
        return msg.reply(/maxContentLength|exceeded/i.test(e?.message || '') ? 'The video is larger than 60 MB, too big to send on WhatsApp.' : 'The video could not be downloaded (the link may have expired).')
    }
    try {
        const info = await validateMedia(buf, 'mp4')
        if (!info.hasVideo) throw new Error('no video stream')
    } catch {
        return msg.reply('The downloaded file was not a valid video, so I did not send it.')
    }
    await client.sendMessage(msg.from, { video: buf, caption, mimetype: 'video/mp4' }, { quoted: message })
}

const fromUrl = async (client, msg, message, url: string, expect?: Platform) => {
    if (!isHttpUrl(url)) return msg.reply('That is not a valid URL. It must start with http:// or https://')
    const p = platformOf(url)
    if (!p) return msg.reply('Unsupported link. Supported: TikTok, YouTube, Instagram, Facebook.')
    if (expect && p !== expect) return msg.reply(`That is a ${p} link, but this command needs a ${expect} link.`)
    try {
        if (p === 'tiktok') {
            const r = await tiktok(url)
            return await sendVideoFrom(client, msg, message, r.video, `${r.title}\n@${r.author}`.trim())
        }
        const r = await cobalt(url, false)
        await sendVideoFrom(client, msg, message, r.url, '')
    } catch (e: any) {
        if (e instanceof ProviderError) return msg.reply(e.message === 'NO_PROVIDER' ? NO_PROVIDER : e.message)
        throw e
    }
}

const searchAndSend = async (client, msg, message, query: string) => {
    const hits = await ytSearch(query, 1).catch(() => [])
    if (!hits.length) return msg.reply('No results found.')
    const h = hits[0]
    await msg.reply(`Found: *${h.title}* (${h.channel}, ${fmtDuration(h.duration)})`)
    await fromUrl(client, msg, message, `https://www.youtube.com/watch?v=${h.id}`, 'youtube')
}

export const multi: Record<string, ICommand> = {
    tiktok: {
        aliases: ['tt'],
        category: 'Downloader',
        description: 'Download a public TikTok video (no watermark when available)',
        use: 'tiktok <link>',
        cooldown: 10,
        callback: async ({ client, msg, message, args }) => {
            const url = firstUrl(args.join(' '))
            if (!url) return msg.reply('Send a TikTok link: tiktok https://vm.tiktok.com/...')
            await fromUrl(client, msg, message, url, 'tiktok')
        },
    },
    video: {
        aliases: ['dlvideo'],
        category: 'Downloader',
        description: 'Download a video from a TikTok/YouTube/Instagram/Facebook link, or search YouTube',
        use: 'video <link or search words>',
        cooldown: 10,
        callback: async ({ client, msg, message, args }) => {
            const text = args.join(' ').trim()
            if (!text) return msg.reply('Give a video link or search words.')
            const url = firstUrl(text)
            if (url) return fromUrl(client, msg, message, url)
            await searchAndSend(client, msg, message, text)
        },
    },
    playvideo: {
        category: 'Downloader',
        description: 'Search YouTube and send the top result as video',
        use: 'playvideo <search words>',
        cooldown: 10,
        callback: async ({ client, msg, message, args }) => {
            if (!args.length) return msg.reply('What should I look for? playvideo <search words>')
            await searchAndSend(client, msg, message, args.join(' '))
        },
    },
    ytvideo: {
        aliases: ['ytmp4'],
        category: 'Downloader',
        description: 'Download a YouTube video from its link',
        use: 'ytvideo <youtube link>',
        cooldown: 10,
        callback: async ({ client, msg, message, args }) => {
            const url = firstUrl(args.join(' '))
            if (!url) return msg.reply('Send a YouTube link: ytvideo https://youtu.be/...')
            await fromUrl(client, msg, message, url, 'youtube')
        },
    },
    instagram: {
        aliases: ['ig', 'igdl'],
        category: 'Downloader',
        description: 'Download a public Instagram post/reel video',
        use: 'instagram <link>',
        cooldown: 10,
        callback: async ({ client, msg, message, args }) => {
            const url = firstUrl(args.join(' '))
            if (!url) return msg.reply('Send an Instagram link: instagram https://www.instagram.com/reel/...')
            await fromUrl(client, msg, message, url, 'instagram')
        },
    },
    facebook: {
        aliases: ['fb', 'fbdl'],
        category: 'Downloader',
        description: 'Download a public Facebook video',
        use: 'facebook <link>',
        cooldown: 10,
        callback: async ({ client, msg, message, args }) => {
            const url = firstUrl(args.join(' '))
            if (!url) return msg.reply('Send a Facebook video link: facebook https://fb.watch/...')
            await fromUrl(client, msg, message, url, 'facebook')
        },
    },
    vv: {
        aliases: ['viewonce', 'rvo'],
        category: 'Downloader',
        description: 'Re-send a view-once photo/video/voice you can already see in this chat',
        use: 'vv (reply to a view-once message)',
        callback: async ({ client, msg, message }) => {
            if (!msg.quoted) return msg.reply('Reply to a view-once message with vv.')
            const f = findMedia(msg.quoted.message)
            if (!f) return msg.reply('The replied message has no media I can access. (WhatsApp does not give bots the content of every view-once message.)')
            if (!f.viewOnce) return msg.reply('That message is not a view-once message.')
            if (!f.node?.mediaKey) return msg.reply('This view-once media is no longer available to this account.')
            let buf: Buffer
            try {
                buf = await downloadFound(f, 50 * 1024 * 1024)
            } catch (e: any) {
                return msg.reply(`Could not open it: ${e?.message || 'the media is no longer available'}`)
            }
            const caption = f.node?.caption || ''
            if (f.kind === 'image') await client.sendMessage(msg.from, { image: buf, caption }, { quoted: message })
            else if (f.kind === 'video') await client.sendMessage(msg.from, { video: buf, caption }, { quoted: message })
            else if (f.kind === 'audio') await client.sendMessage(msg.from, { audio: buf, mimetype: 'audio/mp4', ptt: !!f.node?.ptt }, { quoted: message })
            else await msg.reply('Unsupported view-once media type.')
        },
    },
}
