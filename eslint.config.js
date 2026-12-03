import js from '@eslint/js';
import jsdoc from 'eslint-plugin-jsdoc';
import globals from 'globals';

/**
 * Every named function, method, and class must carry a JSDoc block. Inline
 * callbacks (for example `links.map((link) => link.url)`) are exempt because
 * documenting them would add noise without adding meaning.
 */
const requireJsdocOnEveryNamedFunction = [
  'error',
  {
    require: {
      FunctionDeclaration: true,
      FunctionExpression: true,
      MethodDefinition: true,
      ClassDeclaration: true,
      ArrowFunctionExpression: false,
    },
    contexts: [
      'VariableDeclarator > ArrowFunctionExpression',
      'ExportDefaultDeclaration > ArrowFunctionExpression',
    ],
    checkConstructors: false,
  },
];

export default [
  {
    ignores: [
      'node_modules/',
      'dist/',
      'artifacts/',
      'coverage/',
      'test-results/',
      'playwright-report/',
      'safari-xcode/',
    ],
  },
  js.configs.recommended,
  jsdoc.configs['flat/recommended-error'],
  {
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
    },
    settings: {
      jsdoc: { mode: 'typescript' },
    },
    rules: {
      'jsdoc/require-jsdoc': requireJsdocOnEveryNamedFunction,
      'jsdoc/require-description': 'error',
      'jsdoc/require-param-description': 'error',
      'jsdoc/require-returns-description': 'error',
      'jsdoc/check-tag-names': ['error', { definedTags: ['vitest-environment'] }],
      'jsdoc/no-undefined-types': 'off',
      'jsdoc/tag-lines': ['error', 'any', { startLines: 1 }],
      'jsdoc/reject-any-type': 'off',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'always'],
      'prefer-const': 'error',
      'no-var': 'error',
    },
  },
  {
    files: ['src/**/*.js'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.webextensions },
    },
  },
  {
    files: ['scripts/**/*.js', 'test/**/*.js', '*.config.js'],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
  {
    files: ['test/**/*.js'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
  },
  {
    // End-to-end tests evaluate some callbacks inside extension pages.
    files: ['test/e2e/**/*.js'],
    languageOptions: {
      globals: { ...globals.webextensions },
    },
  },
];
