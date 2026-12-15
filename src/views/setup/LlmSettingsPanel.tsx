import { useState } from 'react';
import { useLightingStore } from '../../engine/store';
import type { LlmProvider } from '../../inventory/types';

/**
 * LLM/Ollama 엔드포인트·모델 설정.
 * API 키는 코드/공유상태에 넣지 않고 secrets에만 저장.
 */
export default function LlmSettingsPanel() {
  const llmSettings = useLightingStore((s) => s.llmSettings);
  const setLlmSettings = useLightingStore((s) => s.setLlmSettings);
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [keyMsg, setKeyMsg] = useState('');

  const saveKey = async () => {
    const api = window.aiLighting;
    if (!api?.saveLlmApiKey) {
      setKeyMsg('Electron에서만 키를 저장할 수 있습니다');
      return;
    }
    const r = await api.saveLlmApiKey(apiKeyDraft.trim());
    setLlmSettings({
      ...llmSettings,
      hasApiKey: Boolean(r.hasApiKey),
    });
    setApiKeyDraft('');
    setKeyMsg(r.hasApiKey ? '키를 secrets에 저장했습니다' : '키를 비웠습니다');
  };

  return (
    <section className="rounded-sm border border-stage-line bg-stage-panel/70 p-5">
      <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-stage-accent">
        AI 연결
      </h2>
      <p className="mt-1 text-xs text-stage-mute">
        외부 LLM(OpenAI 호환) 또는 Ollama. 키는 secrets/에만 저장 · 코드 비포함
      </p>

      <label className="mt-4 block text-xs text-stage-mute">
        제공자
        <select
          className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
          value={llmSettings.provider}
          onChange={(e) =>
            setLlmSettings({
              ...llmSettings,
              provider: e.target.value as LlmProvider,
            })
          }
        >
          <option value="none">사용 안 함 (규칙 폴백만)</option>
          <option value="ollama">Ollama</option>
          <option value="openai-compatible">OpenAI 호환 API</option>
        </select>
      </label>

      <label className="mt-3 block text-xs text-stage-mute">
        엔드포인트
        <input
          className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
          value={llmSettings.endpoint}
          placeholder="http://127.0.0.1:11434 또는 https://api.openai.com/v1"
          onChange={(e) =>
            setLlmSettings({ ...llmSettings, endpoint: e.target.value })
          }
        />
      </label>

      <label className="mt-3 block text-xs text-stage-mute">
        모델
        <input
          className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
          value={llmSettings.model}
          onChange={(e) =>
            setLlmSettings({ ...llmSettings, model: e.target.value })
          }
        />
      </label>

      {llmSettings.provider === 'openai-compatible' && (
        <div className="mt-3">
          <label className="block text-xs text-stage-mute">
            API 키 (입력 후 저장 · 화면에 다시 표시하지 않음)
            <input
              type="password"
              autoComplete="off"
              className="mt-1 w-full rounded border border-stage-line bg-black/40 px-3 py-2 text-sm text-white"
              value={apiKeyDraft}
              placeholder={
                llmSettings.hasApiKey ? '(저장됨 — 바꾸려면 다시 입력)' : ''
              }
              onChange={(e) => setApiKeyDraft(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="mt-2 rounded border border-stage-line px-3 py-1.5 text-xs text-white/80"
            onClick={() => void saveKey()}
          >
            키 저장
          </button>
          {keyMsg ? (
            <p className="mt-1 text-[11px] text-stage-mute">{keyMsg}</p>
          ) : null}
        </div>
      )}
    </section>
  );
}
