/**
 * Evaluate a boolean expression with ||, &&, ! and identifiers.
 * Missing identifiers are treated as false.
 *
 * Grammar (no parentheses):
 *   Expr  := Or
 *   Or    := And ( "||" And )*
 *   And   := Not ( "&&" Not )*
 *   Not   := ("!" )* Ident
 *   Ident := [A-Za-z_][A-Za-z0-9_.-]*
 */

export type Vars = Record<string, boolean>;

export class ExprSyntaxError extends SyntaxError {
  index: number;
  source: string;
  constructor(message: string, index: number, source: string) {
    super(`${message} at ${index}\n${source}\n${' '.repeat(index)}^`);
    this.name = 'ExprSyntaxError';
    this.index = index;
    this.source = source;
  }
}

export function evalExpr(input: string, vars: Vars = {}): boolean {
  const src = input.trim();
  let i = 0;

  // --- token helpers ---
  const isWS = (ch: string) => /\s/.test(ch);
  const isIdentStart = (ch: string) => /[A-Za-z_]/.test(ch);
  const isIdentPart = (ch: string) => /[A-Za-z0-9_.-]/.test(ch);

  function skipWS(): void {
    while (i < src.length && isWS(src[i]!)) i++;
  }

  function match(str: string): boolean {
    skipWS();
    if (src.slice(i, i + str.length) === str) {
      i += str.length;
      return true;
    }
    return false;
  }

  function readIdent(): string {
    skipWS();
    if (i >= src.length || !isIdentStart(src[i]!)) {
      throw new ExprSyntaxError('Expected identifier', i, src);
    }
    const start = i;
    i++; // consume first char
    while (i < src.length && isIdentPart(src[i]!)) i++;
    return src.slice(start, i);
  }

  // --- recursive descent with precedence: ! > && > || ---
  function parseExpr(): boolean {
    return parseOr();
  }

  function parseOr(): boolean {
    let left = parseAnd();
    for (;;) {
      if (match('||')) {
        const right = parseAnd();
        left = left || right; // short-circuit value
      } else {
        break;
      }
    }
    return left;
  }

  function parseAnd(): boolean {
    let left = parseNot();
    for (;;) {
      if (match('&&')) {
        const right = parseNot();
        left = left && right; // short-circuit value
      } else {
        break;
      }
    }
    return left;
  }

  function parseNot(): boolean {
    let negate = false;
    while (match('!')) negate = !negate;
    const val = parsePrimary();
    return negate ? !val : val;
  }

  function parsePrimary(): boolean {
    const name = readIdent();
    return Boolean(vars[name]);
  }

  const result = parseExpr();
  skipWS();
  if (i !== src.length) {
    throw new ExprSyntaxError('Unexpected token', i, src);
  }
  return result;
}
