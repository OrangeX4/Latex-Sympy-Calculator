const { test } = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const path = require('node:path')

function setup({ trust = true, confirmation, response, source = '1+2', start = 0, end = source.length,
    settings = {}, quickPick, input } = {}) {
    const commands = new Map(), requests = [], edits = [], messages = []
    let workerCount = 0
    function createEditor(text, selectionStart, selectionEnd, filename) {
        const selection = { isEmpty: selectionStart === selectionEnd, start: selectionStart, end: selectionEnd,
            isEqual: other => other === selection }
        return {
            selection, document: { version: 1, eol: 1, uri: { toString: () => filename },
                getText: range => range ? text.slice(range.start, range.end) : text,
                offsetAt: position => position, positionAt: offset => offset },
            edit: callback => {
                callback({ insert: (...args) => edits.push(args), replace: (...args) => edits.push(args) })
                return Promise.resolve(true)
            }
        }
    }
    const editor = createEditor(source, start, end, 'document1')
    const vscode = {
        Range: class { constructor(start, end) { this.start = start; this.end = end } },
        window: {
            activeTextEditor: editor,
            createOutputChannel: () => ({ appendLine() {}, show() {} }),
            showWarningMessage: message => { messages.push(message); return Promise.resolve(confirmation) },
            showInformationMessage: message => { messages.push(message); return Promise.resolve() },
            showErrorMessage: message => { messages.push(message); return Promise.resolve() },
            showQuickPick: choices => Promise.resolve(quickPick ? quickPick(choices) : undefined),
            showInputBox: () => Promise.resolve(input)
        },
        commands: { registerCommand: (key, callback) => commands.set(key, callback) },
        workspace: {
            isTrusted: trust,
            getConfiguration: () => ({ get: name => settings[name] ?? (['mac', 'linux', 'windows'].includes(name) ? 'python' : undefined) })
        }
    }
    class Worker {
        constructor(executable) { this.executable = executable; this.id = ++workerCount }
        request(command, data) {
            requests.push([command, data])
            return response ? response(command, data, this.id) : Promise.resolve('3')
        }
        dispose() {}
    }
    const module = { exports: {} }
    vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../extension.js'), 'utf8'), {
        module, process,
        require: name => name === 'vscode' ? vscode : name === './worker' ? { CalculatorWorker: Worker } : require('../../math_selection')
    })
    module.exports.activate({ subscriptions: [], asAbsolutePath: name => name })
    return { run: name => commands.get('latex-sympy-calculator.' + name)(), editor, requests, edits, messages,
        switchEditor: () => { vscode.window.activeTextEditor = createEditor('1+2', 0, 3, 'document2') },
        workerCount: () => workerCount }
}

test('first command uses original editor and keeps existing shortcut command', async () => {
    const state = setup()
    await state.run('equal')
    assert.deepEqual(state.requests, [['latex', '1+2']])
    assert.deepEqual(state.edits, [[3, ' = 3']])
})

test('append within delimiters preserves math wrapper', async () => {
    const state = setup({source: '$1+2$'})
    await state.run('equal')
    assert.deepEqual(state.requests, [['latex', '1+2']])
    assert.deepEqual(state.edits, [[4, ' = 3']])
})

test('cursor inside math replaces only the expression', async () => {
    const state = setup({source: 'abc $1+2$ xyz', start: 7, end: 7})
    await state.run('replace')
    assert.deepEqual(state.requests, [['latex', '1+2']])
    assert.equal(state.edits[0][0].start, 5)
    assert.equal(state.edits[0][0].end, 8)
})

test('edited document is never overwritten by an old calculation', async () => {
    let resolve
    const state = setup({ response: () => new Promise(done => { resolve = done }) })
    const pending = state.run('replace')
    state.editor.document.version++
    resolve('3')
    await pending
    assert.equal(state.edits.length, 0)
    assert.match(state.messages[0], /selection changed/)
})

test('Python command is not sent without explicit confirmation', async () => {
    const state = setup()
    await state.run('python')
    assert.equal(state.requests.length, 0)
    assert.equal(state.edits.length, 0)
})

test('untrusted workspace does not start the worker', async () => {
    const state = setup({ trust: false })
    await state.run('equal')
    assert.equal(state.requests.length, 0)
})

test('document-scoped sessions and old window scope both behave as configured', async () => {
    for (const scope of ['window', 'document']) {
        const state = setup({ settings: { sessionScope: scope } })
        await state.run('equal')
        state.switchEditor()
        await state.run('equal')
        assert.equal(state.workerCount(), scope === 'window' ? 1 : 2)
    }
})

test('numeric precision is sent with selected expression', async () => {
    const state = setup({ settings: { numericalDigits: 30 } })
    await state.run('numerical')
    assert.equal(state.requests[0][0], 'numerical')
    assert.equal(state.requests[0][1].expression, '1+2')
    assert.equal(state.requests[0][1].digits, 30)
})

test('reimport sends only explicit document definitions after confirmation', async () => {
    const state = setup({ source: '% calc: x=2\nnormal text\n% calc: y=x+1', confirmation: 'Reimport' })
    await state.run('reimport')
    assert.deepEqual(state.requests, [['import', [{line: 1, definition: 'x=2'}, {line: 3, definition: 'y=x+1'}]]])
})
