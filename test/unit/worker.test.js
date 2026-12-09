const { test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { CalculatorWorker } = require('../../worker')

const executable = process.env.PYTHON_FOR_TESTS || 'python3'
const script = path.resolve(__dirname, '../../server.py')

test('first command, persistent state, reset and concurrent commands', async () => {
    const worker = new CalculatorWorker(executable, script)
    try {
        assert.equal(await worker.request('latex', '1+2'), '3')
        await worker.request('latex', 'x=2')
        assert.equal(await worker.request('latex', 'x+1'), '3')
        assert.equal((await worker.request('variances')).x, '2')
        assert.equal(await worker.request('python', "var['x']"), '2')
        const results = await Promise.all([
            worker.request('latex', '2+3'),
            worker.request('latex', '4+5')
        ])
        assert.deepEqual(results, ['5', '9'])
        await worker.request('reset')
        assert.deepEqual(await worker.request('variances'), {})
        assert.equal(await worker.request('latex', 'x+1'), 'x + 1')
        assert.equal(await worker.request('python', '1+2'), '3')
    } finally {
        worker.dispose()
    }
})

test('calculation error does not poison the session', async () => {
    const worker = new CalculatorWorker(executable, script)
    try {
        await assert.rejects(worker.request('unknown', '1'), /Unknown calculator command/)
        assert.equal(await worker.request('latex', '1+2'), '3')
        assert.equal(await worker.request('complex'), true)
        assert.equal(await worker.request('complex'), false)
    } finally {
        worker.dispose()
    }
})

test('invalid interpreter fails immediately and cleanly', async () => {
    const worker = new CalculatorWorker(path.join(__dirname, 'missing-python'), script)
    try {
        await assert.rejects(worker.request('latex', '1+2'), /Could not launch/)
        assert.equal(worker.session, undefined)
    } finally {
        worker.dispose()
    }
})

test('existing mathematical commands produce compatible results', async () => {
    const worker = new CalculatorWorker(executable, script)
    try {
        assert.equal(await worker.request('factor', 'x^2+2xy+y^2'), '(x + y)^{2}')
        assert.equal(await worker.request('expand', '(x+y)^2'), 'x^{2} + 2 x y + y^{2}')
        assert.match(await worker.request('numerical', '\\sqrt{2}'), /^1\.41421356/)
        assert.equal(
            await worker.request('matrix-raw-echelon-form', '\\begin{bmatrix}1&2\\\\3&4\\end{bmatrix}'),
            '\\begin{bmatrix}1 & 0\\\\0 & 1\\end{bmatrix}'
        )
    } finally {
        worker.dispose()
    }
})
