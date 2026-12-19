"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Where a spoken conversation is: listening to the owner, turning speech
 * into text, waiting for the assistant, or reading its reply aloud. */
export type VoicePhase = "off" | "listening" | "transcribing" | "thinking" | "speaking";

/** Silence that ends a question once speech has started. */
const END_SILENCE_MS = 1300;
/** Give up when nothing is said for this long after "listening" starts. */
const NO_SPEECH_MS = 9000;
/** A question is never longer than this. */
const MAX_QUESTION_MS = 60_000;

class Stopped extends Error {}

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((t) =>
    MediaRecorder.isTypeSupported(t),
  );
}

/** Records one question: starts at once, ends on a pause after speech.
 * Resolves to null when nothing was said. */
function recordQuestion(stream: MediaStream, signal: AbortSignal, onLevel: (level: number) => void): Promise<Blob | null> {
  return new Promise((resolve, reject) => {
    const mimeType = pickMimeType();
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    const audio = new AudioContext();
    const analyser = audio.createAnalyser();
    analyser.fftSize = 1024;
    audio.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);

    const started = performance.now();
    let noise = 0.01;
    let spoke = false;
    let lastVoice = started;
    let done = false;

    const finish = (keep: boolean) => {
      if (done) return;
      done = true;
      clearInterval(timer);
      recorder.onstop = () => {
        void audio.close();
        onLevel(0);
        if (signal.aborted) reject(new Stopped());
        else resolve(keep && spoke ? new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" }) : null);
      };
      if (recorder.state !== "inactive") recorder.stop();
      else recorder.onstop?.(new Event("stop"));
    };

    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.start(250);

    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const s of samples) sum += s * s;
      const rms = Math.sqrt(sum / samples.length);
      const now = performance.now();
      // The first moments calibrate the room's noise floor.
      if (now - started < 300) noise = Math.max(noise, rms);
      const threshold = Math.max(0.02, noise * 2.5);
      onLevel(Math.min(1, rms / (threshold * 3)));
      if (rms > threshold) {
        spoke = true;
        lastVoice = now;
      }
      if (spoke && now - lastVoice > END_SILENCE_MS) finish(true);
      else if (!spoke && now - started > NO_SPEECH_MS) finish(false);
      else if (now - started > MAX_QUESTION_MS) finish(true);
    }, 50);

    signal.addEventListener("abort", () => finish(false), { once: true });
  });
}

function play(el: HTMLAudioElement, audio: Blob, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(audio);
    const cleanup = () => {
      el.onended = null;
      el.onerror = null;
      URL.revokeObjectURL(url);
    };
    el.onended = () => {
      cleanup();
      resolve();
    };
    el.onerror = () => {
      cleanup();
      reject(new Error("Не удалось воспроизвести ответ"));
    };
    signal.addEventListener(
      "abort",
      () => {
        el.pause();
        cleanup();
        reject(new Stopped());
      },
      { once: true },
    );
    el.src = url;
    el.play().catch((e) => {
      cleanup();
      reject(e);
    });
  });
}

/** A hands-free conversation: listen → transcribe → ask → read the reply
 * aloud → listen again, until the owner stops it or stays silent. */
export function useVoiceConversation({
  transcribe,
  ask,
  speak,
  onError,
}: {
  transcribe: (audio: Blob, signal: AbortSignal) => Promise<string>;
  /** Sends the question; resolves to the reply text, or null if there is none to read. */
  ask: (question: string) => Promise<string | null>;
  speak: (text: string, signal: AbortSignal) => Promise<Blob>;
  onError: (message: string) => void;
}) {
  const [phase, setPhase] = useState<VoicePhase>("off");
  const [level, setLevel] = useState(0);
  const control = useRef<AbortController | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const handlers = useRef({ transcribe, ask, speak, onError });
  handlers.current = { transcribe, ask, speak, onError };

  const stop = useCallback(() => {
    control.current?.abort();
    control.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setLevel(0);
    setPhase("off");
  }, []);

  const start = useCallback(async () => {
    if (control.current) return;
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      handlers.current.onError("Этот браузер не умеет записывать голос.");
      return;
    }
    const ctl = new AbortController();
    control.current = ctl;
    // Created inside the tap so phones let it play later replies.
    player.current ??= new Audio();
    player.current.play().catch(() => undefined);
    player.current.pause();
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      for (;;) {
        setPhase("listening");
        const recording = await recordQuestion(stream.current, ctl.signal, setLevel);
        if (!recording) break; // silence: the conversation is over
        setPhase("transcribing");
        const question = (await handlers.current.transcribe(recording, ctl.signal)).trim();
        if (!question) continue;
        setPhase("thinking");
        const reply = await handlers.current.ask(question);
        if (ctl.signal.aborted) throw new Stopped();
        if (!reply) break;
        setPhase("speaking");
        await play(player.current, await handlers.current.speak(reply, ctl.signal), ctl.signal);
      }
    } catch (error) {
      if (!(error instanceof Stopped) && !ctl.signal.aborted) {
        const denied = error instanceof DOMException && error.name === "NotAllowedError";
        handlers.current.onError(
          denied
            ? "Нет доступа к микрофону. Разрешите его в настройках браузера."
            : error instanceof Error && error.message
              ? error.message
              : "Голосовой режим прервался.",
        );
      }
    } finally {
      if (control.current === ctl) stop();
    }
  }, [stop]);

  useEffect(() => stop, [stop]);

  return { phase, level, start, stop };
}
