import { applySync } from '../synchronization/apply.mjs';
import { planSync } from '../synchronization/plan.mjs';

/**
 * @param {{userHome: string, codexHome: string, dryRun?: boolean, force?: boolean}} options
 * @returns {import('../synchronization/plan.mjs').SetupAction[]}
 */
export function setup({ userHome, codexHome, dryRun = false, force = false }) {
  const plan = planSync({ userHome, codexHome, mode: 'setup', force });
  if (!dryRun) applySync(plan);
  // Only reinstall can schedule a restore.
  return /** @type {import('../synchronization/plan.mjs').SetupAction[]} */ (plan.actions);
}
