import type { Construct } from 'micromark-util-types';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { describe, expect, it } from 'vitest';
import { remarkMessageMath } from './remarkMessageMath';

describe('message math failure memoization', () => {
  it.each([String.raw`\[x `, String.raw`\(x `])('bounds tokenizer work for repeated unclosed %s', opening => {
    const measure = (count: number) => {
      let consumed = 0;
      const processor = unified().use(remarkParse).use(remarkMessageMath).use(function () {
        const syntax = this.data().micromarkExtensions?.at(-1);
        if (!syntax) throw new Error('Missing message math syntax');
        const wrap = (construct: Construct) => {
          const tokenize = construct.tokenize;
          construct.tokenize = function (effects, ok, nok) {
            return tokenize.call(this, {
              ...effects,
              consume(code) {
                consumed++;
                effects.consume(code);
              },
            }, ok, nok);
          };
        };
        for (const group of [syntax.flow, syntax.text]) {
          for (const constructs of Object.values(group ?? {})) {
            for (const construct of Array.isArray(constructs) ? constructs : [constructs]) {
              if (construct) wrap(construct);
            }
          }
        }
      });
      processor.parse(opening.repeat(count));
      return consumed;
    };
    // Count actual tokenizer consumption rather than imposing a machine-dependent timeout.
    const small = measure(100);
    const large = measure(400);
    expect(small).toBeGreaterThan(0);
    expect(large).toBeLessThan(small * 5);
  });

  it.each([
    [String.raw`\[x `, String.raw`\]`, 'math'],
    [String.raw`\(x `, String.raw`\)`, 'paragraph'],
  ])('does not carry an EOF failure into a later parse of %s', (opening, closing, type) => {
    const processor = unified().use(remarkParse).use(remarkMessageMath);
    const prefix = opening.repeat(40);
    const before = processor.parse(prefix);
    expect(before.children[0]?.type).toBe('paragraph');
    const after = processor.parse(prefix + closing);
    expect(after.children[0]?.type).toBe(type);
    const first = after.children[0];
    if (first?.type === 'paragraph') expect(first.children[0]?.type).toBe('inlineMath');
  });

  it('isolates delimiter, paragraph, and flow/text failures', () => {
    const content = [
      String.raw`\(unclosed \[x\]`,
      String.raw`\[unclosed`,
      String.raw`\(y\)`,
      String.raw`\[z\] then \[w\]`,
    ].join('\n\n');
    const processor = unified().use(remarkParse).use(remarkMessageMath);
    const tree = processor.runSync(processor.parse(content));
    const values: string[] = [];
    for (const block of tree.children) {
      if (block.type === 'math') values.push(block.value);
      if (block.type === 'paragraph') {
        for (const child of block.children) if (child.type === 'inlineMath') values.push(child.value);
      }
    }
    expect(values).toEqual(['x', 'y', 'z', 'w']);
  });
});
