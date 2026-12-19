import axios from 'axios'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36'

export const isHttpUrl = (s: string) => {
    try {
        const u = new URL(s)
        return u.protocol === 'http:' || u.protocol === 'https:'
    } catch {
        return false
    }
}
export const hostOf = (s: string) => {
    try {
        return new URL(s).hostname.replace(/^www\./, '').toLowerCase()
    } catch {
        return ''
    }
}
/** block requests to private/internal addresses (used by .ss) */
export const isPublicHost = (host: string) => {
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localhost')) return false
    if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
        const [a, b] = host.split('.').map(Number)
        if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return false
    }
    if (host.includes(':')) return false
    return true
}

export const getJSON = async <T = any>(url: string, params?: any, timeout = 20000): Promise<T> => (await axios.get(url, { params, timeout, headers: { 'User-Agent': UA } })).data

/** download to a buffer with a hard size cap */
export const getBuf = async (url: string, maxBytes = 64 * 1024 * 1024, timeout = 60000): Promise<Buffer> => {
    const res = await axios.get(url, { responseType: 'arraybuffer', timeout, maxContentLength: maxBytes, maxBodyLength: maxBytes, headers: { 'User-Agent': UA } })
    const buf = Buffer.from(res.data)
    if (!buf.length) throw new Error('Empty download')
    return buf
}
