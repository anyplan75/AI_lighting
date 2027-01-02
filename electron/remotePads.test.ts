import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('remote pads', () => {
  it('tally마다 패드 버튼을 다시 만들지 않는다', () => {
    const src = readFileSync(new URL('./remote-ui/remote.js', import.meta.url), 'utf8');
    const tallyFn = src.slice(src.indexOf('function renderTally'), src.indexOf('function syncPads'));
    expect(tallyFn).toContain('syncPads()');
    expect(tallyFn).not.toContain('renderPads()');
    expect(src).toContain('signature !== padSignature');
  });
});
