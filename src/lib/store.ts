import fs from 'fs'
import path from 'path'

/**
 * Small persistent JSON store (no database needed). Lives on the Railway volume when one is mounted.
 */
const DIR = process.env.DATA_DIR || (process.env.RAILWAY_VOLUME_MOUNT_PATH ? path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH, 'botdata') : path.resolve('botdata'))
const FILE = path.join(DIR, 'settings.json')

export const FEATURES = ['react', 'autoreact', 'welcome', 'antilink'] as const
export type Feature = typeof FEATURES[number]

export interface ChatSettings {
    antilink?: boolean
    welcome?: boolean
    mute?: boolean
    react?: boolean
    autoreact?: boolean
    warns?: Record<string, number>
}

interface Data {
    prefix?: string
    botName?: string
    /** master switches controlled by .onall / .offall */
    features: Record<Feature, boolean>
    chats: Record<string, ChatSettings>
    usage: Record<string, number>
}

let data: Data = { features: { react: true, autoreact: true, welcome: true, antilink: true }, chats: {}, usage: {} }
let timer: NodeJS.Timeout | null = null

try {
    fs.mkdirSync(DIR, { recursive: true })
    if (fs.existsSync(FILE)) {
        const d = JSON.parse(fs.readFileSync(FILE, 'utf-8'))
        data = { ...data, ...d, features: { ...data.features, ...(d.features || {}) } }
    }
} catch (e: any) {
    console.log('[store] could not load settings:', e?.message)
}

export const flush = () => {
    if (timer) clearTimeout(timer), (timer = null)
    try {
        const tmp = FILE + '.tmp'
        fs.writeFileSync(tmp, JSON.stringify(data, null, 2))
        fs.renameSync(tmp, FILE)
    } catch (e: any) {
        console.log('[store] save failed:', e?.message)
    }
}
const save = () => {
    if (!timer) timer = setTimeout(flush, 300)
}

export const getPrefix = () => data.prefix || process.env.PREFIX || '.'
export const getBotName = () => 'SHAHZAD MD'
export const setPrefix = (p: string) => ((data.prefix = p), save())
export const setBotName = (n: string) => ((data.botName = n), save())

export const chat = (jid: string): ChatSettings => data.chats[jid] || (data.chats[jid] = {})
export const peekChat = (jid: string): ChatSettings => data.chats[jid] || {}
export const setChat = (jid: string, patch: Partial<ChatSettings>) => {
    Object.assign(chat(jid), patch)
    save()
}
export const featureMaster = (f: Feature) => data.features[f] !== false
export const setAllFeatures = (on: boolean) => {
    for (const f of FEATURES) data.features[f] = on
    save()
}
export const featureStates = () => ({ ...data.features })
/** a feature is effective only when the master switch AND the chat switch are on */
/** reactions to commands are on by default; every other feature is opt-in per chat */
export const isActive = (jid: string, f: Feature) => featureMaster(f) && (f === 'react' ? peekChat(jid).react !== false : !!peekChat(jid)[f])

export const addWarn = (group: string, user: string) => {
    const c = chat(group)
    c.warns = c.warns || {}
    c.warns[user] = (c.warns[user] || 0) + 1
    save()
    return c.warns[user]
}
export const getWarns = (group: string, user: string) => peekChat(group).warns?.[user] || 0
export const resetWarns = (group: string, user: string) => {
    const c = chat(group)
    if (c.warns) delete c.warns[user]
    save()
}
export const allWarns = (group: string) => peekChat(group).warns || {}
export const bumpUsage = (cmd: string) => {
    data.usage[cmd] = (data.usage[cmd] || 0) + 1
    save()
}
export const usage = () => data.usage
export const chatCount = () => Object.keys(data.chats).length
process.on('exit', flush)
