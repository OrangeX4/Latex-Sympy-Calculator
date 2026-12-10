// Conservative LaTeX/Markdown math span detection. Offsets are UTF-16, just
// like VS Code's document offsets. Only known math wrappers are recognized.
const environments = new Set([
    'equation', 'equation*', 'align', 'align*', 'aligned',
    'gather', 'gather*', 'gathered', 'multline', 'multline*'
])

function escaped(text, index) {
    let count = 0
    while (index > 0 && text[--index] === '\\') count++
    return count % 2 !== 0
}

function spans(text, language = "latex", autoScan = false) {
    const result = []
    let open
    let fence
    for (let i = 0; i < text.length; i++) {
        const ch = text[i]
        if (language === 'markdown' && autoScan && !open) {
            if ((ch === '`' || ch === '~') &&
                /^\s{0,3}$/.test(text.slice(text.lastIndexOf('\n', i - 1) + 1, i))) {
                const marker = /^(`{3,}|~{3,})/.exec(text.slice(i))
                if (marker) {
                    if (!fence) fence = marker[0]
                    else if (marker[0][0] === fence[0] && marker[0].length >= fence.length) fence = undefined
                    const next = text.indexOf('\n', i)
                    if (next === -1) break
                    i = next
                    continue
                }
            }
            if (fence) continue
            if (ch === '`' && !escaped(text, i)) {
                const delimiter = /^`+/.exec(text.slice(i))[0]
                const end = text.indexOf(delimiter, i + delimiter.length)
                if (end !== -1 && !text.slice(i, end).includes('\n')) {
                    i = end + delimiter.length - 1
                    continue
                }
            }
        }
        if (ch === '%' && !escaped(text, i) &&
            (language !== 'markdown' || /^\s*%\s*calc:/.test(text.slice(text.lastIndexOf('\n', i - 1) + 1, i + 10)))) {
            const next = text.indexOf('\n', i)
            if (next === -1) break
            i = next - 1
            continue
        }
        if (open) {
            if (text.startsWith(open.close, i) && !escaped(text, i) &&
                !(autoScan && language === 'markdown' && open.wrapper === '$' &&
                    (/\s/.test(text[i - 1] || '') || /\d/.test(text[i + 1] || '')))) {
                result.push({ start: open.start, end: i + open.close.length,
                    innerStart: open.innerStart, innerEnd: i, wrapper: open.wrapper })
                i += open.close.length - 1
                open = undefined
            } else if (ch === '\n' && open.wrapper === '$') {
                // Do not mistake currency in Markdown for a multiline equation.
                open = undefined
            }
            continue
        }
        if (escaped(text, i)) continue
        let opener, closer
        if (text.startsWith('$$', i)) opener = closer = '$$'
        else if (ch === '$' && !(autoScan && language === 'markdown' && /\s/.test(text[i + 1] || ''))) opener = closer = '$'
        else if (text.startsWith('\\(', i)) { opener = '\\('; closer = '\\)' }
        else if (text.startsWith('\\[', i)) { opener = '\\['; closer = '\\]' }
        else if (text.startsWith('\\begin{', i)) {
            const match = /^\\begin\{([^}]+)\}/.exec(text.slice(i))
            if (match && environments.has(match[1])) {
                opener = match[0]
                closer = '\\end{' + match[1] + '}'
            }
        }
        if (opener) {
            open = { start: i, innerStart: i + opener.length, close: closer, wrapper: opener }
            i += opener.length - 1
        }
    }
    return result
}

function trimRange(text, start, end) {
    while (start < end && /\s/.test(text[start])) start++
    while (end > start && /\s/.test(text[end - 1])) end--
    return { start, end }
}

function expressionRange(text, start, end, autoDetect = true, language = "latex") {
    if (start === end) {
        if (!autoDetect) return undefined
        const span = spans(text, language, true).find(item => item.innerStart <= start && start <= item.innerEnd)
        if (!span) return undefined
        return { ...trimRange(text, span.innerStart, span.innerEnd), wrapper: span.wrapper }
    }
    const trimmed = trimRange(text, start, end)
    if (trimmed.start === trimmed.end) return undefined
    const selectedSpans = spans(text.slice(trimmed.start, trimmed.end), language)
    const span = selectedSpans.find(item =>
        item.start === 0 && item.end === trimmed.end - trimmed.start)
    if (!span) return selectedSpans.length ? undefined : trimmed
    return { ...trimRange(text, trimmed.start + span.innerStart, trimmed.start + span.innerEnd),
        wrapper: span.wrapper }
}

function documentDefinitions(text) {
    return text.split(/\r?\n/).flatMap((line, index) => {
        const match = /^\s*%\s*calc:\s*(.*?)\s*$/.exec(line)
        return match && match[1] ? [{ line: index + 1, definition: match[1] }] : []
    })
}

module.exports = { expressionRange, documentDefinitions }
