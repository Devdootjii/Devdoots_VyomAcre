/**
 * A deliberately tiny ESLint config: only "is this variable defined?".
 *
 * The rest of the project's lint rules have pre-existing violations, so a
 * full `npm run lint` gate would block every PR. This one rule is different:
 * an undefined variable in JSX means a blank white page in production, and it
 * is exactly the bug that shipped twice (handleGoogle). Cheap to run, and it
 * only fails on something that is always wrong.
 */
import globals from 'globals';

export default [
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: { 'no-undef': 'error' },
  },
];
