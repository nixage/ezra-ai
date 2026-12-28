/** @type {import('@commitlint/types').UserConfig} */
const config = {
  extends: ['@commitlint/config-conventional'],
  defaultIgnores: false,
  plugins: [
    {
      rules: {
        'ezra-scope': ({ type, scope, subject }) => [
          /^ez-[0-9]+$/.test(scope ?? '') ||
            (type === 'chore' &&
              scope === 'release' &&
              /^v(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}$/.test(subject ?? '')),
          'Use an ez-<number> scope or the release form chore(release): v<major>.<minor>.<patch>.',
        ],
      },
    },
  ],
  rules: { 'ezra-scope': [2, 'always'] },
};

export default config;
