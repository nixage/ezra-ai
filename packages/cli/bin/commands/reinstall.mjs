import { createInterface } from 'node:readline';
import toolkit from '../../package.json' with { type: 'json' };
import { displayPath } from '../project/paths.mjs';
import { applySync } from '../synchronization/apply.mjs';
import { planSync } from '../synchronization/plan.mjs';

/** @param {NodeJS.ReadStream} input @param {NodeJS.WriteStream} output @returns {Promise<boolean>} */
function confirmReinstall(input, output) {
  return new Promise((resolve, reject) => {
    const prompt = createInterface({ input, output, terminal: true });
    prompt.once('close', () => resolve(false));
    prompt.once('SIGINT', () => prompt.close());
    prompt.once('error', (error) => {
      reject(error);
      prompt.close();
    });
    prompt.question('Apply these changes? [y/N] ', (answer) => {
      resolve(/^(y|yes)$/i.test(answer.trim()));
      prompt.close();
    });
  });
}

/**
 * @param {{userHome:string,codexHome:string,dryRun?:boolean,yes?:boolean,input:NodeJS.ReadStream,output:NodeJS.WriteStream}} options
 */
export async function reinstall({ userHome, codexHome, dryRun, yes, input, output }) {
  output.write(`Ezra reinstall v${toolkit.version}\nProfile: ${displayPath(codexHome)}\n`);
  let plan;
  try {
    plan = planSync({ userHome, codexHome, mode: 'reinstall' });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      reason +
        ' No changes made. Check the reported path and profile, preserve personal files and resolve the conflict before retrying.',
      { cause: error },
    );
  }
  if (!plan.actions.length) {
    output.write('No changes.\n');
    return;
  }
  if (dryRun) output.write('Dry run. No files written.\n');
  for (const { path, action } of plan.actions) {
    const warning = action === 'restore' ? ' (local edits will be lost)' : '';
    output.write(`${action} ${displayPath(path)}${warning}\n`);
  }
  if (dryRun) return;
  if (!yes) {
    if (!input.isTTY || !output.isTTY)
      throw new Error(
        'Interactive confirmation required. Review --dry-run and use --yes to proceed without a terminal.',
      );
    if (!(await confirmReinstall(input, output))) {
      output.write('Cancelled. No changes made.\n');
      return;
    }
  }
  applySync(plan);
  output.write('Reinstall complete.\n');
}
