import { describe, expect, it, vi } from 'vitest';

/** The grocery push: read bitrecipe's list, add to it, write it back once. */
const select = vi.fn();
const rpc = vi.fn();
vi.mock('./client', () => ({ db: {} }));
vi.mock('./barcode-queries', () => ({}));
vi.mock('@/lib/widget-refresh', () => ({ widgetsChanged: () => undefined }));
vi.mock('@/lib/health/mirror', () => ({}));
vi.mock('@/lib/family', () => ({ family: { select: (...a: unknown[]) => select(...a), rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock('@/lib/ai-gemini-first', () => ({}));

const { addToBitrecipeGrocery, fetchMealPlan } = await import('./bitrecipe-queries');

describe('addToBitrecipeGrocery', () => {
  it('pushes the merged list as one grocery item, stamped now', async () => {
    select.mockResolvedValueOnce([{ data: { entries: [{ rid: 'a', servings: 2, skip: [] }], manual: [], checked: {} } }]);
    rpc.mockResolvedValueOnce(1);
    const before = Date.now();
    expect(await addToBitrecipeGrocery([{ id: 'a', servings: 4 }, { id: 'b', servings: 3 }])).toBe(1);
    expect(select.mock.calls[0][1]).toContain('kind=eq.grocery&id=eq.list&deleted=eq.false');
    expect(rpc).toHaveBeenCalledTimes(1);
    const [fn, args] = rpc.mock.calls[0] as [string, { items: { kind: string; id: string; data: { entries: unknown[] }; deleted: boolean; modified: number }[] }];
    expect(fn).toBe('bitrecipe_push');
    expect(args.items).toHaveLength(1);
    expect(args.items[0]).toMatchObject({ kind: 'grocery', id: 'list', deleted: false });
    expect(args.items[0].modified).toBeGreaterThanOrEqual(before);
    expect(args.items[0].data.entries).toEqual([
      { rid: 'a', servings: 2, skip: [] },
      { rid: 'b', servings: 3, skip: [] },
    ]);
  });

  it('writes nothing when every recipe is already on the list', async () => {
    rpc.mockClear();
    select.mockResolvedValueOnce([{ data: { entries: [{ rid: 'a', servings: 2, skip: [] }] } }]);
    expect(await addToBitrecipeGrocery([{ id: 'a', servings: 2 }])).toBe(0);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('fetchMealPlan', () => {
  it("reads the plan from bitrecipe's profile row", async () => {
    select.mockResolvedValueOnce([{ data: { xp: 10, plan: { days: { '2026-12-15': ['r1'] } } } }]);
    expect(await fetchMealPlan()).toEqual({ '2026-12-15': ['r1'] });
    expect(select.mock.calls.at(-1)![1]).toContain('kind=eq.profile&id=eq.me');
  });
});
