// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { populateSelect, requireElement } from '../../src/lib/dom.js';

describe('requireElement', () => {
  it('returns the element that matches the selector', () => {
    document.body.innerHTML = '<p id="status">Ready</p>';

    expect(requireElement(document, '#status').textContent).toBe('Ready');
  });

  it('checks the element type when one is given', () => {
    document.body.innerHTML = '<select id="format"></select>';

    expect(requireElement(document, '#format', HTMLSelectElement)).toBeInstanceOf(
      HTMLSelectElement,
    );
    expect(() => requireElement(document, '#format', HTMLTextAreaElement)).toThrow(
      new TypeError('Element "#format" is not a HTMLTextAreaElement'),
    );
  });

  it('throws a descriptive error when the element is missing', () => {
    document.body.innerHTML = '';

    expect(() => requireElement(document, '#missing')).toThrow(
      new Error('Required element "#missing" was not found'),
    );
  });
});

describe('populateSelect', () => {
  it('replaces the options with one option per choice, in order', () => {
    document.body.innerHTML = '<select id="s"><option value="stale">Stale</option></select>';
    const select = requireElement(document, '#s', HTMLSelectElement);

    populateSelect(select, [
      { id: 'urls', label: 'URLs only' },
      { id: 'markdown', label: 'Markdown links' },
    ]);

    expect([...select.options].map((option) => [option.value, option.textContent])).toEqual([
      ['urls', 'URLs only'],
      ['markdown', 'Markdown links'],
    ]);
  });
});
