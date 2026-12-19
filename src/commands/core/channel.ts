import { ICommand } from '@constants'
import { BRAND } from '../../lib/brand'

export const channelText = () =>
    `*${BRAND.botName} Official Channel*\n\nChannel Name: ${BRAND.channel.name}\n\nChannel JID:\n${BRAND.channel.jid}\n\nChannel Link:\n${BRAND.channel.link}\n\n(The channel JID is a newsletter id and is not anyone's personal JID.)`

const cb: ICommand['callback'] = async ({ msg }) => {
    await msg.reply(channelText())
}
export const multi: Record<string, ICommand> = {
    channel: { aliases: ['support'], category: 'Info', description: 'Official channel name, JID and link', callback: cb },
    channelinfo: { aliases: ['chinfo'], category: 'Info', description: 'Official channel details (name, JID, link)', callback: cb },
}
