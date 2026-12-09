const { spawn } = require('child_process')
const readline = require('readline')

// A single private Python child per extension host preserves calculator state.
class CalculatorWorker {
    constructor(executable, script, options = {}) {
        this.executable = executable
        this.script = script
        this.startTimeout = options.startTimeout || 15000
        this.requestTimeout = options.requestTimeout || 60000
        this.spawnProcess = options.spawnProcess || spawn
        this.session = undefined
        this.disposed = false
    }

    start() {
        if (this.disposed) return Promise.reject(new Error('Calculator is closed.'))
        if (this.session) return this.session.ready

        let child
        try {
            // No shell, and no package installation or network server at startup.
            child = this.spawnProcess(this.executable, ['-X', 'utf8', '-u', this.script], {
                stdio: ['pipe', 'pipe', 'pipe'],
                windowsHide: true
            })
        } catch (error) {
            return Promise.reject(error)
        }

        let resolveReady, rejectReady
        const ready = new Promise((resolve, reject) => {
            resolveReady = resolve
            rejectReady = reject
        })
        const session = {
            child, ready, resolveReady, rejectReady, readyReceived: false,
            pending: new Map(), nextId: 1, stderr: ''
        }
        this.session = session

        const failure = (message) => {
            if (session.stderr.trim()) message += '\n' + session.stderr.trim()
            this.fail(session, new Error(message))
        }

        child.stderr.setEncoding('utf8')
        child.stderr.on('data', chunk => {
            session.stderr = (session.stderr + chunk).slice(-4000)
        })

        const lines = readline.createInterface({ input: child.stdout, crlfDelay: Infinity })
        session.lines = lines
        lines.on('line', line => {
            if (this.session !== session) return
            let message
            try {
                message = JSON.parse(line)
            } catch {
                failure('Invalid response from the calculator.')
                return
            }
            if (message && message.ready === true && !session.readyReceived) {
                session.readyReceived = true
                clearTimeout(session.startTimer)
                resolveReady()
                return
            }
            if (!message || !session.readyReceived ||
                !Number.isSafeInteger(message.id) || !session.pending.has(message.id)) {
                failure('Unexpected response from the calculator.')
                return
            }

            const entry = session.pending.get(message.id)
            session.pending.delete(message.id)
            clearTimeout(entry.timer)
            if (typeof message.error === 'string') entry.reject(new Error(message.error))
            else if (Object.prototype.hasOwnProperty.call(message, 'data')) entry.resolve(message.data)
            else entry.reject(new Error('Calculator returned no result.'))
        })

        child.on('error', error => failure('Could not launch the configured Python interpreter: ' + error.message))
        child.stdin.on('error', error => failure('Could not write to the calculator: ' + error.message))
        child.on('close', (code, signal) => failure('Python calculator exited (' + (signal || code) + ').'))
        session.startTimer = setTimeout(() => failure('Python calculator did not start in time.'), this.startTimeout)
        return ready
    }

    async request(command, data) {
        const ready = this.start()
        const session = this.session
        await ready
        if (!session || this.session !== session || this.disposed) {
            throw new Error('Calculator session closed before the request could start.')
        }
        return new Promise((resolve, reject) => {
            const id = session.nextId++
            const timer = setTimeout(() => {
                this.fail(session, new Error('Calculation timed out. The calculator session ended; saved variables were cleared. Try again to start a new session.'))
            }, this.requestTimeout)
            session.pending.set(id, { resolve, reject, timer })
            session.child.stdin.write(JSON.stringify({ id, command, data }) + '\n', error => {
                if (error) this.fail(session, error)
            })
        })
    }

    fail(session, error) {
        if (this.session !== session) return
        this.session = undefined
        clearTimeout(session.startTimer)
        session.rejectReady(error)
        for (const entry of session.pending.values()) {
            clearTimeout(entry.timer)
            entry.reject(error)
        }
        session.pending.clear()
        if (session.lines) session.lines.close()
        session.child.kill()
    }

    dispose() {
        this.disposed = true
        if (this.session) this.fail(this.session, new Error('Calculator session closed.'))
    }
}

module.exports = { CalculatorWorker }
