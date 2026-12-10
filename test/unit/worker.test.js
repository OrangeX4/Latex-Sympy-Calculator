const { test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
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

test('define, inspect, remove and reimport mathematical context transactionally', async () => {
    const worker = new CalculatorWorker(executable, script)
    try {
        await worker.request('define', 'x=3')
        assert.equal((await worker.request('context')).variables.x, '3')
        await assert.rejects(worker.request('define', 'not a definition'), /definition/)
        assert.equal(await worker.request('latex', 'x+1'), '4')
        await worker.request('undefine', 'x')
        assert.equal(await worker.request('latex', 'x+1'), 'x + 1')
        await worker.request('define', 'X \\in \\mathbb{R}^{2 \\times 3}')
        assert.equal((await worker.request('context')).variables.X, 'X')
        await worker.request('import', [{line: 1, definition: 'a=5'}, {line: 2, definition: 'b=7'}])
        assert.equal(await worker.request('latex', 'a+b'), '12')
        await assert.rejects(worker.request('import', [{line: 4, definition: 'a=9'}, {line: 5, definition: 'not a definition'}]), /line 5/)
        assert.equal(await worker.request('latex', 'a+b'), '12')
    } finally {
        worker.dispose()
    }
})

test('solve treats equals as equations and supports multi-line aligned systems', async () => {
    const worker = new CalculatorWorker(executable, script)
    try {
        assert.match(await worker.request('solve', 'x=2'), /x = 2/)
        assert.equal(await worker.request('latex', 'x+1'), 'x + 1')
        const result = await worker.request('solve', '\\begin{aligned}x+y&=3\\\\\n x-y&=1\\end{aligned}')
        assert.match(result, /x = 2/)
        assert.match(result, /y = 1/)
        assert.match(await worker.request('solve', 'x>1'), /1 < x/)
        assert.equal(await worker.request('latex', '\\frac{\n1+2\n}{3}'), '1')
        assert.match(await worker.request('numerical', {expression: '\\sqrt{2}', digits: 25}), /1\.414213562373095048801689/)
    } finally {
        worker.dispose()
    }
})

test('legacy Python command supports mathematical expressions and SymPy operations', async () => {
    const worker = new CalculatorWorker(executable, script)
    try {
        await worker.request('define', 'a=3')
        assert.equal(await worker.request('python', "var['a']+2"), '5')
        assert.equal(await worker.request('python', 'a+2'), 'a + 2')
        assert.equal(await worker.request('python', 'solve([2*x-y-3,3*x+y-7],[x,y])'), '{x: 2, y: 1}')
        assert.equal(await worker.request('python', 'latex(Matrix([[1,2],[3,4]]).det())'), '-2')
        await assert.rejects(worker.request('python', 'x = 2'), /syntax/i)
    } finally {
        worker.dispose()
    }
})

test('new core sessions support assumptions, function definitions and nested variables', async () => {
    const worker = new CalculatorWorker(executable, script)
    try {
        const state = await worker.request('context')
        if (!state.capabilities.assumptions || !state.capabilities.functions) {
            assert.notEqual(process.env.REQUIRE_CALCULATOR_SESSION, '1', 'Candidate core must support CalculatorSession')
            return
        }
        await worker.request('import', [
            {line: 1, definition: 'x=3'},
            {line: 2, definition: 'y=x+1'},
            {line: 3, definition: 'f(t):=t^2+1'},
            {line: 4, definition: 'assume n positive, integer'}
        ])
        assert.equal(await worker.request('latex', 'y'), '4')
        assert.equal(await worker.request('latex', 'f(2)'), '5')
        assert.equal(await worker.request('python', 'f(2)'), '5')
        assert.equal((await worker.request('context')).assumptions.n.positive, true)
        const integral = await worker.request('latex', '\\int_0^\\pi \\frac{\\cos{(n x)}}{n} dx')
        assert.ok(!integral.includes('cases'))
        // Exact reported #24 assumptions and LaTeX/Python comparison.
        await worker.request('assume', { name: 'n', assumptions: { positive: true, nonzero: true } })
        const latexIntegral = await worker.request('latex', '\\int_{0}^{\\pi}\\frac{\\cos{(n x)}}{n} dx')
        const pythonIntegral = await worker.request('python', 'latex(integrate(cos(n*x)/n,(x,0,pi)))')
        assert.equal(latexIntegral, '\\frac{\\sin{(\\pi n)}}{n^{2}}')
        assert.equal(pythonIntegral, latexIntegral)
        await worker.request('assume', { name: '\\alpha', assumptions: { positive: true } })
        assert.equal(await worker.request('python', 'latex(sqrt(alpha**2))'), '\\alpha')
        await worker.request('undefine', 'f')
        assert.equal((await worker.request('context')).functions.f, undefined)
    } finally {
        worker.dispose()
    }
})

test('new core handles reported shorthand fractions, numeric macros and explicit higher partial derivatives', async () => {
    const worker = new CalculatorWorker(executable, script)
    try {
        const state = await worker.request('context')
        if (!state.capabilities.assumptions) {
            assert.notEqual(process.env.REQUIRE_CALCULATOR_SESSION, '1', 'Candidate core must support reporter forms')
            return
        }
        // Issue #26: exactly the two valid shorthand forms reported.
        assert.equal(await worker.request('latex', '\\frac12'), '\\frac{1}{2}')
        assert.equal(await worker.request('latex', '\\frac{a+b}2'),
            await worker.request('latex', '\\frac{a+b}{2}'))
        // Issue #28: numeric-only siunitx and xfrac macros.
        assert.equal(await worker.request('latex', '\\sfrac{1}{2}'), '\\frac{1}{2}')
        assert.equal(await worker.request('latex', '\\num{1.2e3}'), '1200')
        await assert.rejects(worker.request('latex', '\\num{1.23(4)}'))
        // Issue #27: valid derivative operators need a mathematical operand.
        // The original reported expression is not balanced and lacks one.
        assert.equal(await worker.request('latex', '\\frac{\\partial^2}{\\partial x^2}x^3'), '6 x')
        assert.equal(await worker.request('latex', '\\frac{\\partial^2}{\\partial x\\partial y}x^2y^3'), '6 x y^{2}')
        const corrected = await worker.request('latex',
            '\\frac{-h^2}{(8*\\pi^2*m_e )}*\\frac{\\partial^2}{(\\partial x^2 )}\\psi(x)' +
            '-\\frac{(C*q^2)}{(4*\\pi*\\epsilon_0*x)}\\psi(x)')
        assert.match(corrected, /m_\{e\}/)
        assert.match(corrected, /d\^\{2\}/)
        assert.match(corrected, /\\psi/)
    } finally {
        worker.dispose()
    }
})

test('new core preserves symbolic solve results and matrix reassignment', async () => {
    const worker = new CalculatorWorker(executable, script)
    try {
        const state = await worker.request('context')
        if (!state.capabilities.assumptions) {
            assert.notEqual(process.env.REQUIRE_CALCULATOR_SESSION, '1')
            return
        }
        await worker.request('define', 'x=2')
        const result = await worker.request('latex', 'x^2=4')
        assert.match(result, /x = -2/)
        assert.match(result, /x = 2/)
        await worker.request('define', 'X \\in \\mathbb{R}^{2 \\times 3}')
        await worker.request('define', 'X=3')
        assert.equal(await worker.request('latex', 'X+1'), '4')
    } finally {
        worker.dispose()
    }
})


test('preferred core adapter keeps pure parse, explicit execute and symbolic Solve distinct', async () => {
    const worker = new CalculatorWorker(executable, script)
    try {
        let context = await worker.request('context')
        if (context.capabilities.core_api !== 2) {
            assert.notEqual(process.env.REQUIRE_CORE_V2, '1', 'Expected the v2 instance backend')
            return
        }
        assert.match(await worker.request('python', "render(parse('x=2'))"), /x = 2/)
        assert.equal((await worker.request('context')).variables.x, undefined)
        await worker.request('define', 'a=2')
        assert.match(await worker.request('solve', 'x+a=4'), /x = 2/)
        context = await worker.request('context')
        assert.equal(context.variables.a, '2')
        assert.equal(context.variables.x, undefined)
        assert.equal(await worker.request('python', "calculate('y=3')"), '3')
        assert.equal(await worker.request('python', "variables['y']"), '3')
        assert.equal(await worker.request('python', "var['y']"), '3')
        assert.equal(await worker.request('python', "bindings[y]"), '3')
        assert.equal(await worker.request('python', "variances[y]"), '3')
        assert.equal(await worker.request('latex', 'y+1'), '4')
    } finally {
        worker.dispose()
    }
})

test('v2 adapter uses independent calculator instances without module-global calls', () => {
    const result = spawnSync(executable, ['-c', `
from server import Calculator
from concurrent.futures import ThreadPoolExecutor
import latex2sympy2 as core

if not hasattr(core, "LatexCalculator"):
    import os
    assert os.environ.get("REQUIRE_CORE_V2") != "1"
else:
    # The deprecated facade must not be called even while constructing or
    # replacing the extension's v2 backend.
    legacy_variables = dict(getattr(core, "var", {}))
    def obsolete(*args, **kwargs):
        raise AssertionError("Unexpected call to a module-global compatibility API")
    core.latex2sympy = obsolete
    core.latex2latex = obsolete
    core.set_variances = obsolete
    core.set_real = obsolete
    left, right = Calculator(), Calculator()
    assert left.session.api == right.session.api == 2
    left.calculate("define", "x=2")
    right.calculate("define", "x=8")
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda c: c.calculate("latex", "x+1"), (left, right)))
    assert results == ["3", "9"], results
    try:
        left.calculate("import", [{"line": 1, "definition": "x=3"}, {"line": 2, "definition": "invalid"}])
    except ValueError:
        pass
    else:
        raise AssertionError("Expected a failed import")
    assert left.calculate("latex", "x+1") == "3"
    assert right.calculate("latex", "x+1") == "9"
    left.calculate("reset")
    assert left.calculate("latex", "x+1") == "x + 1"
    assert right.calculate("latex", "x+1") == "9"
    assert dict(getattr(core, "var", {})) == legacy_variables
`], { cwd: path.resolve(__dirname, '../..'), encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr || result.error?.message)
})


test('README examples are executable with the advertised core mode', async () => {
    const worker = new CalculatorWorker(executable, script)
    try {
        const state = await worker.request('context')
        assert.equal(await worker.request('latex', '\\frac{d}{dx}(x^3+x^2+1)'), 'x (3 x + 2)')
        await worker.request('define', 'X \\in \\mathbb{R}^{2\\times3}')
        assert.equal((await worker.request('context')).variables.X, 'X')
        assert.equal(await worker.request('python', "calculate('1+2')"), '3')
        if (state.capabilities.assumptions) {
            await worker.request('import', [
                {line: 1, definition: 'x=3'},
                {line: 2, definition: 'y:=x+1'},
                {line: 3, definition: 'f(t):=t^2+1'},
                {line: 4, definition: 'assume n positive, nonzero'}
            ])
            assert.equal(await worker.request('latex', 'y'), '4')
            assert.equal(await worker.request('latex', 'f(2)'), '5')
            assert.equal(await worker.request('latex', '\\sqrt{n^2}'), 'n')
            assert.equal(await worker.request('python', 'var["x"] + 2'), '5')
        }
        if (state.capabilities.core_api === 2) {
            await worker.request('reset')
            const examples = [
                ['\\operatorname{conj}(3+4I)', '3 - 4 i'],
                ['\\operatorname{arg}(1+I)', '\\frac{\\pi}{4}'],
                ['\\operatorname{re}(50\\angle60\\degree)', '25'],
                ['\\operatorname{im}(50\\angle60\\degree)', '25 \\sqrt{3}'],
                ['\\int x \\differentialD x', '\\frac{x^{2}}{2}'],
                ['\\int x_1 dx_1', '\\frac{x_{1}^{2}}{2}'],
                ['1E3', '1000']
            ]
            for (const [input, output] of examples) assert.equal(await worker.request('latex', input), output)
            assert.match(await worker.request('latex', 'x_22'), /2 x_\{2\}/)
            assert.equal(await worker.request('latex', 'x_{22}'), 'x_{22}')
            await assert.rejects(worker.request('latex', 'x)'))
            assert.match(await worker.request('python', 'render(parse("z=2"))'), /z = 2/)
            assert.equal((await worker.request('context')).variables.z, undefined)
            assert.equal(await worker.request('python', 'calculate("z=2")'), '2')
            assert.equal(await worker.request('python', 'variables["z"]'), '2')
        }
    } finally {
        worker.dispose()
    }
})
