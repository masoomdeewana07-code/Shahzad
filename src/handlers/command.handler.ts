import { MessageUpsertType, WAMessage, WASocket } from 'baileys-pair'
import { commands, cooldown, groupRent, startMessage } from '@constants'
import { MessageError, serialize } from '@utils/serialize.utils'
import * as dotenv from 'dotenv'
import { GlobSync } from 'glob'
import chalk from 'chalk'
import { watch } from 'fs'
import path from 'path'
import fs from 'fs'
import { IMessage, MessageSerialize, IGroupModel, IUserModel, ICommand } from '@constants'
import mongoose from 'mongoose'
import { getPrefix, getBotName, isActive, peekChat, bumpUsage } from '../lib/store'
import { isOwner, isAdminOf } from '../lib/perm'
import { emojiFor, firstReaction, isStatefulToggle, SELF_REACTING } from '../lib/reactions'
import { addRentGroup, findGroup } from '@utils/group.utils'
import toMS from 'ms'
import { expUpdate, findUser, setAfk } from '@utils/user.utils'
import { groupMongo } from '@schema'
import { getJson, postJson, sleep, uploaderAPI, waparse } from '@utils/helper.utils'
import { leaveGroupCron } from '@utils/cron.utils'
import { lolhuman, botname, link_group, footer } from '@config'
import afk from '../data/afk.json'
dotenv.config()

const gRent: groupRent = require('../data/g.json')
const rendemCode = require('../data/rendem.json')
const textMessage = JSON.parse(fs.readFileSync('./message.json', 'utf-8'))

const mongoReady = () => mongoose.connection.readyState === 1
const defaultGroup = (id: string): IGroupModel => ({ id, safe: false, safelinkgroup: false, safelink: false, ban: false, mute: false, actived: true, expired: null, trial: false, new: true, leave: false } as any)
const defaultUser = (sender: string): IUserModel => ({ sender, banned: false, premium: false, admin: false, owner: false, limit: 0, limitRequest: 1e9, level: 1, exp: 0 } as any)
const lastAutoReact = new Map<string, number>()
const AUTOREACTIONS = ['👍', '❤️', '🔥', '😂', '😮', '🙏', '👏', '🎉']

export class CommandHandler {
    async messageHandler(m: { messages: WAMessage[]; type: MessageUpsertType }, client: WASocket) {
        try {
            await this.handle(m, client)
        } catch (e: any) {
            console.log(chalk.whiteBright('├'), chalk.keyword('red')('[ ERROR ]'), 'message handler:', e?.message || e)
        }
    }

    private async handle(m: { messages: WAMessage[]; type: MessageUpsertType }, client: WASocket) {
        const message = m.messages[0]
        if (m.type !== 'notify') return
        if (message.key && message.key.remoteJid === 'status@broadcast') return
        if (!message.message) return

        const msg = await serialize(message, client)

        const prefix = getPrefix()
        const { from, sender, isGroup, body } = msg

        let shortMessage: IMessage = sender.startsWith('62') ? textMessage.ind : textMessage.eng

        const db = mongoReady()
        const Group: IGroupModel = msg.isGroup ? (db ? await findGroup(msg.from) : defaultGroup(msg.from)) : null
        if (Group && !db) Group.mute = false
        const isBotAdmin = msg.typeCheck.isSticker || !msg.isGroup ? null : isAdminOf(msg.groupMetadata, msg.myId) ? 'admin' : null
        const isSenderAdmin = msg.typeCheck.isSticker || !msg.isGroup ? null : isAdminOf(msg.groupMetadata, msg.sender) ? 'admin' : null
        const senderIsOwner = isOwner(sender, msg.myId)
        if (isGroup && Group?.ban) return
        if (Group && isGroup && db && process.env.RENT_MODE === 'true') await checkRendem(client, msg)

        if (!msg.isSelf) {
            if (await antilinkgroup(client, msg, message, isBotAdmin, isSenderAdmin, senderIsOwner)) return
            if (db && Group) await antinsfw(msg, Group)
            if (db) await afkHandler(msg)
        }

        // legacy rental/trial flow only runs when explicitly enabled
        if (process.env.RENT_MODE === 'true' && db && isGroup && Group && !Group?.new && !Group?.trial) {
            let s = []
            await groupMongo.findOneAndUpdate({ id: from }, { $set: { new: true } })
            for (let i of msg.groupMetadata.participants) s.push(i.id)
            await client.sendMessage(from, { text: t.join('\n\n'), mentions: s })
            await addRentGroup(from, '7d')
        }

        if (msg.type === 'protocolMessage' || msg.type === 'senderKeyDistributionMessage' || !msg.type) return
        const args = body ? body.trim().split(/ +/).slice(1) : []
        const command = body ? (body.startsWith(prefix) ? body.slice(prefix.length).trim().split(/ +/).shift().toLowerCase() : null) : null
        const getCommand = command ? commands.get(command) || commands.find((v) => v.aliases && v.aliases.includes(command)) : undefined

        if (body === 'prefix' && !msg.isSelf) return msg.reply('Prefix: ' + prefix)

        // Auto reaction: never on commands, never on our own messages, throttled per chat, so it cannot loop
        if (!getCommand && !msg.isSelf && body !== undefined && !body.startsWith(prefix) && isActive(from, 'autoreact')) {
            const last = lastAutoReact.get(from) || 0
            if (Date.now() - last > 5000) {
                lastAutoReact.set(from, Date.now())
                client.sendMessage(from, { react: { text: AUTOREACTIONS[Math.floor(Math.random() * AUTOREACTIONS.length)], key: message.key } }).catch(() => {})
            }
        }

        const now: number = Date.now()
        const cdStartMessage = 43200 * 1000
        const getTime = startMessage.get(msg.from)
        const timestamps = cooldown.get(msg.from)
        const cdAmount: number = (getCommand?.cooldown || 3) * 1000

        if (getCommand) {
            if (msg.isSelf && !senderIsOwner) return
            let User: IUserModel = db ? await findUser(msg.sender) : defaultUser(msg.sender)
            User.owner = senderIsOwner || !!User.owner
            const deny = (text: string) => {
                if (isActive(from, 'react') && firstReaction(message.key.id)) client.sendMessage(from, { react: { text: '🚫', key: message.key } }).catch(() => {})
                return msg.reply(text)
            }
            if (msg.isGroup && peekChat(from).mute && !isSenderAdmin && !senderIsOwner) return
            if (User?.banned) return msg.reply(shortMessage.isBan)
            if (getCommand?.premiumOnly && !User.premium && !User.owner) return msg.reply(shortMessage.isPrem)
            if ((getCommand?.adminGroup || getCommand?.groupOnly || getCommand?.isBotAdmin) && !msg.isGroup) return msg.reply('This command can only be used in groups.')
            if (getCommand?.privateOnly && msg.isGroup) return msg.reply(shortMessage.privateOnly)
            if (getCommand?.isAdminBot && !User.admin && !User.owner) return msg.reply(shortMessage.adminOnly)
            if (getCommand?.ownerOnly && !User.owner) return deny('This command is only for the bot owner.')
            if (getCommand?.maintenance && !User.owner && !User.admin) return msg.reply(shortMessage.maintenance)
            if (getCommand?.adminGroup && !isSenderAdmin && !User.owner && !User.admin) return deny('Only group admins can use this command.')
            if (getCommand?.isBotAdmin && !isBotAdmin) return deny('Make me a group admin first, then try again.')
            if (getCommand?.nsfw) {
                if (isGroup && Group.safe) return msg.reply(shortMessage.group.antinsfw)
                if (!User.age) return msg.reply(shortMessage.register.setAge)
                if (User.age < 16) return msg.reply(shortMessage.nsfw)
            }
            if (db && getCommand?.consume && User.limit > User.limitRequest && !User.owner) return msg.reply(shortMessage.needlimit)

            const command_log = [chalk.whiteBright('├'), chalk.keyword('aqua')(`[ ${msg.isGroup ? ' GROUP ' : 'PRIVATE'} ]`), msg.body.substr(0, 50).replace(/\n/g, ''), chalk.greenBright('from'), chalk.yellow(msg.senderNumber)]
            if (timestamps && !User.owner) {
                const expiration = timestamps + cdAmount
                if (now < expiration) {
                    const timeLeft = (expiration - now) / 1000
                    return await client.sendMessage(msg.from, { text: `Cooldown applies, please wait another _${timeLeft.toFixed(1)} second(s)_` })
                }
            }
            if (!User.admin && !User.owner && !User.premium) {
                cooldown.set(msg.from, now)
                setTimeout(() => cooldown.delete(msg.from), cdAmount)
            }
            console.log(...command_log)
            bumpUsage(getCommand['__name'] || command)
            const cname: string = getCommand['__name'] || command
            const stateful = isStatefulToggle(cname, args[0])
            const sendReact = (text: string) => client.sendMessage(from, { react: { text, key: message.key } }).catch(() => {})
            // one reaction on the command message itself; toggle commands react after they ran (state-dependent)
            if (!stateful && !SELF_REACTING.has(cname) && isActive(from, 'react') && firstReaction(message.key.id)) sendReact(emojiFor(cname, getCommand.category))

            let ok = true
            try {
                await getCommand.callback({ client, message, msg, command, prefix, args, shortMessage, User, Group })
                if (db) await expUpdate({ msg, toAdd: { exp: +5, limit: +(getCommand.consume || 0), totalRequest: +1, dayRequest: +1 } }).catch(() => {})
            } catch (error: any) {
                ok = false
                if (error instanceof MessageError) console.log(chalk.whiteBright('├'), chalk.keyword('red')(`[ ERROR ]`), error.message)
                else {
                    console.log(error)
                    await msg.reply(`Something went wrong running ${prefix}${command}: ${error?.message || 'unknown error'}`, true).catch(() => {})
                }
            }
            if (!ok) {
                if (isActive(from, 'react')) sendReact('❌')
            } else if (stateful && (cname === 'react' || isActive(from, 'react')) && firstReaction(message.key.id)) sendReact(emojiFor(cname, getCommand.category, args[0]))
        } else {
            if (msg.isGroup || msg.isSelf || command) return
            if (getTime && Date.now() < getTime + cdStartMessage) return
            startMessage.set(msg.from, now)
            setTimeout(() => startMessage.delete(msg.from), cdStartMessage)
            await client.sendMessage(from, { text: `Hi, I'm *${getBotName()}*. Send *${prefix}menu* to see what I can do.` })
        }
    }

    getAllFiles(directory: string) {
        let pathFiles = new GlobSync(path.join(directory, '*.ts')).found
        pathFiles.push(...new GlobSync(path.join(directory, '*', '*.ts')).found)
        pathFiles.push(...new GlobSync(path.join(directory, '*', '*', '*.ts')).found)
        pathFiles = pathFiles.filter((v) => v.endsWith('.ts'))
        return pathFiles.map((file) => ({ basename: path.basename(file, '.ts').toLowerCase(), file }))
    }

    /** register every command; a file may export `multi` (name -> command) or a default command named after the file */
    registerCommand() {
        if (commands.size > 0) return // already registered by another socket
        const taken = new Set<string>()
        const claim = (name: string, who: string) => {
            if (taken.has(name)) return console.log(chalk.whiteBright('├'), chalk.keyword('yellow')('[ CONFLICT ]'), `"${name}" (${who}) already registered, skipped`), false
            taken.add(name)
            return true
        }
        const add = (name: string, cmd: ICommand, file: string) => {
            if (!cmd || typeof cmd !== 'object' || typeof cmd.callback !== 'function') return console.log(chalk.whiteBright('├'), chalk.keyword('red')('[  ERROR  ]'), `${name} in ${path.basename(file)} has no callback`)
            if (!claim(name, file)) return
            cmd.aliases = (cmd.aliases || []).filter((a) => claim(a, `${name} alias`))
            cmd['__name'] = name
            cmd['__file'] = file
            commands.set(name, cmd)
        }
        const files = this.getAllFiles(path.join(__dirname, '../', 'commands'))
        // new core commands win over legacy ones on any name clash
        files.sort((x, y) => Number(y.file.includes('/core/')) - Number(x.file.includes('/core/')))
        for (let { basename, file } of files) {
            let mod: any
            try {
                mod = require(file)
            } catch (e: any) {
                console.log(chalk.whiteBright('├'), chalk.keyword('red')('[  ERROR  ]'), `cannot load ${basename}: ${e?.message}`)
                continue
            }
            if (mod.multi) for (const [name, cmd] of Object.entries<ICommand>(mod.multi)) add(name.toLowerCase(), cmd, file)
            else if (mod.default) add(basename, mod.default, file)
        }
        console.log(chalk.whiteBright('├'), chalk.keyword('aqua')('[  STATS  ]'), `registered ${commands.size} commands`)
    }
}

const t = [
    `hello i'm ${botname} 🐱👋🏻`,
    `This group ID is automatically saved to the database👨🏼‍💻`,
    `We provide a trial period for using bots within 7 days, within 7 days the bot will automatically leave the group, if you want to extend the bot usage period, please rent a bot by contacting the admin`,
    `*Rental price*\n• 2 day / IDR: 1k\n• 2 Weeks / IDR: 5k\n• 1 Month / IDR: 10k\n• 3 Month / IDR: 25k`,
    `*Advantages of rent*\n• Make stickers with friends without limits\n• Play games from bots with friends (in progress)\n• More features will be made soon`,
]

async function checkRendem(client: WASocket, msg: MessageSerialize) {
    let reg = new RegExp(Object.keys(rendemCode).join('|'))
    let mat = msg.body.match(reg)
    if (reg.test(msg.body) && rendemCode.hasOwnProperty(mat[0])) {
        if (!msg.isGroup && rendemCode[mat[0]].type === 'rent') await msg.reply(`Code can only be used in groups`)
        addRentGroup(msg.from, rendemCode[mat[0]].duration)
            .then(async (res: number) => {
                delete rendemCode[mat[0]]
                let __ms = toMS(res - Date.now(), { long: true })
                console.log(chalk.whiteBright('├'), chalk.keyword('aqua')('[ RENT ]'), `group ${msg.groupMetadata.subject} activates rental for ${__ms}`)
                await client.sendMessage(msg.from, { text: `Redeem code used successfully, validity period: ${__ms}`, mentions: [msg.sender] }).then(async () => {
                    fs.writeFileSync('./src/data/rendem.json', JSON.stringify(rendemCode))
                })
            })
            .catch(async (err) => {
                await msg.reply(err)
            })
    }
}

async function antinsfw(msg: MessageSerialize, group: IGroupModel) {
    if (msg.isGroup && group.safe && msg.typeCheck.isImage && !msg.isSelf) {
        console.log(chalk.whiteBright('├'), chalk.red('[ NSFW ]'), msg.senderNumber, `send pictures in an active anti-nsfw group (${msg.groupMetadata.subject})`)
        let filebuffer = await msg.download()
        const imageUrl = (await uploaderAPI(filebuffer, 'uguu')).data.url
        await getJson(`https://api.lolhuman.xyz/api/nsfwcheck?apikey=${lolhuman}&img=${imageUrl}`)
            .then(async (res) => {
                if (Number(res.result.replace('%', '')) >= 30) {
                    console.log(chalk.whiteBright('├'), chalk.red('[ NSFW ]'), `Image contains nsfw ${res.result}`)
                    msg.reply(`Nswf detected, Score: ${res.result}`, true)
                } else {
                    console.log(chalk.whiteBright('├'), chalk.red('[ NSFW ]'), `Image is safe, contains ${res.result} nsfw`)
                }
            })
            .catch((e) => console.log(chalk.whiteBright('├'), chalk.red('[ NSFW ]'), `nsfw error!`))
    }
}

/** returns true when the message was handled as a link violation */
const antilinkgroup = async (client: WASocket, msg: MessageSerialize, raw: WAMessage, isBotAdmin: string, isSenderAdmin: string, senderIsOwner: boolean): Promise<boolean> => {
    if (!msg.isGroup || !isActive(msg.from, 'antilink') || isSenderAdmin || senderIsOwner || !isBotAdmin) return false
    const { url } = waparse(msg.body || '')
    if (!url || !/chat\.whatsapp\.com\/[A-Za-z0-9]+/i.test(msg.body)) return false
    const code = await client.groupInviteCode(msg.from).catch(() => '')
    if (code && msg.body.includes(code)) return false // own group's link is fine
    await client.sendMessage(msg.from, { delete: raw.key }).catch(() => {})
    await client.sendMessage(msg.from, { text: `@${msg.senderNumber} group links are not allowed here. Removing.`, mentions: [msg.sender] })
    await client.groupParticipantsUpdate(msg.from, [msg.sender], 'remove').catch(() => {})
    return true
}

const afkHandler = async (msg: MessageSerialize) => {
    if (afk.hasOwnProperty(msg.sender)) {
        setAfk(msg.sender, false).then(() => {
            msg.reply(`you have sent a message, afk mode is turned off`, true)
        })
    }
    if (msg.mentions.length > 0) {
        for (let __afk of msg.mentions) {
            if (afk.hasOwnProperty(__afk)) {
                await msg.reply(`User with number ${__afk.split('@')[0]} is afk, reason: ${afk[__afk].reason}`)
            }
        }
    }
}
