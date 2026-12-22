import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

// package.json's `sideEffects` tells the bundler which modules do something just by being
// imported. It leaves out any other module whose exports go unused, so one that registers
// or listens at the top level and is not listed there would quietly stop doing so.

const DOES_SOMETHING = new Set([
  ts.SyntaxKind.ExpressionStatement,
  ts.SyntaxKind.IfStatement,
  ts.SyntaxKind.ForOfStatement,
  ts.SyntaxKind.ForStatement,
  ts.SyntaxKind.TryStatement,
]);

const actsOnImport = (file: string) =>
  ts
    .createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest)
    .statements.some((statement) => DOES_SOMETHING.has(statement.kind));

test('every module that acts when imported is listed in package.json', () => {
  const { sideEffects } = JSON.parse(readFileSync('package.json', 'utf8'));
  const acting = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .map((file) => join('src', file))
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.|\/(tooling|cli)\//.test(file))
    .filter(actsOnImport)
    .map((file) => `./${file}`);
  const listed = (sideEffects as string[]).filter((entry) => !entry.includes('*'));
  assert.deepEqual(acting.sort(), listed.sort());
});
