const assert = require('node:assert/strict')
const vscode = require('vscode')

async function open(content, start = 0, end = content.length, language = 'latex') {
    const document = await vscode.workspace.openTextDocument({ content, language })
    const editor = await vscode.window.showTextDocument(document)
    editor.selection = new vscode.Selection(document.positionAt(start), document.positionAt(end))
    return document
}

async function run() {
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

    let document = await open('1+2')
    await vscode.commands.executeCommand('latex-sympy-calculator.equal')
    assert.equal(document.getText(), '1+2 = 3')

    document = await open('Text $1+2$ here', 7, 7, 'markdown')
    await vscode.commands.executeCommand('latex-sympy-calculator.equal')
    assert.equal(document.getText(), 'Text $1+2 = 3$ here')

    document = await open('\\[\n1+2\n\\]')
    await vscode.commands.executeCommand('latex-sympy-calculator.replace')
    assert.equal(document.getText(), '\\[\n3\n\\]')

    document = await open('\\begin{aligned}\nx+y&=3\\\\\nx-y&=1\n\\end{aligned}')
    await vscode.commands.executeCommand('latex-sympy-calculator.solve')
    assert.match(document.getText(), /x = 2/)
    assert.match(document.getText(), /y = 1/)
    assert.match(document.getText(), /\\begin\{aligned\}/)

    await open('x=3')
    await vscode.commands.executeCommand('latex-sympy-calculator.define')
    document = await open('x+1')
    await vscode.commands.executeCommand('latex-sympy-calculator.replace')
    assert.equal(document.getText(), '4')

    // The previous release's window-wide session remains the default, while
    // the explicitly selected document scope must isolate different documents.
    await configuration.update('sessionScope', 'document', true)
    await open('x=9')
    await vscode.commands.executeCommand('latex-sympy-calculator.define')
    document = await open('x+1')
    await vscode.commands.executeCommand('latex-sympy-calculator.replace')
    assert.equal(document.getText(), 'x + 1')

    if (process.env.REQUIRE_CALCULATOR_SESSION === '1') {
        await configuration.update('sessionScope', 'window', true)
        await open('f(t):=t^2+1')
        await vscode.commands.executeCommand('latex-sympy-calculator.define')
        document = await open('f(2)')
        await vscode.commands.executeCommand('latex-sympy-calculator.replace')
        assert.equal(document.getText(), '5')

        // Real host regression for reported LaTeX syntax, not just the parser.
        document = await open('$\\frac12$')
        await vscode.commands.executeCommand('latex-sympy-calculator.replace')
        assert.equal(document.getText(), '$\\frac{1}{2}$')

        document = await open('\\[\\frac{a+b}2\\]')
        await vscode.commands.executeCommand('latex-sympy-calculator.replace')
        assert.equal(document.getText(), '\\[\\frac{a}{2} + \\frac{b}{2}\\]')

        document = await open('\\sfrac{1}{2}')
        await vscode.commands.executeCommand('latex-sympy-calculator.replace')
        assert.equal(document.getText(), '\\frac{1}{2}')

        document = await open('\\num{1.2e3}')
        await vscode.commands.executeCommand('latex-sympy-calculator.replace')
        assert.equal(document.getText(), '1200')

        document = await open('\\frac{\\partial^2}{\\partial x^2}x^3')
        await vscode.commands.executeCommand('latex-sympy-calculator.replace')
        assert.equal(document.getText(), '6 x')
    }

    if (process.env.REQUIRE_CORE_V2 === '1') {
        await open('a=2')
        await vscode.commands.executeCommand('latex-sympy-calculator.define')
        document = await open('u+a=4')
        await vscode.commands.executeCommand('latex-sympy-calculator.solve')
        assert.match(document.getText(), /u = 2/)
        document = await open('u+1')
        await vscode.commands.executeCommand('latex-sympy-calculator.replace')
        assert.equal(document.getText(), 'u + 1')

        document = await open('\\operatorname{conj}(3+4I)')
        await vscode.commands.executeCommand('latex-sympy-calculator.replace')
        assert.equal(document.getText(), '3 - 4 i')
        document = await open('\\int x_1 dx_1')
        await vscode.commands.executeCommand('latex-sympy-calculator.replace')
        assert.equal(document.getText(), '\\frac{x_{1}^{2}}{2}')
    }
}

module.exports = { run }
