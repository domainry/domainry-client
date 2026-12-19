import { beforeEach, describe, expect, it } from 'vitest';
import type { DomCommitPayload } from '../../types';
import { DomAdapter } from '../DomAdapter';

describe('DomAdapter', () => {
  let adapter: DomAdapter;
  let contentWrapper: HTMLElement;
  let spacer: HTMLElement;
  let scroller: HTMLElement;

  beforeEach(() => {
    adapter = new DomAdapter();
    contentWrapper = document.createElement('div');
    spacer = document.createElement('div');
    scroller = document.createElement('div');
    // Mock scrollTop as a writable property
    Object.defineProperty(scroller, 'scrollTop', {
      value: 0,
      writable: true,
      configurable: true,
    });
  });

  describe('apply', () => {
    it('writes transform and absolute scrollTop', () => {
      adapter.setContentWrapper(contentWrapper);
      adapter.setSpacerElement(spacer);

      const payload: DomCommitPayload = {
        kind: 'scroll',
        scrollTop: 500,
        offsetTop: 200,
        guardFrames: 2,
        reason: 'jump',
      };

      adapter.apply(payload, scroller);

      expect(spacer.style.height).toBe('');
      expect(contentWrapper.style.transform).toBe('translate3d(0,200px,0)');
      expect(scroller.scrollTop).toBe(500);
    });

    it('writes delta scrollTop', () => {
      adapter.setContentWrapper(contentWrapper);
      adapter.setSpacerElement(spacer);
      scroller.scrollTop = 100;

      const payload: DomCommitPayload = {
        kind: 'scroll',
        deltaScrollTop: 300,
        offsetTop: 0,
        guardFrames: 0,
        reason: 'structure-compensate',
      };

      adapter.apply(payload, scroller);

      expect(scroller.scrollTop).toBe(400); // 100 + 300
    });

    it('clamps delta scrollTop to 0', () => {
      adapter.setContentWrapper(contentWrapper);
      adapter.setSpacerElement(spacer);
      scroller.scrollTop = 50;

      const payload: DomCommitPayload = {
        kind: 'scroll',
        deltaScrollTop: -100,
        offsetTop: 0,
        guardFrames: 0,
        reason: 'height-compensate',
      };

      adapter.apply(payload, scroller);

      expect(scroller.scrollTop).toBe(0); // Math.max(0, 50 + (-100))
    });

    it('handles missing DOM elements gracefully', () => {
      // No elements set — should not throw
      const payload: DomCommitPayload = {
        kind: 'scroll',
        scrollTop: 500,
        offsetTop: 200,
        guardFrames: 2,
        reason: 'jump',
      };

      expect(() => adapter.apply(payload, scroller)).not.toThrow();
      expect(scroller.scrollTop).toBe(500);
    });

    it('does not write scrollTop when neither scrollTop nor deltaScrollTop is set', () => {
      adapter.setContentWrapper(contentWrapper);
      adapter.setSpacerElement(spacer);
      scroller.scrollTop = 999;

      const payload: DomCommitPayload = {
        kind: 'scroll',
        offsetTop: 100,
        guardFrames: 0,
        reason: 'bottom-stick',
      };

      adapter.apply(payload, scroller);

      expect(scroller.scrollTop).toBe(999); // unchanged
      expect(spacer.style.height).toBe('');
      expect(contentWrapper.style.transform).toBe('translate3d(0,100px,0)');
    });
  });

  describe('syncTransform', () => {
    it('writes transform directly', () => {
      adapter.setContentWrapper(contentWrapper);
      adapter.syncTransform(350);
      expect(contentWrapper.style.transform).toBe('translate3d(0,350px,0)');
    });

    it('does nothing without element', () => {
      expect(() => adapter.syncTransform(350)).not.toThrow();
    });
  });

  describe('syncSpacerHeight', () => {
    it('writes height directly', () => {
      adapter.setSpacerElement(spacer);
      adapter.syncSpacerHeight(10000);
      expect(spacer.style.height).toBe('10000px');
    });

    it('does nothing without element', () => {
      expect(() => adapter.syncSpacerHeight(10000)).not.toThrow();
    });

    it('skips duplicate writes and writes after element changes', () => {
      adapter.setSpacerElement(spacer);
      adapter.syncSpacerHeight(10000);
      spacer.style.height = '123px';
      adapter.syncSpacerHeight(10000);
      expect(spacer.style.height).toBe('123px');

      const nextSpacer = document.createElement('div');
      adapter.setSpacerElement(nextSpacer);
      adapter.syncSpacerHeight(10000);
      expect(nextSpacer.style.height).toBe('10000px');
    });
  });
});
