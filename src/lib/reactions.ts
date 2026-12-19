/** Emoji the bot reacts with on the user's command message. Every registered command has an explicit entry. */
export const COMMAND_EMOJI: Record<string, string> = {
    // info / menu
    menu: '📜', help: '💡', ping: '⚡', alive: '💚', runtime: '⏱️', owner: '👑', info: 'ℹ️', channel: '📢', channelinfo: '📰',
    jid: '🆔', getjid: '🆔', myjid: '🆔', groupjid: '🆔', ownerjid: '🆔',
    // group
    add: '➕', admins: '🛡️', afk: '😴', antilink: '🔗', antinsfw: '🚫', demote: '⬇️', group: '👥', groupinfo: '👥', hidetag: '🤫',
    inforent: '🧾', kick: '👢', kickall: '💥', link: '🔗', members: '👥', mute: '🔇', promote: '⬆️', rent: '💰', resetwarn: '🧹',
    revoke: '♻️', setsubject: '✏️', tag: '🏷️', tagall: '📢', unmute: '🔊', warn: '⚠️', warnings: '📋', welcome: '👋',
    // profile pictures
    dp: '🖼️', pic: '📸', getpp: '🧑', grouppic: '🏞️', piclink: '🔗', setpp: '🤳',
    // sticker
    as: '🎭', attp: '✨', dice: '🎲', emojimix: '😀', patrick: '🦑', sgawgura: '🦈', sticker: '🌟', s: '🎨', stickerdog: '🐶',
    stickerinfo: '🔍', stickermeme: '😂', stickernobg: '✂️', take: '🏷️', tgs: '🎞️', toimg: '🖼️', ttp: '🔤',
    // downloaders
    facebook: '📘', instagram: '📷', playvideo: '🎥', tiktok: '🎵', tiktokmusic: '🎼', video: '🎬', vv: '👁️', ytvideo: '📹',
    soundcloud: '☁️', spotify: '🟢', spotifysearch: '🔎',
    // audio
    audio: '🔉', bass: '🔊', lyrics: '📝', mp3: '🎧', play: '🎶', playaudio: '🎙️', reverse: '⏪', song: '🎵', speed: '⏩', ytmp3: '🎧',
    // reaction
    angry: '😡', autoreact: '🎭', fire: '🔥', heart: '❤️', like: '👍', react: '❤️', sad: '😢',
    // utility
    calc: '🧮', qr: '🔳', shorturl: '🔗', ss: '📱', translate: '🌐', weather: '🌦️',
    // owner
    block: '⛔', broadcast: '📣', join: '🚪', leave: '👋', offall: '📴', onall: '📶', restart: '🔄', setbio: '💬', setname: '🪪',
    setprefix: '🔣', shutdown: '🛑', stats: '📊', unblock: '✅',
    // games / rpg
    guess: '🎯', asahotak: '🧠', caklontong: '🤔', family100: '👨‍👩‍👧', siapakahaku: '❓', tebakgambar: '🧩',
    adventure: '🗺️', blacksmith: '⚒️', daily: '📅', fishing: '🎣', heal: '💊', inventory: '🎒', monthly: '🗓️', open: '📦', shop: '🛒',
    // misc / legacy
    delete: '🗑️', nulis: '✍️', ttv: '🗣️', urltovoice: '🔈',
    bts: '🎤', cecan: '👩', cogan: '👨', estetic: '🌸', exo: '🎤', ppcouple: '💑',
    changemymind: '🪧', darkjoke: '🌑', kannagen: '🐉', meme1: '🤣', meme2: '🤣', memeindo: '🤣', ohno: '😱',
    checknumber: '📞', disappearing: '⏳', asupan: '🍿', stumbleleaderboard: '🏆', jadibot: '🤖',
    addrent: '➕', allrent: '📃', checkgroup: '🔎', dellrent: '➖', eval: '🧪', exec: '💻', bangroup: '🔨', regist: '📝', autolevel: '📈',
    report: '📨', doujindesu: '📚', latesdoujin: '📖', random: '🎲', cringe: '😬', dance: '💃', elaina: '🧙', elf: '🧝', kiss: '😘',
    neko: '🐱', nsfwneko: '🔞', nsfwwaifu: '🔞', sagiri: '🌷', waifu: '🌺', wave: '👋', ytsearch: '🔎',
}

/** buttons whose emoji depends on the argument (and on the resulting state, applied after they ran) */
export const ARG_EMOJI: Record<string, Record<string, string>> = {
    react: { on: '❤️', off: '🔕' },
    welcome: { on: '✅', off: '❌' },
    antilink: { on: '🛡️', off: '🔓' },
}
export const isStatefulToggle = (name: string, arg?: string) => !!ARG_EMOJI[name]?.[(arg || '').toLowerCase()]

const FALLBACK: Record<string, string> = { group: '👥', sticker: '🌟', downloader: '📥', audio: '🎵', reaction: '🎭', info: 'ℹ️', utility: '🛠️', owner: '👑' }

export const emojiFor = (name: string, category = '', arg?: string): string => {
    const a = ARG_EMOJI[name]?.[(arg || '').toLowerCase()]
    return a || COMMAND_EMOJI[name] || FALLBACK[category.toLowerCase()] || '✅'
}
/** commands that already ARE a reaction: no extra automatic reaction (avoids double reacts) */
export const SELF_REACTING = new Set(['like', 'heart', 'fire', 'sad', 'angry'])

const reacted = new Set<string>()
/** true the first time a message id is seen: guarantees one automatic reaction per command message */
export const firstReaction = (id?: string) => {
    if (!id || reacted.has(id)) return false
    reacted.add(id)
    if (reacted.size > 2000) reacted.delete(reacted.values().next().value as string)
    return true
}
