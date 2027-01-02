import { useState } from 'react';
import { analyzeArrayBuffer } from '../../audio/analyze';
import {
  canReuseAnalysis,
  loadAnalysisLocal,
  serializeAnalysis,
} from '../../audio/jsonIo';
import { mimeFromFileName } from '../../audio/playback';
import { songIdFromSourceKey } from '../../cues/showCueSheet';
import { useSessionStore } from '../../engine/sessionStore';

export default function AudioLoaderPanel() {
  const analysis = useSessionStore((s) => s.analysis);
  const setAnalysis = useSessionStore((s) => s.setAnalysis);
  const setAudioStorage = useSessionStore((s) => s.setAudioStorage);
  const regenerateCues = useSessionStore((s) => s.regenerateCues);
  const registerLoadedSong = useSessionStore((s) => s.registerLoadedSong);
  const cueTimeline = useSessionStore((s) => s.cueTimeline);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const onFile = async (file: File | null) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (
      !lower.endsWith('.mp3') &&
      !lower.endsWith('.wav') &&
      !lower.endsWith('.aif') &&
      !lower.endsWith('.aiff')
    ) {
      setMessage('MP3, WAV, AIF, AIFF 파일만 지원합니다.');
      return;
    }
    setBusy(true);
    setMessage('불러오는 중…');
    try {
      const buffer = await file.arrayBuffer();
      const cached = loadAnalysisLocal();
      let result = cached;
      if (!canReuseAnalysis(cached, file.name, buffer.byteLength)) {
        setMessage('파형·BPM·구간 분석 중…');
        result = await analyzeArrayBuffer(buffer, file.name);
      } else {
        setMessage('저장된 분석 JSON을 재사용합니다.');
      }

      const storageKey = result
        ? songIdFromSourceKey(result.sourceKey)
        : 'current';
      if (window.aiLighting?.saveAudioBuffer) {
        const saved = await window.aiLighting.saveAudioBuffer(
          file.name,
          buffer,
          storageKey,
        );
        setAudioStorage(saved.storageKey, saved.fileName);
      } else {
        // 브라우저: object URL은 Live가 같은 문서일 때만 — 키만 표시
        setAudioStorage(storageKey, file.name);
      }

      if (result) {
        setAnalysis(result, file.name);
        registerLoadedSong(
          result,
          useSessionStore.getState().audioStorageKey ?? storageKey,
        );
        if (window.aiLighting?.saveAnalysisJson) {
          await window.aiLighting.saveAnalysisJson(
            serializeAnalysis(result),
          );
        }
        setMessage(
          `완료 · BPM ${result.beatGrid.bpm} · 구간 ${result.sections.length} · 큐 ${useSessionStore.getState().cueTimeline?.cues.length ?? 0}`,
        );
      }
    } catch (err) {
      setMessage(
        err instanceof Error ? err.message : '음원 분석에 실패했습니다.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-sm border border-stage-line bg-stage-panel/70 p-5">
      <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
        음원 로드 · 분석
      </h2>
      <p className="mt-2 text-xs text-stage-mute">
        MP3/WAV/AIF/AIFF → 파형·BPM·비트/마디·Intro~Outro·구간 에너지 → JSON 저장/재사용
      </p>
      <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-stage-line bg-black/25 px-4 py-8 text-sm text-stage-mute hover:border-stage-accent hover:text-white">
        <span>{busy ? '처리 중…' : '클릭하여 MP3/WAV/AIF/AIFF 선택'}</span>
        <input
          type="file"
          accept=".mp3,.wav,.aif,.aiff,audio/mpeg,audio/wav,audio/aiff,audio/x-aiff"
          className="hidden"
          disabled={busy}
          onChange={(e) => void onFile(e.target.files?.[0] ?? null)}
        />
      </label>
      {message && (
        <p className="mt-3 text-xs text-stage-accent">{message}</p>
      )}
      {analysis && (
        <dl className="mt-4 grid grid-cols-2 gap-2 text-xs text-stage-mute">
          <div>
            <dt>파일</dt>
            <dd className="text-white">{analysis.fileName}</dd>
          </div>
          <div>
            <dt>길이</dt>
            <dd className="text-white">
              {analysis.durationSec.toFixed(1)}s
            </dd>
          </div>
          <div>
            <dt>BPM</dt>
            <dd className="text-white">{analysis.beatGrid.bpm}</dd>
          </div>
          <div>
            <dt>비트 / 마디</dt>
            <dd className="text-white">
              {analysis.beatGrid.beats.length} / {analysis.beatGrid.bars.length}
            </dd>
          </div>
          <div>
            <dt>구간</dt>
            <dd className="text-white">{analysis.sections.length}</dd>
          </div>
          <div>
            <dt>큐</dt>
            <dd className="text-white">{cueTimeline?.cues.length ?? 0}</dd>
          </div>
        </dl>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!analysis}
          onClick={() => regenerateCues()}
          className="rounded border border-stage-line px-3 py-2 text-xs text-white hover:border-stage-accent disabled:opacity-40"
        >
          큐 타임라인 재생성
        </button>
        <span className="self-center text-[10px] text-stage-mute">
          {mimeFromFileName(analysis?.fileName ?? '')}
        </span>
      </div>
    </section>
  );
}
