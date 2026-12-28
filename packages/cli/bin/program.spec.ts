import { createProgram } from './program.mjs';

it('points to Ezra help when an option is unknown', async () => {
  const errors: string[] = [];
  const program = createProgram()
    .exitOverride()
    .configureOutput({ writeErr: (text) => errors.push(text) });

  await expect(program.parseAsync(['--unknown'], { from: 'user' })).rejects.toMatchObject({ exitCode: 1 });
  expect(errors.join('')).toContain('--unknown');
  expect(errors.join('')).toContain('ezra-ai --help');
});
