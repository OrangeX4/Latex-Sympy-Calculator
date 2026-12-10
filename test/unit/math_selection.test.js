const { test } = require('node:test')
const assert = require('node:assert/strict')
const { expressionRange, documentDefinitions } = require('../../math_selection')

function extract(source, start, end, autoDetect) {
    const result = expressionRange(source, start, end, autoDetect)
    return result && source.slice(result.start, result.end)
}

test('preserves selected inline and display math delimiters', () => {
    for (const source of ['$1+2$', '$$ 1+2 $$', '\\(1+2\\)', '\\[\n 1+2\n\\]', '\\begin{equation}\n1+2\n\\end{equation}']) {
        assert.equal(extract(source, 0, source.length), '1+2')
    }
})

test('cursor detection chooses surrounding math, not prose or comments', () => {
    const source = 'text $x+1$ more\n% $notmath$\n\\[\n y+2\n\\]'
    assert.equal(extract(source, source.indexOf('x+1') + 1, source.indexOf('x+1') + 1), 'x+1')
    assert.equal(extract(source, source.indexOf('y+2') + 1, source.indexOf('y+2') + 1), 'y+2')
    assert.equal(extract(source, 2, 2), undefined)
    assert.equal(extract(source, source.indexOf('notmath'), source.indexOf('notmath')), undefined)
    assert.equal(extract(source, source.indexOf('x+1'), source.indexOf('x+1'), false), undefined)
})

test('multi-line aligned block is selected as a single mathematical expression', () => {
    const source = '\\begin{align}\nx&=1\\\\\ny&=2\n\\end{align}'
    assert.equal(extract(source, source.indexOf('x&'), source.indexOf('x&')), 'x&=1\\\\\ny&=2')
})

test('only explicit mathematical comment definitions are collected with line numbers', () => {
    assert.deepEqual(documentDefinitions('text\n% calc: x = 2\n  % calc: f(t) := t^2\n% ignore\n% calc: assume n positive, integer'),
        [{line: 2, definition: 'x = 2'}, {line: 3, definition: 'f(t) := t^2'}, {line: 5, definition: 'assume n positive, integer'}])
})

test('Markdown percent prose does not hide math', () => {
    const source = '100% sure $x+1$'
    const offset = source.indexOf('x+1')
    const result = expressionRange(source, offset, offset, true, 'markdown')
    assert.equal(source.slice(result.start, result.end), 'x+1')
})

test('mixed prose and multiple complete math blocks are not calculated as a single expression', () => {
    const source = 'text $x$ and $y$'
    assert.equal(expressionRange(source, 0, source.length), undefined)
})

test('Markdown cursor detection skips code examples and currency', () => {
    const source = 'Costs $5 and $10\n`$code$`\n```latex\n$x$\n```\nMath $y+1$'
    for (const literal of ['5 and', 'code', '$x$']) {
        const offset = source.indexOf(literal) + 1
        assert.equal(expressionRange(source, offset, offset, true, 'markdown'), undefined)
    }
    const offset = source.indexOf('y+1')
    const result = expressionRange(source, offset, offset, true, 'markdown')
    assert.equal(source.slice(result.start, result.end), 'y+1')
})
