// The rules this code is held to. They look for mistakes (undefined names, dead code, forgotten awaits), not for taste.
const browser = 'window document navigator location history localStorage sessionStorage setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame requestIdleCallback queueMicrotask console fetch URL URLSearchParams Blob File FileReader Worker Event CustomEvent MutationObserver ResizeObserver IntersectionObserver NodeFilter Node HTMLElement matchMedia getComputedStyle performance structuredClone TextEncoder TextDecoder CompressionStream DecompressionStream atob btoa globalThis crypto innerWidth innerHeight AudioContext AbortController';
export default [
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: Object.fromEntries(browser.split(' ').map((k) => [k, 'readonly'])) },
    rules: {
      'no-undef': 'error', 'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'none', ignoreRestSiblings: true }], 'no-dupe-keys': 'error', 'no-dupe-args': 'error', 'no-dupe-else-if': 'error', 'no-duplicate-case': 'error', 'no-duplicate-imports': 'error',
      'no-const-assign': 'error', 'no-func-assign': 'error', 'no-import-assign': 'error', 'no-redeclare': 'error', 'no-self-assign': 'error', 'no-self-compare': 'error', 'no-unreachable': 'error', 'no-unreachable-loop': 'error', 'no-unsafe-finally': 'error', 'no-unsafe-negation': 'error',
      'no-unsafe-optional-chaining': 'error', 'no-async-promise-executor': 'error', 'no-loss-of-precision': 'error', 'no-sparse-arrays': 'error', 'no-empty': ['error', { allowEmptyCatch: false }], 'no-constant-condition': ['error', { checkLoops: false }],
      'no-var': 'error', 'prefer-const': ['error', { destructuring: 'all' }], eqeqeq: ['error', 'always', { null: 'ignore' }], 'no-eval': 'error', 'no-implied-eval': 'error', 'no-new-func': 'error', 'no-throw-literal': 'error', 'no-implicit-globals': 'error', 'array-callback-return': 'error', 'use-isnan': 'error', 'valid-typeof': 'error', 'no-shadow-restricted-names': 'error', 'no-useless-catch': 'error', 'no-useless-escape': 'error', 'no-unused-expressions': ['error', { allowShortCircuit: true, allowTernary: true }],
    },
  },
  // A catalogue entry is always called with (shown, raw); most need only the first.
  { files: ['**/lang/*.js'], rules: { 'no-unused-vars': 'off' } },
];
