const { test } = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const path = require('node:path')

function setup({ trust = true, confirmation, response } = {}) {
    const commands = new Map()
    const requests = []
    const edits = []
    const messages = []
    const selection = { isEmpty: false, end: 1, isEqual: other => other === selection }
    const editor = {
        selection,
        document: { version: 1, eol: 1, getText: () => '1+2' },
        edit: callback => {
            callback({
                insert: (...args) => edits.push(args),
                replace: (...args) => edits.push(args)
            })
            return Promise.resolve(true)
        }
    }
    const vscode = {
        window: {
            activeTextEditor: editor,
            createOutputChannel: () => ({ appendLine() {}, show() {} }),
            showWarningMessage: message => {
                messages.push(message)
                return Promise.resolve(confirmation)
            },
            showInformationMessage: () => Promise.resolve(),
            showErrorMessage: message => {
                messages.push(message)
                return Promise.resolve()
            }
        },
        commands: {
            registerCommand: (key, callback) => commands.set(key, callback)
        },
        workspace: {
            isTrusted: trust,
            getConfiguration: () => ({ get: () => 'python' })
        }
    }
    class Worker {
        constructor(executable) { this.executable = executable }
        request(command, data) {
            requests.push([command, data])
            return response ? response() : Promise.resolve('3')
        }
        dispose() {}
    }
    const module = { exports: {} }
    const source = fs.readFileSync(path.resolve(__dirname, '../../extension.js'), 'utf8')
    vm.runInNewContext(source, {
        module, process,
        require: name => name === 'vscode' ? vscode : { CalculatorWorker: Worker }
    })
    module.exports.activate({ subscriptions: [], asAbsolutePath: name => name })
    const run = name => commands.get('latex-sympy-calculator.' + name)()
    return { run, editor, requests, edits, messages }
}

test('first command uses original editor and keeps existing shortcut command', async () => {
    const state = setup()
    await state.run('equal')
    assert.deepEqual(state.requests, [['latex', '1+2']])
    assert.deepEqual(state.edits, [[1, ' = 3']])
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
