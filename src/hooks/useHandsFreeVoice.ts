import { useCallback, useEffect, useRef, useState } from 'react';
import { LanguageCode } from '../types/sarkari';

export type VoiceLoopPhase = 'idle' | 'listening' | 'hearing_speech' | 'transcribing' | 'paused';

interface UseHandsFreeVoiceOptions {
  language: LanguageCode;
  visitorId?: string;
  paused: boolean;
  onTranscript: (text: string) => void;
  onError: (msg: string) => void;
}

const NON_SPEECH_ARTIFACT_REGEX =
  /^[\s.,!?;:\-–—…]*(\[(silence|noise|inaudible|blank_audio|music|background\s*noise)\]|\((silence|noise|inaudible|no\s*speech|music)\))?[\s.,!?;:\-–—…]*$/i;

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // continue
    }
  }
  return '';
}

export function useHandsFreeVoice({
  language,
  visitorId,
  paused,
  onTranscript,
  onError,
}: UseHandsFreeVoiceOptions) {
  const [active, setActive] = useState(false);
  const [phase, setPhase] = useState<VoiceLoopPhase>('idle');
  const [volumeLevel, setVolumeLevel] = useState(0); // 0..1 for visual mic bars
  const [micSignalWarning, setMicSignalWarning] = useState(false);
  const [lastHeardText, setLastHeardText] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const muteGainRef = useRef<GainNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const intervalRef = useRef<number | null>(null);
  const resumeTimerRef = useRef<number | null>(null);
  const heardClearTimerRef = useRef<number | null>(null);

  const activeRef = useRef(false);
  const pausedRef = useRef(paused);
  const languageRef = useRef(language);
  const visitorIdRef = useRef(visitorId);
  const onTranscriptRef = useRef(onTranscript);
  const onErrorRef = useRef(onError);

  const cycleIdRef = useRef(0);
  const hasStartedFirstCycleRef = useRef(false);
  const discardCycleIdRef = useRef<number | null>(null);

  pausedRef.current = paused;
  languageRef.current = language;
  visitorIdRef.current = visitorId;
  onTranscriptRef.current = onTranscript;
  onErrorRef.current = onError;

  const clearTimers = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  const stopActiveRecorder = useCallback(
    (discard: boolean) => {
      clearTimers();
      const rec = recorderRef.current;
      recorderRef.current = null;
      if (discard) {
        discardCycleIdRef.current = cycleIdRef.current;
      }
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // ignore stop race
        }
      }
      setVolumeLevel(0);
    },
    [clearTimers]
  );

  const beginListeningCycle = useCallback(() => {
    if (!activeRef.current || !streamRef.current || !analyserRef.current) {
      return;
    }
    if (pausedRef.current) {
      setPhase('paused');
      return;
    }

    // Ensure no previous recorder or timer is still running
    stopActiveRecorder(true);

    const stream = streamRef.current;
    const analyser = analyserRef.current;

    // Make sure AudioContext is running (browsers may suspend it between turns)
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }

    const audioTrack = stream.getAudioTracks()[0];
    if (!audioTrack || audioTrack.readyState === 'ended') {
      onErrorRef.current('Microphone stream ended. Please click Start Voice Chat again.');
      activeRef.current = false;
      setActive(false);
      setPhase('idle');
      return;
    }

    const myCycleId = ++cycleIdRef.current;
    discardCycleIdRef.current = null;

    const mimeType = pickSupportedRecorderMime();
    let recorder: MediaRecorder;
    try {
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    } catch {
      recorder = new MediaRecorder(stream);
    }

    // Per-recorder local chunk array prevents any cross-cycle corruption
    const localChunks: BlobPart[] = [];
    let speechDetected = false;
    let speechFrames = 0;
    let lastSpeechAt = Date.now();
    const utteranceStartedAt = Date.now();
    let zeroSignalFrames = 0;
    let noiseFloor = 0.005;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        localChunks.push(ev.data);
      }
    };

    recorder.onstop = async () => {
      // Only handle stop if this cycle was NOT superseded or discarded
      if (discardCycleIdRef.current === myCycleId || !activeRef.current) {
        if (activeRef.current && pausedRef.current) {
          setPhase('paused');
        }
        return;
      }

      if (recorderRef.current === recorder) {
        recorderRef.current = null;
      }
      if (intervalRef.current !== null && cycleIdRef.current === myCycleId) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      setVolumeLevel(0);

      const blobType = recorder.mimeType || mimeType || 'audio/webm';
      const audioBlob = new Blob(localChunks, { type: blobType });
      if (audioBlob.size < 450) {
        if (activeRef.current && !pausedRef.current && cycleIdRef.current === myCycleId) {
          resumeTimerRef.current = window.setTimeout(() => beginListeningCycle(), 200);
        }
        return;
      }

      setPhase('transcribing');
      try {
        const base64 = await blobToBase64(audioBlob);
        const resp = await fetch('/api/audio/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: base64,
            mimeType: blobType.split(';')[0] || 'audio/webm',
            language: languageRef.current,
            visitorId: visitorIdRef.current,
          }),
        });

        const data = (await resp.json()) as { transcript?: string; error?: string };

        // Abort if user stopped Voice Chat while request was in flight
        if (!activeRef.current || cycleIdRef.current !== myCycleId) {
          return;
        }

        if (!resp.ok) {
          onErrorRef.current(data.error || 'Could not transcribe voice. Please try speaking again.');
        } else {
          const rawText = (data.transcript || '').trim();
          const isRealSpeech = rawText.length >= 1 && !NON_SPEECH_ARTIFACT_REGEX.test(rawText);

          if (isRealSpeech) {
            setLastHeardText(rawText);
            if (heardClearTimerRef.current !== null) {
              window.clearTimeout(heardClearTimerRef.current);
            }
            heardClearTimerRef.current = window.setTimeout(() => setLastHeardText(null), 4000);

            onTranscriptRef.current(rawText);

            // Give React a moment to enter consulting or TTS playback (which sets paused=true).
            // If it does NOT pause (e.g., auto-speak off and no search triggered), resume cleanly.
            resumeTimerRef.current = window.setTimeout(() => {
              if (
                activeRef.current &&
                !pausedRef.current &&
                cycleIdRef.current === myCycleId &&
                !recorderRef.current
              ) {
                beginListeningCycle();
              }
            }, 650);
            return;
          }
        }
      } catch (err) {
        if (activeRef.current) {
          onErrorRef.current(err instanceof Error ? err.message : 'Voice transcription failed.');
        }
      }

      // Nothing clear was heard — seamlessly resume listening
      if (activeRef.current && !pausedRef.current && cycleIdRef.current === myCycleId) {
        resumeTimerRef.current = window.setTimeout(() => beginListeningCycle(), 250);
      } else if (activeRef.current && pausedRef.current) {
        setPhase('paused');
      }
    };

    recorderRef.current = recorder;
    try {
      recorder.start(250);
    } catch (err) {
      onErrorRef.current(
        err instanceof Error ? `Microphone recorder error: ${err.message}` : 'Could not start recording.'
      );
      return;
    }
    setPhase('listening');

    const floatBuffer =
      typeof analyser.getFloatTimeDomainData === 'function'
        ? new Float32Array(analyser.fftSize)
        : null;
    const byteBuffer = new Uint8Array(analyser.fftSize);

    intervalRef.current = window.setInterval(() => {
      if (!activeRef.current || pausedRef.current || cycleIdRef.current !== myCycleId) {
        stopActiveRecorder(true);
        return;
      }

      let rms = 0;
      if (floatBuffer) {
        analyser.getFloatTimeDomainData(floatBuffer);
        let sumSquares = 0;
        for (let i = 0; i < floatBuffer.length; i++) {
          const sample = floatBuffer[i];
          sumSquares += sample * sample;
        }
        rms = Math.sqrt(sumSquares / floatBuffer.length);
      } else {
        analyser.getByteTimeDomainData(byteBuffer);
        let sumSquares = 0;
        for (let i = 0; i < byteBuffer.length; i++) {
          const centered = (byteBuffer[i] - 128) / 128;
          sumSquares += centered * centered;
        }
        rms = Math.sqrt(sumSquares / byteBuffer.length);
      }

      // Detect completely dead / OS-muted microphone input
      if (rms < 0.00005 || audioTrack.muted) {
        zeroSignalFrames += 1;
        if (zeroSignalFrames >= 80) {
          setMicSignalWarning(true);
        }
      } else {
        zeroSignalFrames = 0;
        setMicSignalWarning(false);
      }

      // Responsive visual level bar (0..1)
      setVolumeLevel(Math.min(1, rms * 22));

      const now = Date.now();

      // Adaptive noise floor that ONLY tracks quiet ambient room frames (never poisoned by speech)
      if (!speechDetected && rms < 0.02) {
        noiseFloor = noiseFloor * 0.9 + rms * 0.1;
        noiseFloor = Math.min(0.014, Math.max(0.003, noiseFloor));
      }

      const speechThreshold = Math.max(noiseFloor * 1.85, 0.0085);

      if (rms >= speechThreshold) {
        speechFrames += 1;
        lastSpeechAt = now;
        if (!speechDetected && speechFrames >= 2) {
          speechDetected = true;
          setPhase('hearing_speech');
        }
      } else if (!speechDetected) {
        speechFrames = Math.max(0, speechFrames - 1);
      }

      // Auto-send after 1.3s of natural silence once speech was detected
      if (speechDetected) {
        const silenceMs = now - lastSpeechAt;
        const totalMs = now - utteranceStartedAt;
        if (silenceMs >= 1300 || totalMs >= 18000) {
          if (intervalRef.current !== null) {
            window.clearInterval(intervalRef.current);
            intervalRef.current = null;
          }
          if (recorder.state !== 'inactive') {
            discardCycleIdRef.current = null;
            recorder.stop();
          }
        }
      } else if (now - utteranceStartedAt >= 20000) {
        // Periodically refresh idle WebM buffer so memory stays tiny while waiting quietly
        stopActiveRecorder(true);
        resumeTimerRef.current = window.setTimeout(() => beginListeningCycle(), 100);
      }
    }, 60);
  }, [stopActiveRecorder]);

  // Single authoritative lifecycle effect: starts listening when active & unpaused, pauses when AI speaks/searches
  useEffect(() => {
    if (!active) return;

    if (paused) {
      stopActiveRecorder(true);
      setPhase('paused');
      return;
    }

    const delayMs = hasStartedFirstCycleRef.current ? 260 : 40;
    hasStartedFirstCycleRef.current = true;

    resumeTimerRef.current = window.setTimeout(() => {
      if (activeRef.current && !pausedRef.current) {
        beginListeningCycle();
      }
    }, delayMs);

    return () => {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
    };
  }, [active, paused, beginListeningCycle, stopActiveRecorder]);

  const stopVoiceChat = useCallback(() => {
    activeRef.current = false;
    hasStartedFirstCycleRef.current = false;
    setActive(false);
    setPhase('idle');
    setMicSignalWarning(false);
    setLastHeardText(null);
    stopActiveRecorder(true);

    if (heardClearTimerRef.current !== null) {
      window.clearTimeout(heardClearTimerRef.current);
      heardClearTimerRef.current = null;
    }
    if (muteGainRef.current) {
      try {
        muteGainRef.current.disconnect();
      } catch {
        // ignore
      }
      muteGainRef.current = null;
    }
    if (analyserRef.current) {
      try {
        analyserRef.current.disconnect();
      } catch {
        // ignore
      }
      analyserRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, [stopActiveRecorder]);

  const startVoiceChat = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      onErrorRef.current('Microphone access is not supported in this browser.');
      return;
    }

    if (typeof MediaRecorder === 'undefined') {
      onErrorRef.current('Audio recording is not supported in this browser.');
      return;
    }

    // Create and resume AudioContext SYNCHRONOUSLY inside user click gesture so it never stays suspended
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    } catch {
      ctx = null;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch {
        // Fallback for devices/headsets that reject specific audio constraints
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      if (!ctx) {
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.25;

      // Connect through a zero-gain node to destination so Chrome/Safari actively pull live audio frames
      const muteGain = ctx.createGain();
      muteGain.gain.value = 0;

      source.connect(analyser);
      analyser.connect(muteGain);
      muteGain.connect(ctx.destination);

      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.onended = () => {
          if (activeRef.current) {
            stopVoiceChat();
          }
        };
      }

      streamRef.current = stream;
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      muteGainRef.current = muteGain;
      hasStartedFirstCycleRef.current = false;
      setMicSignalWarning(false);
      activeRef.current = true;
      setActive(true);
    } catch (err) {
      if (ctx) {
        ctx.close().catch(() => {});
      }
      onErrorRef.current(
        err instanceof Error
          ? `Microphone permission required for Live Voice Chat: ${err.message}`
          : 'Could not start microphone for Live Voice Chat.'
      );
    }
  }, [stopVoiceChat]);

  const flushSpeechNow = useCallback(() => {
    if (!activeRef.current || !recorderRef.current || recorderRef.current.state === 'inactive') {
      return;
    }
    clearTimers();
    discardCycleIdRef.current = null;
    try {
      recorderRef.current.stop();
    } catch {
      // ignore
    }
  }, [clearTimers]);

  useEffect(() => {
    return () => {
      stopVoiceChat();
    };
  }, [stopVoiceChat]);

  return {
    active,
    phase,
    volumeLevel,
    micSignalWarning,
    lastHeardText,
    startVoiceChat,
    stopVoiceChat,
    flushSpeechNow,
  };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read audio buffer.'));
    reader.readAsDataURL(blob);
  });
}
