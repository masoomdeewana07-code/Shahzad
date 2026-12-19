import { downloadContentFromMessage } from 'baileys-pair'

export type MediaKind = 'image' | 'video' | 'audio' | 'sticker' | 'document'
export interface FoundMedia {
    kind: MediaKind
    node: any
    viewOnce: boolean
    mimetype?: string
    seconds?: number
    gif?: boolean
}

const MAP: Record<string, MediaKind> = { imageMessage: 'image', videoMessage: 'video', audioMessage: 'audio', stickerMessage: 'sticker', documentMessage: 'document' }

const unwrap = (m: any): { m: any; viewOnce: boolean } => {
    let viewOnce = false
    let cur = m
    for (let i = 0; i < 4 && cur; i++) {
        if (cur.ephemeralMessage) cur = cur.ephemeralMessage.message
        else if (cur.viewOnceMessage) (viewOnce = true), (cur = cur.viewOnceMessage.message)
        else if (cur.viewOnceMessageV2) (viewOnce = true), (cur = cur.viewOnceMessageV2.message)
        else if (cur.viewOnceMessageV2Extension) (viewOnce = true), (cur = cur.viewOnceMessageV2Extension.message)
        else if (cur.documentWithCaptionMessage) cur = cur.documentWithCaptionMessage.message
        else break
    }
    return { m: cur, viewOnce }
}

/** find media in a raw proto message (unwrapping ephemeral / view-once wrappers) */
export const findMedia = (message: any): FoundMedia | null => {
    if (!message) return null
    const { m, viewOnce } = unwrap(message)
    if (!m) return null
    for (const key of Object.keys(m)) {
        const kind = MAP[key]
        if (!kind) continue
        const node = m[key]
        if (kind === 'document' && !/^(image|video|audio)\//.test(node?.mimetype || '')) continue
        return { kind, node, viewOnce: viewOnce || !!node?.viewOnce, mimetype: node?.mimetype, seconds: node?.seconds ? Number(node.seconds) : undefined, gif: !!node?.gifPlayback }
    }
    return null
}

/** media attached to the command message itself, else the replied-to message */
export const mediaOf = (msg: any, message: any): FoundMedia | null => findMedia(message?.message) || findMedia(msg.quoted?.message)

/** test hook: replaces the WhatsApp CDN download */
export const hooks: { download?: (node: any, kind: string) => Promise<Buffer> } = {}

export const downloadFound = async (f: FoundMedia, maxBytes = 50 * 1024 * 1024): Promise<Buffer> => {
    if (hooks.download) return hooks.download(f.node, f.kind)
    const declared = Number(f.node?.fileLength || 0)
    if (declared && declared > maxBytes) throw new Error(`File is too large (${(declared / 1048576).toFixed(1)} MB, limit ${(maxBytes / 1048576).toFixed(0)} MB)`)
    const stream: any = await downloadContentFromMessage(f.node, f.kind === 'document' ? ((f.mimetype || '').split('/')[0] as any) : (f.kind as any))
    const parts: Buffer[] = []
    let size = 0
    for await (const c of stream) {
        size += c.length
        if (size > maxBytes) throw new Error('File is too large')
        parts.push(Buffer.from(c))
    }
    const buf = Buffer.concat(parts)
    if (!buf.length) throw new Error('Could not download the media (it may have expired)')
    return buf
}

export const extFor = (f: FoundMedia) => {
    const mt = (f.mimetype || '').split(';')[0]
    const map: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/3gpp': '3gp', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/wav': 'wav' }
    return map[mt] || (f.kind === 'image' ? 'jpg' : f.kind === 'video' ? 'mp4' : f.kind === 'audio' ? 'ogg' : f.kind === 'sticker' ? 'webp' : 'bin')
}
