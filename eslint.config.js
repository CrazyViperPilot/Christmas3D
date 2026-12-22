import tseslint from 'typescript-eslint';

/** Folder dependencies from docs/ARCHITECTURE.md. `typesOnly` folders may only be used via `import type`. */
const folderRules = {
  core: { allowed: [] },
  i18n: { allowed: ['core'] },
  audio: { allowed: ['core'] },
  input: { allowed: ['core'] },
  world: { allowed: ['core'] },
  gameplay: { allowed: ['core', 'i18n', 'input', 'world'] },
  persistence: { allowed: ['core', 'i18n'], typesOnly: ['gameplay'] },
  ui: { allowed: ['core', 'i18n', 'persistence'], typesOnly: ['gameplay', 'input'] },
  features: {
    allowed: ['core', 'i18n', 'audio', 'input', 'world', 'gameplay', 'persistence', 'ui'],
    typesOnly: ['app'],
  },
  app: {
    allowed: ['core', 'i18n', 'audio', 'input', 'world', 'gameplay', 'persistence', 'ui', 'features'],
  },
};
const folders = Object.keys(folderRules);

/** Imports of these folders themselves (their index.ts) or of anything inside them. */
const importsOf = (names) => `^(\\.\\./)+(${names.join('|')})(/|$)`;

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
            { regex: importsOf([...forbidden, 'main']), message },
            ...(typesOnly.length > 0
              ? [
                  {
                    regex: importsOf(typesOnly),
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
