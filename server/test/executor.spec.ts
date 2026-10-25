import 'reflect-metadata';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExecutorService } from '../src/executor/executor.service';
import { VariablesService } from '../src/variables/variables.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { ExecuteDto } from '../src/executor/dto';

function setup() {
  const prisma = {
    callHistory: { create: vi.fn(async () => ({ id: 'history-1' })) },
    environment: {
      findFirst: vi.fn(async () => ({ variables: {} })),
      findMany: vi.fn(async () => []),
    },
    variableRule: { findMany: vi.fn(async () => []), update: vi.fn() },
  };
  const vars = new VariablesService(prisma as unknown as PrismaService);
  const service = new ExecutorService(prisma as unknown as PrismaService, vars);
  const fetch = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) => new Response('{}', {
    status: 200, headers: { 'Content-Type': 'application/json' },
  }));
  vi.stubGlobal('fetch', fetch);
  return { service, prisma, vars, fetch };
}

afterEach(() => vi.unstubAllGlobals());

describe('request execution', () => {
  it('ignores variables in disabled fields and unused body/auth settings', async () => {
    const { service, fetch } = setup();
    const result = await service.execute({
      method: 'GET', url: 'https://example.test/items',
      headers: [{ key: 'X-Ignored', value: '{{missingHeader}}', enabled: false }],
      queryParams: [{ key: 'ignored', value: '{{missingQuery}}', enabled: false }],
      bodyType: 'json', body: '{{missingBody}}',
      authType: 'none', authConfig: { token: '{{missingToken}}' },
    });
    expect(result.success).toBe(true);
    expect(fetch).toHaveBeenCalledWith('https://example.test/items', expect.objectContaining({
      headers: { 'Content-Type': 'application/json' }, body: undefined,
    }));
  });

  it('ignores disabled multipart fields while substituting enabled text parts', async () => {
    const { service, fetch, vars } = setup();
    vi.spyOn(vars, 'getActiveEnvVariables').mockResolvedValue({ title: 'hello' });
    const result = await service.execute({
      method: 'POST', url: 'https://example.test/upload', bodyType: 'multipart',
      multipart: [
        { key: 'ignored', value: '{{missing}}', enabled: false },
        { key: 'title', value: '{{title}}' },
      ],
    });
    expect(result.success).toBe(true);
    const body = fetch.mock.calls[0][1]!.body as FormData;
    expect([...body.entries()]).toEqual([['title', 'hello']]);
  });

  it('still blocks undefined variables in enabled fields', async () => {
    const { service, fetch } = setup();
    const result = await service.execute({
      method: 'GET', url: 'https://example.test',
      headers: [{ key: 'Authorization', value: '{{missing}}' }],
    });
    expect(result.blocked).toBe(true);
    expect(result.unresolved).toEqual(['missing']);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does not consume per-use values for filenames on text parts', async () => {
    const { service, fetch, prisma } = setup();
    prisma.variableRule.findMany.mockResolvedValue([
      { id: 'seq', name: 'seq', type: 'sequence', config: { start: 1, perUse: true }, state: {} },
    ] as never);
    await service.execute({
      method: 'POST', url: 'https://example.test', bodyType: 'multipart',
      multipart: [
        { key: 'first', type: 'text', value: '{{seq}}', filename: '{{seq}}' },
        { key: 'second', type: 'text', value: '{{seq}}' },
        { key: 'third', type: 'text', value: '{{seq}}' },
      ],
    });
    expect([...(fetch.mock.calls[0][1]!.body as FormData).values()]).toEqual(['1', '2', '3']);
  });

  it.each([
    ['https://example.test/items#section', 'https://example.test/items?page=2&api_key=a%20b#section'],
    ['https://example.test/items?sort=asc#section', 'https://example.test/items?sort=asc&page=2&api_key=a%20b#section'],
    ['https://example.test/items?', 'https://example.test/items?page=2&api_key=a%20b'],
  ])('adds query parameters and API keys before the fragment in %s', async (url, expected) => {
    const { service, fetch } = setup();
    await service.execute({
      method: 'GET', url, queryParams: [{ key: 'page', value: '2' }],
      authType: 'apikey', authConfig: { key: 'api_key', value: 'a b', in: 'query' },
    });
    expect(fetch.mock.calls[0][0]).toBe(expected);
    expect(new URL(expected).searchParams.get('page')).toBe('2');
  });

  it('uses scenario values ahead of per-use rules without advancing the overridden sequence', async () => {
    const { service, prisma } = setup();
    prisma.variableRule.findMany.mockResolvedValue([
      { id: 'seq', name: 'id', type: 'sequence', config: { start: 1, perUse: true }, state: {} },
    ] as never);
    const dto: ExecuteDto = {
      method: 'POST', url: 'https://example.test', bodyType: 'json',
      body: '{"first":"{{id}}","second":"{{id}}"}',
    };
    const result = await service.execute(dto, { id: 'from-row' });
    expect(JSON.parse(result.request.body!)).toEqual({ first: 'from-row', second: 'from-row' });
    expect(prisma.variableRule.update).not.toHaveBeenCalled();
  });
});
