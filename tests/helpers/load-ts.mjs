import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
export function loadPureTS(file) {
  const root = path.resolve('tests');
  const temp = mkdtempSync(path.join(root, '.dialog-runtime-'));
  try {
    const target = path.join(temp, 'module.cjs');
    writeFileSync(
      target,
      ts.transpileModule(readFileSync(file, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText,
    );
    return createRequire(import.meta.url)(target);
  } finally {
    if (
      path.dirname(path.resolve(temp)) !== root ||
      !path.basename(temp).startsWith('.dialog-runtime-')
    )
      throw new Error('Unsafe temporary path');
    rmSync(temp, { recursive: true, force: true });
  }
}
