// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'server/**'],
  },
  {
    // Cỡ chữ và bo góc lấy từ thang trong src/theme.ts. Hình tròn, thanh tiến độ (có đặt rộng hoặc cao) được dùng số.
    files: ['src/**/*.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: "Property[key.name='fontSize'] > Literal", message: 'Dùng cỡ chữ T.* trong @/theme.' },
        {
          selector:
            "ObjectExpression:not(:has(> Property[key.name=/^(width|height|minWidth|minHeight)$/])) > Property[key.name='borderRadius'] > Literal",
          message: 'Dùng radius.* trong @/theme.',
        },
      ],
    },
  },
]);
