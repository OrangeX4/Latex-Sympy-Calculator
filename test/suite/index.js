const assert = require('node:assert/strict')
const vscode = require('vscode')

async function run() {
    const document = await vscode.workspace.openTextDocument({ content: '1+2' })
    const editor = await vscode.window.showTextDocument(document)
    editor.selection = new vscode.Selection(0, 0, 0, 3)
    const setting = { darwin: 'mac', linux: 'linux', win32: 'windows' }[process.platform]
    const python = process.env.PYTHON_FOR_TESTS
    if (!python) throw new Error('Set PYTHON_FOR_TESTS to an interpreter with latex2sympy2 installed.')
    const configuration = vscode.workspace.getConfiguration('latex-sympy-calculator')
    const expectedVersion = process.env.UPGRADE_TEST_EXPECTED_VERSION
    if (expectedVersion) {
        const installed = vscode.extensions.getExtension('OrangeX4.latex-sympy-calculator')
        assert.ok(installed)
        assert.equal(installed.packageJSON.version, expectedVersion)
        assert.equal(configuration.get(setting), python, 'Upgrade should preserve Python setting.')
    } else {
        await configuration.update(setting, python, true)
    }
    await vscode.commands.executeCommand('latex-sympy-calculator.equal')
    assert.equal(document.getText(), '1+2 = 3')
}

module.exports = { run }
