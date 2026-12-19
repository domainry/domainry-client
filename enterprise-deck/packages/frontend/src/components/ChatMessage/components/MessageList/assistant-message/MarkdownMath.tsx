import { type ComponentPropsWithoutRef, useLayoutEffect, useRef, useState } from 'react';
import type { ExtraProps } from 'react-markdown';

type MathSpanProps = ComponentPropsWithoutRef<'span'> & ExtraProps;
type MathElement = NonNullable<ExtraProps['node']>;

// Wrap only this renderer's formulas, leaving KaTeX consumers elsewhere alone.
export function rehypeMathOverflow() {
  return (tree: Pick<MathElement, 'children'>) => {
    const visit = (node: Pick<MathElement, 'children'>): void => {
      node.children = node.children.map(child => {
        if (child.type !== 'element') return child;
        const classes = child.properties.className;
        const display = Array.isArray(classes) && classes.includes('katex-display');
        if (display || (Array.isArray(classes) && classes.includes('katex'))) {
          return {
            type: 'element',
            tagName: 'span',
            properties: { className: [display ? 'message-math-display' : 'message-math-inline'] },
            children: [child],
          };
        }
        visit(child);
        return child;
      });
    };
    visit(tree);
  };
}

export function InlineMath({ node: _node, children, ...props }: MathSpanProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [overflows, setOverflows] = useState(false);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    let parent = element.parentElement;
    while (parent && parent.clientWidth === 0) parent = parent.parentElement;
    if (!parent) return;
    const container = parent;
    const bases = Array.from(element.querySelectorAll('.base'));
    const measure = () => {
      // KaTeX wraps between bases. Scroll only when one unbreakable base
      // exceeds the available line, preserving ordinary inline math.
      const width = container.clientWidth;
      setOverflows(width > 0 && bases.some(
        base => base.getBoundingClientRect().width > width,
      ));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    bases.forEach(base => observer.observe(base));
    measure();
    return () => observer.disconnect();
  }, [children]);
  return <span {...props} ref={ref} data-overflow={overflows || undefined}>{children}</span>;
}
