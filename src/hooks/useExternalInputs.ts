import { useEffect, useRef } from 'react';
import { AbletonInputAdapter } from '../io/inputs/ableton';
import { ResolumeInputAdapter } from '../io/inputs/resolume';
import { useLightingStore } from '../engine/store';
import { feedTcOsc } from './useTimecodeShow';

/**
 * Ableton·Resolume 인풋 어댑터를 활성 프로파일로 구동하고
 * OSC 드레인·이벤트를 BPM/싱크/요약에 반영한다.
 */
export function useExternalInputs() {
  const abletonProfiles = useLightingStore((s) => s.abletonProfiles);
  const activeAbletonProfileId = useLightingStore((s) => s.activeAbletonProfileId);
  const resolumeProfiles = useLightingStore((s) => s.resolumeProfiles);
  const activeResolumeProfileId = useLightingStore(
    (s) => s.activeResolumeProfileId,
  );
  const setBpm = useLightingStore((s) => s.setBpm);
  const setSyncSource = useLightingStore((s) => s.setSyncSource);
  const setLastInputSummary = useLightingStore((s) => s.setLastInputSummary);

  const abletonRef = useRef<AbletonInputAdapter | null>(null);
  const resolumeRef = useRef<ResolumeInputAdapter | null>(null);

  useEffect(() => {
    const abletonProfile =
      abletonProfiles.find((p) => p.id === activeAbletonProfileId) ??
      abletonProfiles[0];
    const resolumeProfile =
      resolumeProfiles.find((p) => p.id === activeResolumeProfileId) ??
      resolumeProfiles[0];

    if (abletonProfile) {
      if (!abletonRef.current) {
        abletonRef.current = new AbletonInputAdapter(abletonProfile);
      } else {
        abletonRef.current.updateProfile(abletonProfile);
      }
      abletonRef.current.setHandler((ev) => {
        if (ev.type === 'tempo' && typeof ev.payload.bpm === 'number') {
          setBpm(ev.payload.bpm);
          setSyncSource('Ableton Link');
        }
        setLastInputSummary(`ableton:${ev.type}`);
      });
      if (abletonProfile.enabled) abletonRef.current.start();
      else abletonRef.current.stop(); // stop()은 멱등(이미 정지면 emit 없음)
    }

    if (resolumeProfile) {
      if (!resolumeRef.current) {
        resolumeRef.current = new ResolumeInputAdapter(resolumeProfile);
      } else {
        resolumeRef.current.updateProfile(resolumeProfile);
      }
      resolumeRef.current.setHandler((ev) => {
        if (ev.type === 'tempo' && typeof ev.payload.bpm === 'number') {
          setBpm(ev.payload.bpm);
          setSyncSource('OSC');
        }
        if (ev.type === 'timecode' && typeof ev.payload.sec === 'number') {
          useLightingStore.getState().setPlayhead(ev.payload.sec, {
            sync: true,
          });
        }
        setLastInputSummary(`resolume:${ev.type}`);
      });
      if (resolumeProfile.enabled) resolumeRef.current.start();
      else resolumeRef.current.stop(); // stop()은 멱등
    }

    const oscPoll = setInterval(() => {
      void window.aiLighting?.drainOsc?.().then((msgs) => {
        for (const msg of msgs) {
          const args = msg.args as Array<number | string>;
          abletonRef.current?.handleOsc(msg.address, args);
          resolumeRef.current?.handleOsc(msg.address, args);
          feedTcOsc(msg.address, args);
        }
      });
    }, 50);

    return () => {
      clearInterval(oscPoll);
      abletonRef.current?.stop();
      resolumeRef.current?.stop();
    };
  }, [
    abletonProfiles,
    activeAbletonProfileId,
    resolumeProfiles,
    activeResolumeProfileId,
    setBpm,
    setSyncSource,
    setLastInputSummary,
  ]);
}
