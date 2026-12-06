import { createMemoryStore } from '../../src/store';
import { withStoreLock } from '../../src/store/lock';

describe('withStoreLock', () => {
  it('runs callers on the same store one after another', async () => {
    const store = createMemoryStore();
    const log: string[] = [];
    const slow = (name: string) => async () => {
      log.push(`${name} start`);
      await new Promise((r) => setTimeout(r, 5));
      log.push(`${name} end`);
    };
    await Promise.all([withStoreLock(store, slow('a')), withStoreLock(store, slow('b'))]);
    expect(log).toEqual(['a start', 'a end', 'b start', 'b end']);
  });

  it('a throw does not block later callers; other stores are independent', async () => {
    const s1 = createMemoryStore();
    const s2 = createMemoryStore();
    await expect(withStoreLock(s1, async () => { throw new Error('x'); })).rejects.toThrow('x');
    expect(await withStoreLock(s1, async () => 1)).toBe(1);
    let inner = 0;
    await withStoreLock(s1, async () => { inner = await withStoreLock(s2, async () => 2); });
    expect(inner).toBe(2);
  });
});
