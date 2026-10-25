import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { VariablesService } from '../src/variables/variables.service';
import { PrismaService } from '../src/prisma/prisma.service';

function setup(rules: { id: string; name: string; type: string; config: object; state: object }[]) {
  const update = vi.fn(async ({ where, data }) => {
    const rule = rules.find((r) => r.id === where.id)!;
    rule.state = data.state;
    return rule;
  });
  const prisma = {
    environment: {
      findFirst: async () => ({ variables: { token: 'sample' } }),
      findMany: async () => [],
    },
    variableRule: { findMany: async () => rules, update },
  };
  return { vars: new VariablesService(prisma as unknown as PrismaService), update };
}

describe('rule dependency resolution', () => {
  it('does not advance a sequence when only an environment variable is used', async () => {
    const { vars, update } = setup([
      { id: 'seq', name: 'seq', type: 'sequence', config: { start: 1 }, state: {} },
    ]);
    const resolved = await vars.resolveContext(true, undefined, { token: 1 });
    expect(resolved.ctx.token).toBe('sample');
    expect(update).not.toHaveBeenCalled();
  });

  it('resolves expression dependencies in order and leaves unrelated rules untouched', async () => {
    const { vars, update } = setup([
      { id: 'outer', name: 'outer', type: 'expression', config: { expr: 'concat(inner, "!")' }, state: {} },
      { id: 'inner', name: 'inner', type: 'expression', config: { expr: 'concat("TX", pad(seq, 3))' }, state: {} },
      { id: 'seq', name: 'seq', type: 'sequence', config: { start: 1 }, state: {} },
      { id: 'unused', name: 'unused', type: 'sequence', config: { start: 50 }, state: {} },
    ]);
    const resolved = await vars.resolveContext(true, undefined, { outer: 1 });
    expect(resolved.ctx.outer).toBe('TX001!');
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({ where: { id: 'seq' }, data: { state: { current: 2 } } });
  });

  it('preserves per-use sequences wrapped by an expression', async () => {
    const { vars, update } = setup([
      { id: 'seq', name: 'seq', type: 'sequence', config: { start: 1 }, state: {} },
      { id: 'txn', name: 'txn', type: 'expression', config: { expr: 'concat("TX", pad(seq, 4))', perUse: true }, state: {} },
    ]);
    const first = await vars.resolveContext(true, undefined, { txn: 3 });
    const second = await vars.resolveContext(true, undefined, { txn: 1 });
    expect(first.ctxLists.txn).toEqual(['TX0001', 'TX0002', 'TX0003']);
    expect(second.ctx.txn).toBe('TX0004');
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('does not persist sequence state during previews', async () => {
    const { vars, update } = setup([
      { id: 'seq', name: 'seq', type: 'sequence', config: { start: 1 }, state: {} },
    ]);
    expect((await vars.resolveContext(false)).ctx.seq).toBe('1');
    expect(update).not.toHaveBeenCalled();
  });
});
