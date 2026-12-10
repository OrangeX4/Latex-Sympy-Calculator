const vscode = require('vscode')
const { CalculatorWorker } = require('./worker')
const { expressionRange, documentDefinitions } = require('./math_selection')

const prefix = 'latex-sympy-calculator'
const platformSetting = { darwin: 'mac', linux: 'linux', win32: 'windows' }
const workers = new Map()

function disposeWorkers() {
    for (const worker of workers.values()) worker.dispose()
    workers.clear()
}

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

    function config(document) {
        return vscode.workspace.getConfiguration(prefix, document && document.uri)
    }

    function scope(document) {
        return document && config(document).get('sessionScope') === 'document'
            ? document.uri.toString() : 'window'
    }

    async function request(command, data, document) {
        if (!trusted()) throw new Error('Workspace is not trusted.')
        if (!key) throw new Error('Unsupported operating system.')
        const executable = config(document).get(key)
        if (typeof executable !== 'string' || !executable.trim()) {
            throw new Error('Configure the Python executable in Latex Sympy Calculator settings.')
        }
        const id = scope(document)
        let worker = workers.get(id)
        if (worker && worker.executable !== executable) {
            worker.dispose()
            workers.delete(id)
            worker = undefined
        }
        if (!worker) {
            worker = new CalculatorWorker(executable, context.asAbsolutePath('server.py'))
            workers.set(id, worker)
        }
        return worker.request(command, data)
    }

    if (vscode.workspace.onDidCloseTextDocument) {
        context.subscriptions.push(vscode.workspace.onDidCloseTextDocument(document => {
            const id = document.uri.toString()
            const worker = workers.get(id)
            if (worker) worker.dispose()
            workers.delete(id)
        }))
    }
    if (vscode.workspace.onDidChangeConfiguration) {
        context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(event => {
            if (event.affectsConfiguration(prefix + '.sessionScope') ||
                event.affectsConfiguration(prefix + '.' + key)) disposeWorkers()
        }))
    }

    function errorMessage(error) {
        const message = error.message || String(error)
        output.appendLine(message)
        const startup = /Could not launch|Python calculator|calculator did not start|configured Python/i.test(message)
        const hint = startup ? ' Check your Python setting and install latex2sympy2 in that interpreter.' : ''
        vscode.window.showErrorMessage('Latex Sympy Calculator: ' + message.split('\n')[0] + hint,
            'Show Output').then(choice => { if (choice === 'Show Output') output.show() })
    }

    function register(name, callback) {
        context.subscriptions.push(vscode.commands.registerCommand(prefix + '.' + name, async () => {
            if (!trusted()) return
            try { await callback() } catch (error) { errorMessage(error) }
        }))
    }

    function capture() {
        const editor = vscode.window.activeTextEditor
        if (!editor) return undefined
        return { editor, document: editor.document, selection: editor.selection, version: editor.document.version }
    }

    function current(target) {
        return vscode.window.activeTextEditor === target.editor &&
            target.document.version === target.version && target.editor.selection.isEqual(target.selection)
    }

    async function apply(target, editCallback) {
        if (!current(target)) {
            vscode.window.showWarningMessage('Document or selection changed while calculating. Please retry.')
            return
        }
        if (!await target.editor.edit(editCallback)) {
            vscode.window.showWarningMessage('Could not apply the calculator result. Please retry.')
        }
    }

    function getExpression(target, raw = false) {
        if (!target) return undefined
        const document = target.document
        if (raw) {
            if (target.selection.isEmpty) return undefined
            return { text: document.getText(target.selection), range: target.selection }
        }
        const source = document.getText()
        const range = expressionRange(source, document.offsetAt(target.selection.start),
            document.offsetAt(target.selection.end), config(document).get('autoDetectMath') !== false, document.languageId)
        if (!range || range.start === range.end) return undefined
        return { text: source.slice(range.start, range.end),
            wrapper: range.wrapper,
            range: new vscode.Range(document.positionAt(range.start), document.positionAt(range.end)) }
    }

    async function transform(operation, append, target = capture()) {
        const expression = getExpression(target, operation === 'python')
        if (!expression) {
            vscode.window.showInformationMessage('Select a mathematical expression, or place the cursor inside LaTeX math.')
            return
        }
        if (operation !== 'solve' && operation !== 'python' &&
            (/^\\begin\{(?:align|gather)/.test(expression.wrapper || '') ||
             /\\begin\{(?:align|gather)/.test(expression.text))) {
            vscode.window.showInformationMessage('Select a single equation row, or use Solve for the whole aligned block.')
            return
        }
        if (operation === 'python') {
            const choice = await vscode.window.showWarningMessage(
                'Calculate Python expression accepts a restricted mathematical SymPy expression. Continue?',
                { modal: true }, 'Calculate')
            if (choice !== 'Calculate' || !trusted() || !current(target)) return
        }
        let payload = expression.text
        if (operation === 'numerical') {
            const digits = config(target.document).get('numericalDigits')
            if (Number.isInteger(digits)) payload = { expression: payload, digits }
        }
        const data = await request(operation, payload, target.document)
        await apply(target, edit => {
            if (append !== undefined) edit.insert(expression.range.end, append + data)
            else edit.replace(expression.range, data)
        })
    }

    const operations = [
        ['equal', 'latex', ' = ', 'Append result'],
        ['matrix-raw-echelon-form', 'matrix-raw-echelon-form', ' \\to ', 'Matrix row reduction'],
        ['numerical', 'numerical', undefined, 'Numerical approximation'],
        ['factor', 'factor', undefined, 'Factor expression'],
        ['expand', 'expand', undefined, 'Expand expression'],
        ['replace', 'latex', undefined, 'Simplify and replace'],
        ['solve', 'solve', undefined, 'Solve equations or inequalities'],
        ['python', 'python', ' = ', 'Mathematical Python expression']
    ]
    for (const [name, operation, append] of operations) register(name, () => transform(operation, append))

    register('calculate', async () => {
        const target = capture()
        if (!target) return
        const choices = operations.map(([name, operation, append, label]) => ({ name, operation, append, label }))
        const choice = await vscode.window.showQuickPick(choices, { placeHolder: 'Choose a calculation' })
        if (choice && current(target)) await transform(choice.operation, choice.append, target)
    })

    register('define', async () => {
        const target = capture()
        const expression = getExpression(target)
        if (!expression) return
        await request('define', expression.text, target.document)
        vscode.window.showInformationMessage('Defined: ' + expression.text)
    })

    register('assume', async () => {
        const target = capture()
        const name = await vscode.window.showInputBox({ prompt: 'Mathematical symbol, e.g. n or \\alpha' })
        if (!name) return
        const choices = await vscode.window.showQuickPick(
            ['positive', 'negative', 'nonzero', 'integer', 'real', 'nonnegative', 'finite', 'clear assumptions'],
            { canPickMany: true, placeHolder: 'Choose mathematical assumptions' })
        if (!choices) return
        const assumptions = choices.includes('clear assumptions') ? {} : Object.fromEntries(choices.map(item => [item, true]))
        await request('assume', { name, assumptions }, target && target.document)
        vscode.window.showInformationMessage('Updated assumptions for ' + name)
    })

    register('undefine', async () => {
        const target = capture()
        const document = target && target.document
        const state = await request('context', undefined, document)
        const names = [...new Set([...Object.keys(state.variables), ...Object.keys(state.functions), ...Object.keys(state.assumptions)])].sort()
        if (!names.length) {
            vscode.window.showInformationMessage('No stored mathematical definitions.')
            return
        }
        const name = await vscode.window.showQuickPick(names, { placeHolder: 'Remove a stored variable, function or assumption' })
        if (name) {
            await request('undefine', name, document)
            vscode.window.showInformationMessage('Removed: ' + name)
        }
    })

    register('reimport', async () => {
        const target = capture()
        if (!target) return
        const definitions = documentDefinitions(target.document.getText())
        if (!definitions.length) {
            vscode.window.showInformationMessage('No % calc: definitions in the current document.')
            return
        }
        const choice = await vscode.window.showWarningMessage(
            'Replace the current calculator session definitions with ' + definitions.length + ' definitions from this document?',
            { modal: true }, 'Reimport')
        if (choice !== 'Reimport' || !current(target)) return
        await request('import', definitions, target.document)
        vscode.window.showInformationMessage('Imported ' + definitions.length + ' mathematical definitions.')
    })

    register('context', async () => {
        const target = capture()
        const state = await request('context', undefined, target && target.document)
        output.appendLine('Calculator context (' + (scope(target && target.document)) + ')')
        output.appendLine('Variables: ' + (Object.entries(state.variables).map(([k, v]) => k + ' = ' + v).join(', ') || '(none)'))
        output.appendLine('Functions: ' + (Object.entries(state.functions).map(([k, v]) => k + ' = ' + v).join(', ') || '(none)'))
        output.appendLine('Assumptions: ' + (JSON.stringify(state.assumptions)))
        output.appendLine('Default real symbols: ' + (state.real === true ? 'yes' : 'no'))
        output.show()
    })

    register('variances', async () => {
        const target = capture()
        if (!target) return
        const data = await request('variances', undefined, target.document)
        const newline = target.document.eol === vscode.EndOfLine.CRLF ? '\r\n' : '\n'
        const result = newline + Object.keys(data).map(key => key + ' = ' + data[key]).join(newline)
        await apply(target, edit => edit.insert(target.selection.end, result))
    })

    register('reset', async () => {
        const target = capture()
        await request('reset', undefined, target && target.document)
        vscode.window.showInformationMessage('Calculator session cleared.')
    })

    register('toggle-complex-number', async () => {
        const target = capture()
        const isReal = await request('complex', undefined, target && target.document)
        vscode.window.showInformationMessage('Complex Number Support: ' + (isReal ? 'Off' : 'On'))
    })
}

function deactivate() { disposeWorkers() }

module.exports = { activate, deactivate }
