import { describe, expect, it } from 'vitest';
import { describeChangeFa } from '../src/lib/sales';

describe('describeChangeFa', () => {
  it('says how far sales moved from the period before', () => {
    expect(describeChangeFa(150, 100)?.direction).toBe('up');
    expect(describeChangeFa(25, 100)).toMatchObject({ direction: 'down' });
    expect(describeChangeFa(25, 100)?.text).toContain('75');
    expect(describeChangeFa(1001, 1000)?.direction).toBe('same');
  });

  it('stays silent when there was nothing to compare with', () => {
    expect(describeChangeFa(500, 0)).toBeNull();
  });
});
