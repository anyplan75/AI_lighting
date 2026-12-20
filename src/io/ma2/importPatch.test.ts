import { describe, expect, it } from 'vitest';
import { importPatchAuto, importPatchFromCsv } from './importPatch';
import { importCuesAuto } from './importCues';
import { parseMa2CueListText, mapMa2OscStatus } from './telnetParse';

describe('importPatch', () => {
  it('CSV 패치를 PatchSet으로 만든다', () => {
    const csv = `name,universe,address,channels
Front,1,1,4
Back,1,10,4`;
    const r = importPatchFromCsv(csv);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.patchSet.fixtures).toHaveLength(2);
  });

  it('.show는 거부한다', () => {
    const r = importPatchAuto('binary', 'show.show');
    expect(r.ok).toBe(false);
  });
});

describe('importCues', () => {
  it('CSV 큐를 읽는다', () => {
    const csv = `cueList,cue,name
1,1,Intro
1,2,Chorus`;
    const r = importCuesAuto(csv);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.cues).toHaveLength(2);
      expect(r.cues[0]!.command).toContain('Goto Cue');
    }
  });
});

describe('telnetParse', () => {
  it('Cue 목록 텍스트를 뽑는다', () => {
    const text = `Cue 1.1 Intro\nCue 1.2 Verse\nOK`;
    const { cues } = parseMa2CueListText(text);
    expect(cues.length).toBeGreaterThanOrEqual(2);
  });

  it('OSC GM 주소를 요약한다', () => {
    const m = mapMa2OscStatus('/gma2/grandmaster', [0.5]);
    expect(m?.kind).toBe('grandMaster');
  });
});
