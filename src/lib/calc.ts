/** safe arithmetic evaluator (no eval) */
const FN: Record<string, (x: number) => number> = { sqrt: Math.sqrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan, log: Math.log10, ln: Math.log, round: Math.round, floor: Math.floor, ceil: Math.ceil, exp: Math.exp }
const CONST: Record<string, number> = { pi: Math.PI, e: Math.E }

export const calc = (input: string): number => {
    const src = input.toLowerCase().replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '.').replace(/\s+/g, '')
    if (!src) throw new Error('Empty expression')
    if (src.length > 200) throw new Error('Expression too long')
    if (!/^[0-9a-z+\-*/%^().]+$/.test(src)) throw new Error('Invalid characters')
    let i = 0
    const peek = () => src[i]
    const expr = (): number => {
        let v = term()
        while (peek() === '+' || peek() === '-') v = src[i++] === '+' ? v + term() : v - term()
        return v
    }
    const term = (): number => {
        let v = unary()
        while (peek() === '*' || peek() === '/' || peek() === '%') {
            const op = src[i++]
            const r = unary()
            if (op !== '*' && r === 0) throw new Error('Division by zero')
            v = op === '*' ? v * r : op === '/' ? v / r : v % r
        }
        return v
    }
    const unary = (): number => {
        if (peek() === '-') return i++, -unary()
        if (peek() === '+') return i++, unary()
        return power()
    }
    const power = (): number => {
        const b = atom()
        if (peek() === '^') return i++, Math.pow(b, unary())
        return b
    }
    const atom = (): number => {
        if (peek() === '(') {
            i++
            const v = expr()
            if (src[i++] !== ')') throw new Error('Missing )')
            return v
        }
        const num = /^\d*\.?\d+(e[+-]?\d+)?/.exec(src.slice(i))
        if (num && !/^e(?![+-]?\d)/.test(src.slice(i))) return (i += num[0].length), parseFloat(num[0])
        const id = /^[a-z]+/.exec(src.slice(i))
        if (id) {
            i += id[0].length
            if (id[0] in CONST) return CONST[id[0]]
            if (id[0] in FN) {
                if (src[i++] !== '(') throw new Error('Missing ( after ' + id[0])
                const v = expr()
                if (src[i++] !== ')') throw new Error('Missing )')
                return FN[id[0]](v)
            }
            throw new Error('Unknown name: ' + id[0])
        }
        throw new Error('Unexpected input')
    }
    const r = expr()
    if (i < src.length) throw new Error('Unexpected input near "' + src.slice(i, i + 5) + '"')
    if (!Number.isFinite(r)) throw new Error('Result is not a finite number')
    return r
}
