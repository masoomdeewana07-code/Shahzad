import axios from 'axios'
import { Client } from 'youtubei'
import { getJSON, hostOf } from './net'

const yt = new Client()

export class ProviderError extends Error {}

export const HOSTS = {
    tiktok: ['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com', 'm.tiktok.com'],
    youtube: ['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'],
    instagram: ['instagram.com', 'instagr.am'],
    facebook: ['facebook.com', 'm.facebook.com', 'fb.watch', 'fb.com', 'web.facebook.com'],
}
export type Platform = keyof typeof HOSTS
export const platformOf = (url: string): Platform | null => {
    const h = hostOf(url)
    if (!h) return null
    for (const [p, hosts] of Object.entries(HOSTS)) if (hosts.some((x) => h === x || h.endsWith('.' + x))) return p as Platform
    return null
}
export const firstUrl = (text: string) => text.match(/https?:\/\/[^\s]+/i)?.[0]

export interface TikTokResult {
    video: string
    title: string
    author: string
    duration: number
    music?: string
}
export const tiktok = async (url: string): Promise<TikTokResult> => {
    let j: any
    try {
        j = await getJSON('https://www.tikwm.com/api/', { url, hd: 1 }, 25000)
    } catch {
        throw new ProviderError('The TikTok download service is unreachable right now. Try again later.')
    }
    if (!j || j.code !== 0 || !j.data) {
        const why = String(j?.msg || '')
        throw new ProviderError(/private|unavailable|not exist|removed|deleted|invalid|Url parsing/i.test(why) ? 'That TikTok is private, removed or unavailable.' : `TikTok could not be fetched${why ? ': ' + why : ''}.`)
    }
    const d = j.data
    if (!d.play && !d.hdplay) throw new ProviderError('That link has no downloadable video (it may be a photo post).')
    return { video: d.hdplay || d.play, title: d.title || '', author: d.author?.unique_id || '', duration: d.duration || 0, music: d.music }
}

export interface YtItem {
    id: string
    title: string
    channel: string
    duration: number
}
export const ytSearch = async (q: string, limit = 5): Promise<YtItem[]> => {
    const res: any = await yt.search(q, { type: 'video' })
    const items: any[] = res?.items || res || []
    return items.slice(0, limit).map((v) => ({ id: v.id, title: v.title, channel: v.channel?.name || '', duration: Number(v.duration) || 0 }))
}
export const ytId = (url: string) => /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|shorts|e(?:mbed)?|live)\/|.*[?&]v=)|youtu\.be\/)([\w-]{11})/.exec(url)?.[1]

/**
 * Generic downloader through a Cobalt-compatible API (self-hosted or hosted).
 * Configure COBALT_API_URL (+ COBALT_API_KEY if the instance needs one).
 */
export const cobalt = async (url: string, audio = false): Promise<{ url: string; filename?: string }> => {
    const api = process.env.COBALT_API_URL
    if (!api) throw new ProviderError('NO_PROVIDER')
    const headers: any = { Accept: 'application/json', 'Content-Type': 'application/json' }
    if (process.env.COBALT_API_KEY) headers.Authorization = `Api-Key ${process.env.COBALT_API_KEY}`
    let res
    try {
        res = await axios.post(api, { url, downloadMode: audio ? 'audio' : 'auto', audioFormat: 'mp3', videoQuality: '720' }, { headers, timeout: 30000, validateStatus: () => true })
    } catch {
        throw new ProviderError('The download provider is unreachable.')
    }
    const d = res.data || {}
    if (d.status === 'tunnel' || d.status === 'redirect') return { url: d.url, filename: d.filename }
    const code = String(d.error?.code || '')
    if (/private|login|age|unavailable|not\.found|content/i.test(code)) throw new ProviderError('That content is private, age-restricted or unavailable, so it cannot be downloaded.')
    throw new ProviderError(`The download provider refused this link${code ? ` (${code})` : ''}.`)
}

export interface Track {
    title: string
    artist: string
    previewUrl?: string
    artwork?: string
}
/** official 30-second preview from the iTunes Search API (no key needed) */
export const itunes = async (q: string): Promise<Track | null> => {
    const j: any = await getJSON('https://itunes.apple.com/search', { term: q, media: 'music', limit: 1 }, 15000).catch(() => null)
    const r = typeof j === 'string' ? JSON.parse(j) : j
    const t = r?.results?.[0]
    return t ? { title: t.trackName, artist: t.artistName, previewUrl: t.previewUrl, artwork: t.artworkUrl100 } : null
}
