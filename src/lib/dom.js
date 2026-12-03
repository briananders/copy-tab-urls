/**
 * Small DOM helpers shared by the popup and options page.
 *
 * @module dom
 */

/**
 * Find an element that the page cannot work without.
 *
 * @template {Element} [T=HTMLElement]
 * @param {ParentNode} root - Document or element to search.
 * @param {string} selector - CSS selector.
 * @param {new (...args: any[]) => T} [expectedType] - Constructor the element must be an instance of.
 * @returns {T} The element.
 * @throws {Error} When no element matches.
 * @throws {TypeError} When the element is not of the expected type.
 */
export function requireElement(root, selector, expectedType) {
  const element = root.querySelector(selector);
  if (!element) {
    throw new Error(`Required element "${selector}" was not found`);
  }
  if (expectedType && !(element instanceof expectedType)) {
    throw new TypeError(`Element "${selector}" is not a ${expectedType.name}`);
  }
  return /** @type {T} */ (element);
}

/**
 * Replace a `<select>` element's options.
 *
 * @param {HTMLSelectElement} select - Element to fill.
 * @param {ReadonlyArray<{ id: string, label: string }>} choices - Options in display order.
 * @returns {void}
 */
export function populateSelect(select, choices) {
  const ownerDocument = select.ownerDocument;
  select.replaceChildren(
    ...choices.map((choice) => {
      const option = ownerDocument.createElement('option');
      option.value = choice.id;
      option.textContent = choice.label;
      return option;
    }),
  );
}
