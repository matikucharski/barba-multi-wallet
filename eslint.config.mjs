// @ts-check
import withNuxt from './.nuxt/eslint.config.mjs';

export default withNuxt({
  rules: {
    'no-console': 'error',
    'vue/no-multiple-template-root': 'off',
    'vue/multi-word-component-names': 'off',
    '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
    '@typescript-eslint/no-explicit-any': 'off',
    '@typescript-eslint/ban-ts-comment': 'off',
    // kept relaxed to match the code style used before the ESLint 10 / flat config migration
    '@stylistic/eol-last': 'off',
    '@stylistic/no-trailing-spaces': 'off',
    '@stylistic/space-before-function-paren': 'off',
    '@stylistic/member-delimiter-style': 'off',
    '@stylistic/max-statements-per-line': 'off',
    'vue/max-attributes-per-line': 'off',
    'vue/block-tag-newline': 'off',
    'vue/html-comment-content-spacing': 'off',
    'nuxt/nuxt-config-keys-order': 'off'
  }
});
