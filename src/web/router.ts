import express, { NextFunction, Request, Response } from 'express'
import rateLimit from 'express-rate-limit'
import { PairError, disconnect, getSession, publicView, requestPairing, stats } from './pairing.manager'

const limiter = (windowMs: number, max: number) =>
    rateLimit({ windowMs, max, standardHeaders: true, legacyHeaders: false, message: { ok: false, error: 'Too many requests. Please slow down.' } })

export const api = express.Router()
api.use(express.json({ limit: '2kb' }))
api.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setTimeout(35000, () => {
        if (!res.headersSent) res.status(504).json({ ok: false, error: 'Request timed out.' })
    })
    next()
})

api.get('/health', (_req, res) => res.json({ ok: true, ...stats() }))

api.post('/pair', limiter(10 * 60 * 1000, 5), async (req, res, next) => {
    try {
        const phone = String(req.body?.phone ?? '').replace(/[\s\-()+]/g, '')
        if (!/^[1-9]\d{7,14}$/.test(phone)) throw new PairError(400, 'Enter a valid number with country code, digits only (e.g. 923001234567).')
        const r = await requestPairing(phone)
        res.json({ ok: true, ...r })
    } catch (e) {
        next(e)
    }
})

function auth(req: Request) {
    const id = String(req.params.id || '')
    const token = String(req.headers['x-session-token'] || '')
    if (!/^[a-f0-9]{32}$/.test(id)) return null
    return getSession(id, token)
}

api.get('/session/:id', limiter(60 * 1000, 90), (req, res) => {
    const s = auth(req)
    if (!s) return res.status(404).json({ ok: false, error: 'Session not found.' })
    res.json({ ok: true, ...publicView(s) })
})

api.delete('/session/:id', limiter(60 * 1000, 10), (req, res) => {
    const s = auth(req)
    if (!s) return res.status(404).json({ ok: false, error: 'Session not found.' })
    disconnect(s)
    res.json({ ok: true })
})

api.use((_req, res) => res.status(404).json({ ok: false, error: 'Not found.' }))
api.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof PairError) return res.status(err.status).json({ ok: false, error: err.message })
    if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large') return res.status(400).json({ ok: false, error: 'Invalid request.' })
    console.error('[api] internal error')
    res.status(500).json({ ok: false, error: 'Something went wrong. Please try again.' })
})
