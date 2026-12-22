import tseslint from 'typescript-eslint';

/** Folder dependencies from docs/ARCHITECTURE.md. `typesOnly` folders may only be used via `import type`. */
const folderRules = {
  core: { allowed: [] },
  audio: { allowed: ['core'] },
  input: { allowed: ['core'] },
  world: { allowed: ['core'] },
  gameplay: { allowed: ['core', 'input', 'world'] },
  persistence: { allowed: ['core'], typesOnly: ['gameplay'] },
  ui: { allowed: ['core', 'persistence'], typesOnly: ['gameplay', 'input'] },
};
const folders = Object.keys(folderRules);

const folderConfigs = Object.entries(folderRules).map(([folder, { allowed, typesOnly = [] }]) => {
  const forbidden = folders.filter(
    (f) => f !== folder && !allowed.includes(f) && !typesOnly.includes(f)
  );
  const message = `src/${folder}: siehe Ordnertabelle in docs/ARCHITECTURE.md`;
  return {
    files: [`src/${folder}/**/*.ts`],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: [...forbidden.map((f) => `**/${f}/**`), '**/main'], message },
            ...(typesOnly.length > 0
              ? [
                  {
                    group: typesOnly.map((f) => `**/${f}/**`),
                    allowTypeImports: true,
                    message: `${message} (nur Typen)`,
                  },
                ]
              : []),
          ],
        },
      ],
    },
  };
});

export default tseslint.config(
  ...tseslint.configs.recommended,
  { files: ['src/**/*.ts'], rules: { 'max-lines': ['warn', 350] } },
  ...folderConfigs,
  { files: ['tests/**/*.ts', 'e2e/**/*.ts'], rules: { '@typescript-eslint/no-explicit-any': 'off' } }
);
