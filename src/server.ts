import express, { Request, Response } from 'express'
import path from 'path'
import qrcode from 'qrcode'
import chalk from 'chalk'
import { api } from './web/router'
import { restoreSessions } from './web/pairing.manager'

export default async () => {
    const app = express()
    app.set('trust proxy', 1) // Railway sits behind one proxy
    app.disable('x-powered-by')
    app.use((_req, res, next) => {
        res.setHeader('X-Content-Type-Options', 'nosniff')
        res.setHeader('X-Frame-Options', 'DENY')
        res.setHeader('Referrer-Policy', 'no-referrer')
        next()
    })

    app.use('/api', api)
    app.use(express.static(path.resolve('public'), { maxAge: '5m' }))

    // legacy: QR image of the main bot connection
    app.get('/qr', async (_req: Request, res: Response) => {
        if (!global.qr_code || global.qr_code === 'invalid') return res.status(404).end('No QR available')
        res.setHeader('content-type', 'image/png')
        res.end(await qrcode.toBuffer(global.qr_code))
    })

    app.use((_req, res) => res.status(404).sendFile(path.resolve('public', 'index.html')))

    const port = process.env.PORT || 4000
    app.listen(Number(port), '0.0.0.0', () => {
        console.log(chalk.whiteBright('├'), chalk.keyword('aqua')('[  STATS  ]'), 'App listened on port', port)
    })
    restoreSessions().catch(() => console.log('[pairing] restore failed'))
}
