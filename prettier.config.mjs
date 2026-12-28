/**
 * @see https://prettier.io/docs/configuration
 * @type {import('prettier').Config}
 */
export default {
  singleQuote: true,
  semi: true,
  printWidth: 120,
  tabWidth: 2,
  useTabs: false,
  overrides: [
    { files: ['*.ts'], options: { parser: 'typescript' } },
    {
      files: ['*.json', '.stylelintrc', '.prettierrc.*'],
      options: { parser: 'json' },
    },
    { files: ['*.scss'], options: { parser: 'scss' } },
    { files: ['*.html'], options: { parser: 'html' } },
    {
      files: ['*.component.html', '*.template.html'],
      options: { parser: 'angular' },
    },
    {
      files: ['*.svg'],
      options: {
        parser: 'html',
        htmlWhitespaceSensitivity: 'ignore',
      },
    },
    { files: ['*.yml', '*.yaml'], options: { parser: 'yaml' } },
    { files: ['*.md'], options: { parser: 'markdown', proseWrap: 'always' } },
  ],
};
