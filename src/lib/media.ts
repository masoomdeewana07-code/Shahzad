import { spawn } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import crypto from 'crypto'

const TMP = path.join(os.tmpdir(), 'shahzad-md')
fs.mkdirSync(TMP, { recursive: true })

export const tmpFile = (ext: string) => path.join(TMP, crypto.randomBytes(8).toString('hex') + '.' + ext)
export const rm = (...files: string[]) => files.forEach((f) => fs.promises.unlink(f).catch(() => {}))

export class MediaError extends Error {}

export const run = (cmd: string, args: string[], timeout = 120000): Promise<string> =>
    new Promise((resolve, reject) => {
        const p = spawn(cmd, args)
        let out = ''
        let err = ''
        const t = setTimeout(() => (p.kill('SIGKILL'), reject(new MediaError('Conversion timed out'))), timeout)
        p.stdout.on('data', (d) => (out += d))
        p.stderr.on('data', (d) => (err += d))
        p.on('error', (e: any) => (clearTimeout(t), reject(new MediaError(e.code === 'ENOENT' ? `${cmd} is not installed on the server` : e.message))))
        p.on('close', (code) => {
            clearTimeout(t)
            code === 0 ? resolve(out) : reject(new MediaError('Conversion failed: ' + err.split('\n').filter(Boolean).slice(-2).join(' ')))
        })
    })

export const hasFfmpeg = () => run('ffmpeg', ['-version'], 5000).then(() => true).catch(() => false)

export interface Probe {
    duration: number
    hasVideo: boolean
    hasAudio: boolean
    width: number
    height: number
}
export const probe = async (file: string): Promise<Probe> => {
    const out = await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], 20000).catch(() => {
        throw new MediaError('Unsupported or corrupt media file')
    })
    const j = JSON.parse(out)
    const v = (j.streams || []).find((s) => s.codec_type === 'video')
    return {
        duration: Number(j.format?.duration || v?.duration || 0),
        hasVideo: !!v,
        hasAudio: (j.streams || []).some((s) => s.codec_type === 'audio'),
        width: v?.width || 0,
        height: v?.height || 0,
    }
}

/** run fn on a temp copy of buf, always cleaning up */
export const withTemp = async <T>(buf: Buffer, ext: string, fn: (file: string) => Promise<T>): Promise<T> => {
    const f = tmpFile(ext)
    await fs.promises.writeFile(f, buf)
    try {
        return await fn(f)
    } finally {
        rm(f)
    }
}

export const MAX_STICKER_BYTES = 1000 * 1024 // WhatsApp rejects animated stickers much over ~1MB
export const MAX_ANIMATED_SECONDS = 10

/** build the WhatsApp sticker EXIF chunk (pack name / author) */
export const stickerExif = (pack: string, author: string, emojis: string[] = ['😀']) => {
    const json = Buffer.from(JSON.stringify({ 'sticker-pack-id': crypto.randomBytes(16).toString('hex'), 'sticker-pack-name': pack, 'sticker-pack-publisher': author, emojis }), 'utf-8')
    const head = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00])
    head.writeUIntLE(json.length, 14, 4)
    return Buffer.concat([head, json])
}

/** inject EXIF into a WebP (extended format) */
export const injectExif = (webp: Buffer, exif: Buffer): Buffer => {
    if (webp.toString('ascii', 0, 4) !== 'RIFF' || webp.toString('ascii', 8, 12) !== 'WEBP') throw new MediaError('Not a WebP image')
    const chunks: { id: string; data: Buffer }[] = []
    let off = 12
    while (off + 8 <= webp.length) {
        const id = webp.toString('ascii', off, off + 4)
        const size = webp.readUInt32LE(off + 4)
        chunks.push({ id, data: webp.subarray(off + 8, off + 8 + size) })
        off += 8 + size + (size % 2)
    }
    let vp8x = chunks.find((c) => c.id === 'VP8X')
    const rest = chunks.filter((c) => c.id !== 'VP8X' && c.id !== 'EXIF')
    if (!vp8x) {
        const img = rest.find((c) => ['VP8 ', 'VP8L'].includes(c.id))
        if (!img) throw new MediaError('Unsupported WebP')
        let w = 0,
            h = 0
        if (img.id === 'VP8 ') (w = img.data.readUInt16LE(6) & 0x3fff), (h = img.data.readUInt16LE(8) & 0x3fff)
        else {
            const b = img.data.readUInt32LE(1)
            ;(w = (b & 0x3fff) + 1), (h = ((b >> 14) & 0x3fff) + 1)
        }
        const d = Buffer.alloc(10)
        d.writeUIntLE(w - 1, 4, 3)
        d.writeUIntLE(h - 1, 7, 3)
        vp8x = { id: 'VP8X', data: d }
    }
    vp8x.data = Buffer.from(vp8x.data)
    vp8x.data[0] |= 0x08 // EXIF flag
    const parts: Buffer[] = []
    const push = (id: string, data: Buffer) => {
        const h = Buffer.alloc(8)
        h.write(id, 0, 'ascii')
        h.writeUInt32LE(data.length, 4)
        parts.push(h, data)
        if (data.length % 2) parts.push(Buffer.alloc(1))
    }
    push('VP8X', vp8x.data)
    for (const c of rest) push(c.id, c.data)
    push('EXIF', exif)
    const body = Buffer.concat(parts)
    const hdr = Buffer.alloc(12)
    hdr.write('RIFF', 0, 'ascii')
    hdr.writeUInt32LE(body.length + 4, 4)
    hdr.write('WEBP', 8, 'ascii')
    return Buffer.concat([hdr, body])
}

export interface StickerOpts {
    pack: string
    author: string
    animated?: boolean
    crop?: boolean
}

/** image/video/gif buffer -> WebP sticker (512x512) with metadata */
export const toSticker = async (input: Buffer, ext: string, o: StickerOpts): Promise<Buffer> => {
    const inF = tmpFile(ext)
    const outF = tmpFile('webp')
    await fs.promises.writeFile(inF, input)
    try {
        const info = await probe(inF)
        if (!info.hasVideo) throw new MediaError('The file has no image or video stream')
        const animated = o.animated ?? info.duration > 0.2
        if (animated && info.duration > 30) throw new MediaError(`Video is too long (${Math.round(info.duration)}s). Maximum for stickers is ${MAX_ANIMATED_SECONDS}s of playback; send a clip under 30s and it will be trimmed.`)
        const scale = o.crop === false ? "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000" : 'scale=512:512:force_original_aspect_ratio=increase,crop=512:512'
        const attempts = animated ? [{ fps: 15, q: 50 }, { fps: 12, q: 35 }, { fps: 10, q: 25 }, { fps: 8, q: 15 }] : [{ fps: 0, q: 80 }]
        let result: Buffer | null = null
        for (const a of attempts) {
            const vf = animated ? `fps=${a.fps},${scale},format=rgba` : `${scale},format=rgba`
            const args = ['-y', '-i', inF, ...(animated ? ['-t', String(MAX_ANIMATED_SECONDS), '-loop', '0', '-an', '-vsync', '0'] : ['-frames:v', '1']), '-vf', vf, '-c:v', 'libwebp', '-lossless', '0', '-quality', String(a.q), '-compression_level', '6', '-preset', 'default', outF]
            await run('ffmpeg', args)
            result = injectExif(await fs.promises.readFile(outF), stickerExif(o.pack, o.author))
            if (!animated || result.length <= MAX_STICKER_BYTES) break
        }
        if (!result) throw new MediaError('Conversion produced no output')
        if (result.length > MAX_STICKER_BYTES && animated) throw new MediaError('Sticker is still over 1 MB after compression. Use a shorter or simpler clip.')
        return result
    } finally {
        rm(inF, outF)
    }
}

/** sticker (webp) -> png (static) or mp4 (animated) */
export const stickerToMedia = async (webp: Buffer): Promise<{ buffer: Buffer; kind: 'image' | 'video' }> => {
    const animated = webp.includes(Buffer.from('ANIM'))
    const inF = tmpFile('webp')
    const outF = tmpFile(animated ? 'mp4' : 'png')
    await fs.promises.writeFile(inF, webp)
    try {
        if (animated) {
            // ffmpeg's webp decoder lacks animation support in some builds; try it, report clearly if not
            await run('ffmpeg', ['-y', '-i', inF, '-movflags', 'faststart', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', outF]).catch(() => {
                throw new MediaError('Animated sticker conversion is not supported by the installed ffmpeg build')
            })
        } else await run('ffmpeg', ['-y', '-i', inF, '-frames:v', '1', outF])
        return { buffer: await fs.promises.readFile(outF), kind: animated ? 'video' : 'image' }
    } finally {
        rm(inF, outF)
    }
}

export const stickerInfo = (webp: Buffer) => {
    const out: any = { size: webp.length, animated: webp.includes(Buffer.from('ANIM')) }
    let off = 12
    while (off + 8 <= webp.length) {
        const id = webp.toString('ascii', off, off + 4)
        const size = webp.readUInt32LE(off + 4)
        const data = webp.subarray(off + 8, off + 8 + size)
        if (id === 'VP8X') (out.width = data.readUIntLE(4, 3) + 1), (out.height = data.readUIntLE(7, 3) + 1)
        if (id === 'EXIF') {
            const s = data.toString('utf-8')
            const a = s.indexOf('{'),
                b = s.lastIndexOf('}')
            try {
                const j = JSON.parse(s.slice(a, b + 1))
                out.pack = j['sticker-pack-name']
                out.author = j['sticker-pack-publisher']
                out.emojis = j.emojis
            } catch {}
        }
        off += 8 + size + (size % 2)
    }
    return out
}

export type AudioFx = 'bass' | 'reverse' | 'speed' | 'mp3'
export const audioFx = async (input: Buffer, ext: string, fx: AudioFx, factor = 1.5): Promise<Buffer> => {
    const inF = tmpFile(ext)
    const outF = tmpFile('mp3')
    await fs.promises.writeFile(inF, input)
    try {
        const info = await probe(inF)
        if (!info.hasAudio) throw new MediaError('The file has no audio track')
        if (info.duration > 600) throw new MediaError('Audio is longer than 10 minutes')
        const filters: string[] = []
        if (fx === 'bass') filters.push('bass=g=15:f=110:w=0.6', 'volume=0.8')
        if (fx === 'reverse') filters.push('areverse')
        if (fx === 'speed') {
            let f = factor
            while (f > 2) filters.push('atempo=2.0'), (f /= 2)
            while (f < 0.5) filters.push('atempo=0.5'), (f /= 0.5)
            filters.push(`atempo=${f}`)
        }
        const args = ['-y', '-i', inF, '-vn', ...(filters.length ? ['-af', filters.join(',')] : []), '-ar', '44100', '-ac', '2', '-b:a', '128k', outF]
        await run('ffmpeg', args)
        return await fs.promises.readFile(outF)
    } finally {
        rm(inF, outF)
    }
}

/** ensure a downloaded file is a valid playable video; remux to mp4 h264/aac for WhatsApp */
export const normalizeVideo = async (input: Buffer, ext = 'mp4'): Promise<Buffer> => {
    const inF = tmpFile(ext)
    const outF = tmpFile('mp4')
    await fs.promises.writeFile(inF, input)
    try {
        const info = await probe(inF)
        if (!info.hasVideo) throw new MediaError('Downloaded file is not a video')
        await run('ffmpeg', ['-y', '-i', inF, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:a', 'aac', '-movflags', 'faststart', outF], 240000)
        return await fs.promises.readFile(outF)
    } finally {
        rm(inF, outF)
    }
}

export const validateMedia = async (buf: Buffer, ext: string) => withTemp(buf, ext, probe)
