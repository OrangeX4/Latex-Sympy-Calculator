const vscode = require('vscode')
const { CalculatorWorker } = require('./worker')

const prefix = 'latex-sympy-calculator'
const platformSetting = {
    darwin: 'mac',
    linux: 'linux',
    win32: 'windows'
}
let worker

function activate(context) {
    const key = platformSetting[process.platform]
    const output = vscode.window.createOutputChannel('Latex Sympy Calculator')
    context.subscriptions.push(output)

    function trusted() {
        if (vscode.workspace.isTrusted === false) {
            vscode.window.showWarningMessage('Latex Sympy Calculator requires a trusted workspace.')
            return false
        }
        return true
    }

    async function request(command, data) {
        if (!trusted()) throw new Error('Workspace is not trusted.')
        if (!key) throw new Error('Unsupported operating system.')
        const executable = vscode.workspace.getConfiguration(prefix).get(key)
        if (typeof executable !== 'string' || !executable.trim()) {
            throw new Error('Configure the Python executable in Latex Sympy Calculator settings.')
        }
        if (!worker || worker.executable !== executable) {
            if (worker) worker.dispose()
            worker = new CalculatorWorker(executable, context.asAbsolutePath('server.py'))
        }
        return worker.request(command, data)
    }

    function errorMessage(error) {
        output.appendLine(error.message || String(error))
        vscode.window.showErrorMessage(
            'Latex Sympy Calculator: ' + (error.message || String(error)).split('\n')[0] +
            ' Check your Python setting and install latex2sympy2 in that interpreter.',
            'Show Output'
        ).then(choice => {
            if (choice === 'Show Output') output.show()
        })
    }

    function register(name, callback) {
        context.subscriptions.push(vscode.commands.registerCommand(prefix + '.' + name, async () => {
            if (!trusted()) return
            try {
                await callback()
            } catch (error) {
                errorMessage(error)
            }
        }))
    }

    function capture() {
        const editor = vscode.window.activeTextEditor
        if (!editor) return undefined
        return { editor, selection: editor.selection, version: editor.document.version }
    }

    async function apply(target, editCallback) {
        if (vscode.window.activeTextEditor !== target.editor ||
            target.editor.document.version !== target.version ||
            !target.editor.selection.isEqual(target.selection)) {
            vscode.window.showWarningMessage('Document or selection changed while calculating. Please retry.')
            return
        }
        if (!await target.editor.edit(editCallback)) {
            vscode.window.showWarningMessage('Could not apply the calculator result. Please retry.')
        }
    }

    function transform(name, operation, append) {
        register(name, async () => {
            const target = capture()
            if (!target || target.selection.isEmpty) return
            const text = target.editor.document.getText(target.selection)
            if (operation === 'python') {
                const choice = await vscode.window.showWarningMessage(
                    'Calculate Python expression runs the selected Python in your local interpreter. Continue only if you trust this expression.',
                    { modal: true }, 'Run Python'
                )
                if (choice !== 'Run Python' || !trusted()) return
                if (vscode.window.activeTextEditor !== target.editor ||
                    target.editor.document.version !== target.version ||
                    !target.editor.selection.isEqual(target.selection)) return
            }
            const data = await request(operation, text)
            await apply(target, edit => {
                if (append !== undefined) edit.insert(target.selection.end, append + data)
                else edit.replace(target.selection, data)
            })
        })
    }

    transform('equal', 'latex', ' = ')
    transform('matrix-raw-echelon-form', 'matrix-raw-echelon-form', ' \\to ')
    transform('numerical', 'numerical')
    transform('factor', 'factor')
    transform('expand', 'expand')
    transform('replace', 'latex')
    transform('python', 'python', ' = ')

    register('define', async () => {
        const target = capture()
        if (!target || target.selection.isEmpty) return
        const text = target.editor.document.getText(target.selection)
        await request('latex', text)
        vscode.window.showInformationMessage('Define: ' + text)
    })

    register('variances', async () => {
        const target = capture()
        if (!target) return
        const data = await request('variances')
        const newline = target.editor.document.eol === vscode.EndOfLine.CRLF ? '\r\n' : '\n'
        const result = newline + Object.keys(data).map(key => key + ' = ' + data[key]).join(newline)
        await apply(target, edit => edit.insert(target.selection.end, result))
    })

    register('reset', async () => {
        await request('reset')
        vscode.window.showInformationMessage('Success to reset the current variances')
    })

    register('toggle-complex-number', async () => {
        const isReal = await request('complex')
        vscode.window.showInformationMessage('Toggle Complex Number to ' + (isReal ? 'Off' : 'On'))
    })
}

function deactivate() {
    if (worker) worker.dispose()
    worker = undefined
}

module.exports = { activate, deactivate }
