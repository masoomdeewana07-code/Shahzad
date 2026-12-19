import fs from 'fs'
import path from 'path'
import axios from 'axios'

/** Official SHAHZAD MD identity. The channel JID is a newsletter id, NOT a personal JID. */
export const BRAND = {
    botName: 'SHAHZAD MD',
    ownerName: 'Shahzad Zakhmi 007',
    version: '007 V2.0',
    prefix: '.',
    menuDpUrl: process.env.MENU_DP_URL || 'https://raw.githubusercontent.com/masoomdeewana07-code/Shahzad/refs/heads/master/design_02_panel_2.png',
    channel: {
        name: 'Shahzad Zakhmi',
        jid: '120363412390960714@newsletter',
        link: 'https://whatsapp.com/channel/0029Vb9kgmeld7nQ2BCcte22',
    },
} as const

const DATA = process.env.DATA_DIR || (process.env.RAILWAY_VOLUME_MOUNT_PATH ? path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH, 'botdata') : path.resolve('botdata'))
const CACHE = path.join(DATA, 'menu-dp.png')
const BUNDLED = path.resolve('public', 'menu-dp.png') // copy of the same official image shipped with the repo
const TTL = 6 * 3600 * 1000
let mem: { buf: Buffer; at: number; source: string } | null = null

const isImage = (b: Buffer) => b.length > 1000 && ((b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG') || (b[0] === 0xff && b[1] === 0xd8) || b.toString('ascii', 8, 12) === 'WEBP')

/**
 * The official menu picture: fetched from the supplied URL, cached in memory and on disk.
 * Falls back to the last good download, then to the bundled copy of the same image; null only if all fail.
 */
export const getMenuDp = async (): Promise<{ buf: Buffer; source: 'live' | 'cache' | 'bundled' } | null> => {
    if (mem && Date.now() - mem.at < TTL) return { buf: mem.buf, source: mem.source as any }
    try {
        const r = await axios.get(BRAND.menuDpUrl, { responseType: 'arraybuffer', timeout: 15000, maxContentLength: 8 * 1024 * 1024 })
        const buf = Buffer.from(r.data)
        if (!isImage(buf)) throw new Error('not an image')
        mem = { buf, at: Date.now(), source: 'live' }
        fs.promises.mkdir(DATA, { recursive: true }).then(() => fs.promises.writeFile(CACHE, buf)).catch(() => {})
        return { buf, source: 'live' }
    } catch {
        for (const [file, source] of [[CACHE, 'cache'], [BUNDLED, 'bundled']] as const) {
            try {
                const buf = await fs.promises.readFile(file)
                if (isImage(buf)) {
                    mem = { buf, at: Date.now() - TTL + 60000, source } // retry the live URL in a minute
                    return { buf, source }
                }
            } catch {}
        }
        return null
    }
}
export const resetMenuDpCache = () => (mem = null)
