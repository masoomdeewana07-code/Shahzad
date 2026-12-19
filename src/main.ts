import { startConnection } from '@utils/connect.utils'
import { autonodecron } from '@utils/cron.utils'
import { mongodb } from '@utils/database/mongodb'
import { clearSession } from '@utils/helper.utils'
import connect from './server'

clearSession()
mongodb(process.env.MONGODB_URL)

// Start the website first so it stays up even if the main bot connection fails.
if (global.opts['server']) connect()

startConnection()
    .then(async (client) => {
        await autonodecron(client)
    })
    .catch((e) => console.log('Main bot failed to start:', e?.message))

// Keep the website and pairing sessions alive if a bot task rejects (e.g. database unavailable).
process.on('unhandledRejection', (e: any) => console.log('Unhandled rejection:', e?.message || e))
process.on('uncaughtException', (e: any) => console.log('Uncaught exception:', e?.message || e))
