import { ICommand } from '@constants'
import axios from 'axios'
import FormData from 'form-data'
import { normJid, targetsOf } from '../../lib/perm'
import { getBuf } from '../../lib/net'
import { downloadFound, mediaOf } from '../../lib/wa'
import { run, tmpFile, rm, withTemp } from '../../lib/media'
import fs from 'fs'

/** returns the picture URL, or a reason string when WhatsApp does not provide it */
export const fetchPicUrl = async (client, jid: string): Promise<{ url?: string; why?: string }> => {
    try {
        const url = await client.profilePictureUrl(jid, 'image')
        return url ? { url } : { why: 'no profile picture is set' }
    } catch (e: any) {
        const code = e?.data || e?.output?.statusCode
        if (code === 401 || code === 403 || /not-authorized/.test(String(e?.message))) return { why: 'the profile picture is hidden by their privacy settings' }
        if (code === 404 || /item-not-found/.test(String(e?.message))) return { why: 'no profile picture is set' }
        return { why: 'WhatsApp did not return the picture (' + (e?.message || 'unknown error') + ')' }
    }
}
const targetJid = (msg, args) => targetsOf(msg, args)[0] || (msg.isGroup ? msg.sender : msg.from)

const sendPic = async (client, msg, message, jid: string, label: string) => {
    const r = await fetchPicUrl(client, jid)
    if (!r.url) return msg.reply(`Cannot show ${label}: ${r.why}.`)
    const buf = await getBuf(r.url, 10 * 1024 * 1024, 30000).catch(() => null)
    if (!buf) return msg.reply('The picture URL could not be downloaded.')
    await client.sendMessage(msg.from, { image: buf, caption: `${label}\n${jid}` }, { quoted: message })
}

export const uploadCatbox = async (buf: Buffer, ext = 'jpg'): Promise<string> => {
    const form = new FormData()
    form.append('reqtype', 'fileupload')
    form.append('fileToUpload', buf, { filename: `shahzad.${ext}`, contentType: ext === 'png' ? 'image/png' : 'image/jpeg' })
    const r = await axios.post('https://catbox.moe/user/api.php', form, { headers: form.getHeaders(), timeout: 60000, maxBodyLength: 20 * 1024 * 1024 })
    const url = String(r.data).trim()
    if (!/^https:\/\/files\.catbox\.moe\/\S+$/.test(url)) throw new Error('upload rejected: ' + url.slice(0, 80))
    return url
}

export const multi: Record<string, ICommand> = {
    dp: {
        aliases: ['profilepic'],
        category: 'Utility',
        description: 'Profile picture of the replied/mentioned user (or yours)',
        use: 'dp [reply | @user | number]',
        cooldown: 3,
        callback: async ({ client, msg, message, args }) => sendPic(client, msg, message, targetJid(msg, args), 'Profile picture'),
    },
    pic: {
        category: 'Utility',
        description: 'Profile picture of a user by reply, mention or number',
        use: 'pic [reply | @user | number]',
        cooldown: 3,
        callback: async ({ client, msg, message, args }) => sendPic(client, msg, message, targetJid(msg, args), 'Profile picture'),
    },
    getpp: {
        category: 'Utility',
        description: 'Profile picture of the replied user',
        use: 'getpp (reply to a message)',
        cooldown: 3,
        callback: async ({ client, msg, message, args }) => {
            const t = targetsOf(msg, args)[0]
            if (!t) return msg.reply('Reply to a user\'s message (or mention them) with getpp.')
            await sendPic(client, msg, message, t, 'Profile picture')
        },
    },
    grouppic: {
        aliases: ['gpp'],
        category: 'Group',
        description: 'Profile picture of this group',
        groupOnly: true,
        cooldown: 3,
        callback: async ({ client, msg, message }) => sendPic(client, msg, message, msg.from, 'Group picture'),
    },
    piclink: {
        category: 'Utility',
        description: 'Upload a profile picture (or a replied image) to catbox.moe and return its real URL',
        use: 'piclink [reply to user or image | @user | number]',
        cooldown: 10,
        callback: async ({ client, msg, message, args }) => {
            let buf: Buffer | null = null
            let ext = 'jpg'
            const found = mediaOf(msg, message)
            if (found && found.kind === 'image') {
                buf = await downloadFound(found, 10 * 1024 * 1024)
                ext = /png/.test(found.mimetype || '') ? 'png' : 'jpg'
            } else {
                const jid = targetJid(msg, args)
                const r = await fetchPicUrl(client, jid)
                if (!r.url) return msg.reply(`Cannot get the picture: ${r.why}.`)
                buf = await getBuf(r.url, 10 * 1024 * 1024, 30000).catch(() => null)
            }
            if (!buf) return msg.reply('Could not download the picture.')
            try {
                const url = await uploadCatbox(buf, ext)
                await msg.reply(`Uploaded to catbox.moe:\n${url}`)
            } catch (e: any) {
                await msg.reply(`The image host rejected the upload: ${e?.message || 'unknown error'}`)
            }
        },
    },
    setpp: {
        aliases: ['setbotpp'],
        category: 'Owner',
        description: 'Set the bot\'s profile picture from a replied/attached image',
        use: 'setpp (reply to an image)',
        ownerOnly: true,
        callback: async ({ client, msg, message }) => {
            const found = mediaOf(msg, message)
            if (!found || found.kind !== 'image') return msg.reply('Reply to an image (or send one with the caption setpp).')
            const src = await downloadFound(found, 10 * 1024 * 1024)
            const out = tmpFile('jpg')
            try {
                const jpg = await withTemp(src, 'img', async (f) => {
                    await run('ffmpeg', ['-y', '-i', f, '-vf', 'scale=640:640:force_original_aspect_ratio=increase,crop=640:640', '-frames:v', '1', '-q:v', '3', out], 30000)
                    return fs.promises.readFile(out)
                })
                const me = normJid(client.user?.id || '')
                // same IQ Baileys' updateProfilePicture sends, with our own resize (no sharp/jimp needed)
                await (client as any).query({
                    tag: 'iq',
                    attrs: { to: 's.whatsapp.net', type: 'set', xmlns: 'w:profile:picture' },
                    content: [{ tag: 'picture', attrs: { type: 'image' }, content: jpg }],
                })
                await msg.reply(`Profile picture updated${me ? ` for ${me}` : ''}.`)
            } catch (e: any) {
                await msg.reply(`Could not update the profile picture: ${e?.message || 'unknown error'}`)
            } finally {
                rm(out)
            }
        },
    },
}
