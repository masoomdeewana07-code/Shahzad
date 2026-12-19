import { ICommand } from '@constants'
import { audioFx, AudioFx, MediaError, validateMedia } from '../../lib/media'
import { getBuf, getJSON } from '../../lib/net'
import { cobalt, firstUrl, itunes, platformOf, ProviderError, ytId, ytSearch } from '../../lib/providers'
import { downloadFound, extFor, mediaOf } from '../../lib/wa'
import { fmtDuration } from '../../lib/perm'

const MAX_AUDIO = 30 * 1024 * 1024

const sendAudio = async (client, msg, message, buf: Buffer) => {
    const info = await validateMedia(buf, 'mp3').catch(() => null)
    if (!info || !info.hasAudio) return msg.reply('The downloaded file was not valid audio, so I did not send it.')
    await client.sendMessage(msg.from, { audio: buf, mimetype: 'audio/mpeg' }, { quoted: message })
}

/** search + deliver audio: full track from the configured provider, else the official 30s preview (clearly labeled) */
const songFlow = async (client, msg, message, query: string, withInfo: boolean) => {
    const hits = await ytSearch(query, 1).catch(() => [])
    const hit = hits[0]
    if (hit && withInfo) await msg.reply(`*${hit.title}*\n${hit.channel} • ${fmtDuration(hit.duration)}`)
    if (hit) {
        try {
            const r = await cobalt(`https://www.youtube.com/watch?v=${hit.id}`, true)
            const buf = await getBuf(r.url, MAX_AUDIO, 90000)
            return await sendAudio(client, msg, message, buf)
        } catch (e: any) {
            if (!(e instanceof ProviderError) || e.message !== 'NO_PROVIDER') {
                if (e instanceof ProviderError) await msg.reply(e.message)
                else await msg.reply('The full audio could not be downloaded.')
            }
        }
    }
    const t = await itunes(query)
    if (!t?.previewUrl) return msg.reply(hit ? `I found "${hit.title}" but no legal audio source is available to download it.` : 'No results found for that song.')
    const buf = await getBuf(t.previewUrl, 5 * 1024 * 1024, 30000)
    await msg.reply(`Full-track download is not configured (owner can set COBALT_API_URL). Sending the official 30-second preview of *${t.title}* by ${t.artist}.`)
    await sendAudio(client, msg, message, buf)
}

const fxCommand = (fx: AudioFx, name: string, desc: string, use: string): ICommand => ({
    category: 'Audio',
    description: desc,
    use,
    cooldown: 8,
    callback: async ({ client, msg, message, args }) => {
        const f = mediaOf(msg, message)
        if (!f || !['audio', 'video'].includes(f.kind)) return msg.reply(`Reply to an audio, voice note or video with *${name}*.`)
        let factor = 1.5
        if (fx === 'speed') {
            factor = parseFloat(args[0] || '1.5')
            if (!(factor >= 0.5 && factor <= 4)) return msg.reply('Speed must be between 0.5 and 4, e.g. speed 1.5')
        }
        try {
            const out = await audioFx(await downloadFound(f, 40 * 1024 * 1024), extFor(f), fx, factor)
            await client.sendMessage(msg.from, { audio: out, mimetype: 'audio/mpeg' }, { quoted: message })
        } catch (e: any) {
            if (e instanceof MediaError) return msg.reply(e.message)
            throw e
        }
    },
})

const toMp3: ICommand['callback'] = async ({ client, msg, message, args }) => {
    const f = mediaOf(msg, message)
    if (f && ['audio', 'video'].includes(f.kind)) {
        try {
            const out = await audioFx(await downloadFound(f, 40 * 1024 * 1024), extFor(f), 'mp3')
            return client.sendMessage(msg.from, { audio: out, mimetype: 'audio/mpeg' }, { quoted: message })
        } catch (e: any) {
            if (e instanceof MediaError) return msg.reply(e.message)
            throw e
        }
    }
    const q = args.join(' ').trim()
    if (!q) return msg.reply('Reply to a video/voice note to convert it to MP3, or give a song name.')
    await songFlow(client, msg, message, q, false)
}

export const multi: Record<string, ICommand> = {
    song: { aliases: ['music'], category: 'Audio', description: 'Search a song and send its audio', use: 'song <name>', cooldown: 10, callback: async ({ client, msg, message, args }) => (args.length ? songFlow(client, msg, message, args.join(' '), true) : msg.reply('Which song? song <name>')) },
    play: { category: 'Audio', description: 'Play a song: shows info then sends audio', use: 'play <name>', cooldown: 10, callback: async ({ client, msg, message, args }) => (args.length ? songFlow(client, msg, message, args.join(' '), true) : msg.reply('Which song? play <name>')) },
    playaudio: { category: 'Audio', description: 'Search and send audio only', use: 'playaudio <name>', cooldown: 10, callback: async ({ client, msg, message, args }) => (args.length ? songFlow(client, msg, message, args.join(' '), false) : msg.reply('Which song? playaudio <name>')) },
    audio: { category: 'Audio', description: 'Extract audio from a replied video, or search a song', use: 'audio (reply to video) | audio <name>', cooldown: 10, callback: toMp3 },
    mp3: { category: 'Audio', description: 'Convert a replied video/voice note to MP3', use: 'mp3 (reply to media)', cooldown: 10, callback: toMp3 },
    ytmp3: {
        aliases: ['yta'],
        category: 'Audio',
        description: 'Download audio from a YouTube link',
        use: 'ytmp3 <youtube link>',
        cooldown: 10,
        callback: async ({ client, msg, message, args }) => {
            const url = firstUrl(args.join(' '))
            if (!url || platformOf(url) !== 'youtube' || !ytId(url)) return msg.reply('Send a valid YouTube video link: ytmp3 https://youtu.be/...')
            try {
                const r = await cobalt(url, true)
                await sendAudio(client, msg, message, await getBuf(r.url, MAX_AUDIO, 90000))
            } catch (e: any) {
                if (e instanceof ProviderError) return msg.reply(e.message === 'NO_PROVIDER' ? 'No YouTube download provider is configured. The owner must set COBALT_API_URL.' : e.message)
                return msg.reply('The audio could not be downloaded.')
            }
        },
    },
    lyrics: {
        aliases: ['lirik'],
        category: 'Audio',
        description: 'Find song lyrics',
        use: 'lyrics <artist> - <title>  or  lyrics <song name>',
        cooldown: 8,
        callback: async ({ msg, args }) => {
            const q = args.join(' ').trim()
            if (!q) return msg.reply('Give a song: lyrics Coldplay - Yellow')
            let artist: string, title: string
            if (q.includes(' - ')) [artist, title] = q.split(' - ').map((s) => s.trim())
            else {
                const t = await itunes(q)
                if (!t) return msg.reply('Could not identify that song. Try: lyrics artist - title')
                ;({ artist, title } = t)
            }
            const j: any = await getJSON(`https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`, undefined, 25000).catch(() => null)
            if (!j?.lyrics) return msg.reply(`No lyrics found for "${title}" by ${artist}.`)
            const text = String(j.lyrics).replace(/\r/g, '').trim()
            await msg.reply(`*${title}* - ${artist}\n\n${text.length > 3500 ? text.slice(0, 3500) + '\n...' : text}`)
        },
    },
    bass: fxCommand('bass', 'bass', 'Boost the bass of a replied audio/video', 'bass (reply to audio)'),
    reverse: fxCommand('reverse', 'reverse', 'Play a replied audio backwards', 'reverse (reply to audio)'),
    speed: fxCommand('speed', 'speed', 'Change playback speed (0.5-4x)', 'speed 1.5 (reply to audio)'),
}
