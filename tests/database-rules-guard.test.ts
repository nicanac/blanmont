import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * An `orderByChild` query without a matching `.indexOn` still answers, but the server downloads the
 * whole node and logs a missing-index warning. This keeps `database.rules.json` in step with the code.
 */
type RuleNode = { [key: string]: RuleNode | boolean | string | string[] };

const root = process.cwd();
const { rules } = JSON.parse(readFileSync(join(root, 'database.rules.json'), 'utf8')) as {
  rules: RuleNode;
};

/** Every `ref('<node>').orderByChild('<child>')` chain in `app/`, whatever the line breaks. */
const QUERY =
  /(\w+)\s*=\s*[\w.()]+\.ref\(\s*['"`]([^'"`]+)['"`]\s*\)\s*;|\.ref\(\s*['"`]([^'"`]+)['"`]\s*\)\s*\.orderByChild\(\s*['"`]([^'"`]+)['"`]|(\w+)\.orderByChild\(\s*['"`]([^'"`]+)['"`]/g;

function findQueries(source: string): { node: string; child: string }[] {
  const refs = new Map<string, string>();
  const found: { node: string; child: string }[] = [];
  for (const [, variable, variableNode, node, child, usedVariable, usedChild] of source.matchAll(
    QUERY
  )) {
    if (variable) refs.set(variable, variableNode);
    else if (node) found.push({ node, child });
    else
      found.push({
        node: refs.get(usedVariable) ?? `unknown ref « ${usedVariable} »`,
        child: usedChild,
      });
  }
  return found;
}

const queries = readdirSync(join(root, 'app'), { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file))
  .flatMap((file) => findQueries(readFileSync(join(root, 'app', file), 'utf8')));

describe('database.rules.json', () => {
  it('finds the queries of the route reviews and the articles', () => {
    expect(queries).toEqual(
      expect.arrayContaining([
        { node: 'blog', child: 'slug' },
        { node: 'feedback', child: 'traceId' },
        { node: 'feedback', child: 'memberId' },
      ])
    );
  });

  it('indexes every child the code queries', () => {
    const missing = queries.filter(({ node, child }) => {
      const index = (rules[node] as RuleNode | undefined)?.['.indexOn'];
      return !(Array.isArray(index) ? index : [index]).includes(child);
    });
    expect(missing).toEqual([]);
  });

  it('keeps every client read and write closed: only indexes sit below the root', () => {
    expect(rules['.read']).toBe(false);
    expect(rules['.write']).toBe(false);
    const nodes = Object.entries(rules).filter(([key]) => !key.startsWith('.'));
    for (const [, node] of nodes) expect(Object.keys(node)).toEqual(['.indexOn']);
  });
});
