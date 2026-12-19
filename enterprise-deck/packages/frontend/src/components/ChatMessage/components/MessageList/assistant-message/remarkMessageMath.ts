/// <reference types="micromark-extension-math" />
/// <reference types="remark-parse" />
import type { Root, RootContent } from 'mdast';
import type { Code, Construct, Extension, State, TokenizeContext, Tokenizer } from 'micromark-util-types';
import remarkMath from 'remark-math';
import type { Plugin } from 'unified';

const whitespace = (code: Code) => code !== null && (code < 0 || /\s/u.test(String.fromCodePoint(code)));
const digit = (code: Code) => code !== null && code >= 48 && code <= 57;

// Syntax contract: https://pandoc.org/MANUAL.html#extension-tex_math_dollars
// Opening/closing inner edges must not be whitespace; a closing dollar must
// not precede a digit. Whitespace includes Unicode whitespace.
// Multi-dollar delimiters remain owned by micromark-extension-math.
type MathDelimiter = 'dollar' | 'parenthesis' | 'bracket';

function mathClose(delimiter: MathDelimiter, flow = false): Construct {
  const explicit = delimiter !== 'dollar';
  const closingCode = delimiter === 'parenthesis' ? 41 : 93;
  return {
    partial: true,
    tokenize(effects, ok, nok) {
      return start;
      function start(code: Code): State | undefined {
        effects.enter('mathTextSequence');
        effects.consume(code);
        return explicit ? end : after;
      }
      function end(code: Code): State | undefined {
        if (code !== closingCode) return nok(code);
        effects.consume(code);
        return after;
      }
      function after(code: Code): State | undefined {
        effects.exit('mathTextSequence');
        if (!explicit) return digit(code) ? nok(code) : ok(code);
        return flow ? trailing(code) : ok(code);
      }
      function trailing(code: Code): State | undefined {
        if (code === 32 || code === -2 || code === -1) {
          effects.enter('whitespace');
          effects.consume(code);
          effects.exit('whitespace');
          return trailing;
        }
        return code === null || isLineEnding(code) ? ok(code) : nok(code);
      }
    },
  };
}

// Reuse the upstream math AST and renderer for all delimiter forms.
// Only single-dollar delimiters apply currency boundary rules.
const isLineEnding = (code: Code) => code === -5 || code === -4 || code === -3;

function mathTokenizer(delimiter: MathDelimiter, flow = false): Tokenizer {
  const explicit = delimiter !== 'dollar';
  const closing = mathClose(delimiter);
  const flowClosing = flow ? mathClose(delimiter, true) : closing;
  // Each factory owns one delimiter and flow/text mode. A suffix is memoized
  // only after reaching EOF, never after a boundary or closing-delimiter failure.
  // Context identity isolates paragraphs, containers, and successive parses.
  const unclosedSuffixes = new WeakMap<TokenizeContext, { start: number; end: number }>();
  return function (effects, ok, nok) {
    const context = this;
    const mathToken = flow ? 'mathFlow' : 'mathText';
    const dataToken = flow ? 'mathFlowValue' : 'mathTextData';
    let contentStart = context.now().offset;
    let previous: Code = null;
    let inData = false;
    return start;
    function start(code: Code): State | undefined {
      const failed = unclosedSuffixes.get(context);
      const offset = context.now().offset;
      if (!context.interrupt && failed && offset >= failed.start && offset < failed.end) return nok(code);
      effects.enter(mathToken);
      if (flow) effects.enter('mathFlowFence');
      effects.enter('mathTextSequence');
      effects.consume(code);
      if (explicit) return openingDelimiter;
      effects.exit('mathTextSequence');
      return open;
    }
    function openingDelimiter(code: Code): State | undefined {
      if (code !== (delimiter === 'parenthesis' ? 40 : 91)) return nok(code);
      effects.consume(code);
      effects.exit('mathTextSequence');
      if (flow) effects.exit('mathFlowFence');
      if (flow && context.interrupt) return ok;
      return open;
    }
    function open(code: Code): State | undefined {
      contentStart = context.now().offset;
      if (code === null || (!explicit && (code === 36 || whitespace(code)))) return nok(code);
      return data(code);
    }
    function data(code: Code): State | undefined {
      if (code === null) return unclosed(code);
      if (explicit && code === 92) {
        return effects.check(closing, flow ? checkFlowClosing : end, consume)(code);
      }
      if (!explicit && code === 36) {
        // Reject the whole attempt instead of swallowing a later valid formula.
        if (whitespace(previous)) return nok(code);
        return effects.check(closing, end, nok)(code);
      }
      return consume(code);
    }
    function checkFlowClosing(code: Code): State | undefined {
      // The first closing delimiter ends this formula. If prose follows it,
      // reject the flow construct so text math can parse it without merging formulas.
      return effects.check(flowClosing, end, nok)(code);
    }
    function consume(code: Code): State | undefined {
      previous = code;
      // Micromark needs a separate event for each physical line boundary.
      if (isLineEnding(code)) {
        finishData();
        effects.enter('lineEnding');
        effects.consume(code);
        effects.exit('lineEnding');
        return flow ? lineStart : data;
      }
      if (!inData) {
        effects.enter(dataToken);
        inData = true;
      }
      effects.consume(code);
      return code === 92 ? escaped : data;
    }
    function lineStart(code: Code): State | undefined {
      // A formula must not absorb a lazy continuation outside its container.
      if (context.parser.lazy[context.now().line]) return nok(code);
      return data(code);
    }
    function escaped(code: Code): State | undefined {
      if (code === null) return unclosed(code);
      if (isLineEnding(code)) return consume(code);
      previous = code;
      effects.consume(code);
      return data;
    }
    function unclosed(code: Code): State | undefined {
      const end = context.now().offset;
      const failed = unclosedSuffixes.get(context);
      unclosedSuffixes.set(context, {
        start: failed?.end === end ? Math.min(failed.start, contentStart) : contentStart,
        end,
      });
      return nok(code);
    }
    function finishData() {
      if (inData) effects.exit(dataToken);
      inData = false;
    }
    function end(code: Code): State | undefined {
      finishData();
      if (flow) effects.enter('mathFlowFence');
      effects.enter('mathTextSequence');
      effects.consume(code);
      if (explicit) return closingDelimiter;
      effects.exit('mathTextSequence');
      effects.exit(mathToken);
      return ok;
    }
    function flowEnd(code: Code): State | undefined {
      if (code === 32 || code === -2 || code === -1) {
        effects.enter('whitespace');
        effects.consume(code);
        effects.exit('whitespace');
        return flowEnd;
      }
      effects.exit(mathToken);
      return ok(code);
    }
    function closingDelimiter(code: Code): State | undefined {
      effects.consume(code);
      effects.exit('mathTextSequence');
      if (flow) {
        effects.exit('mathFlowFence');
        return flowEnd;
      }
      effects.exit(mathToken);
      return ok;
    }
  };
}

function messageMathSyntax(): Extension {
  return {
    flow: { 92: { name: 'bracketMath', concrete: true, tokenize: mathTokenizer('bracket', true) } },
    text: {
      36: {
        name: 'singleDollarMath',
        tokenize: mathTokenizer('dollar'),
        previous(code) {
          const previousToken = this.events.at(-1)?.[1].type;
          return code !== 36 || previousToken === 'characterEscape' || previousToken === 'mathText';
        },
      },
      92: [
        { name: 'parenthesizedMath', tokenize: mathTokenizer('parenthesis') },
        { name: 'bracketTextMath', tokenize: mathTokenizer('bracket') },
      ],
    },
  };
}

// Keep one owner for message math syntax. The upstream tokenizer still owns
// multi-dollar delimiters and AST conversion, but never single-dollar math.
export const remarkMessageMath: Plugin<[], Root> = function () {
  remarkMath.call(this, { singleDollarTextMath: false });
  const data = this.data();
  (data.micromarkExtensions ??= []).push(messageMathSyntax());
  return (tree, file) => {
    const source = String(file.value);
    const visit = (node: Root | RootContent): void => {
      // A display delimiter embedded in a paragraph still requests display math.
      // Its content and AST remain upstream inlineMath; only rendering metadata differs.
      const offset = node.position?.start.offset;
      if (node.type === 'inlineMath' && offset !== undefined && source.slice(offset, offset + 2) === '\\[') {
        const nodeData = node.data ??= {};
        nodeData.hProperties = { ...nodeData.hProperties, className: ['language-math', 'math-display'] };
      }
      if ('children' in node) node.children.forEach(visit);
    };
    visit(tree);
  };
};
