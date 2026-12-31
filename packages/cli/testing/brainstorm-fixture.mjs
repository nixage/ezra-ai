const required = [
  'problem',
  'goal',
  'current_behavior',
  'expected_behavior',
  'scope',
  'exclusions',
  'constraints',
  'approach',
  'success_criteria',
];
const conditional = [
  'architecture',
  'ownership',
  'public_contracts',
  'compatibility',
  'dependencies',
  'data_model',
  'migration',
  'failure_behavior',
  'edge_cases',
  'security',
  'performance',
  'concurrency',
  'ux',
  'testing_strategy',
  'rollout_and_rollback',
];

/** @param {string} project @param {string} task */
export function readyBrainstorm(project, task) {
  const criteria = [...required, ...conditional];
  return [
    '---',
    `project: ${project}`,
    `task: ${task}`,
    'schema_version: 2',
    'open_material_decisions: 0',
    'design_confirmed: true',
    ...criteria.map((name) => `criterion_${name}: confirmed`),
    '---',
    '# CSV import',
    ...criteria.flatMap((name) => [`## criterion_${name}`, `Source: Import specification, ${name}`]),
    '',
  ].join('\n');
}
