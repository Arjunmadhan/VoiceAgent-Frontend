import type { Requester } from "./client";

const MAX_RECORDING_MS = 25000;

export async function recordDictation(signal: AbortSignal) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    throw new Error("Use a browser that supports microphone recording on HTTPS or localhost.");
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
  });
  const release = () => stream.getTracks().forEach(track => track.stop());
  try {
    signal.throwIfAborted();
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    let timer: number | undefined;
    const stop = () => {
      if (recorder.state === "recording") recorder.stop();
    };
    const cleanup = () => {
      window.clearTimeout(timer);
      signal.removeEventListener("abort", stop);
      release();
    };

    const audio = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = event => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onstop = () => {
        cleanup();
        if (signal.aborted) reject(signal.reason);
        else resolve(new Blob(chunks, { type: recorder.mimeType }));
      };
      recorder.onerror = () => {
        cleanup();
        reject(new Error("The recording was interrupted. Try the microphone again."));
      };
    });

    try {
      recorder.start();
      signal.addEventListener("abort", stop, { once: true });
      timer = window.setTimeout(stop, MAX_RECORDING_MS);
    } catch (error) {
      cleanup();
      throw error;
    }
    return { audio, stop };
  } catch (error) {
    release();
    throw error;
  }
}

export async function transcribeDictation(api: Requester, recording: Blob, signal: AbortSignal) {
  signal.throwIfAborted();
  if (!recording.size) throw new Error("No audio was recorded. Try the microphone again.");
  const wav = await toWav(recording);
  signal.throwIfAborted();
  const form = new FormData();
  form.append("audio", wav, "dictation.wav");
  const result = await api<{ text: string }>("/voice/transcribe", form, "POST", signal);
  return result.text;
}

async function toWav(blob: Blob) {
  const context = new AudioContext({ sampleRate: 16000 });
  try {
    const audio = await context.decodeAudioData(await blob.arrayBuffer());
    const samples = audio.getChannelData(0);
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    function text(offset: number, value: string) {
      Array.from(value).forEach((letter, index) => view.setUint8(offset + index, letter.charCodeAt(0)));
    }
    text(0, "RIFF"); view.setUint32(4, buffer.byteLength - 8, true); text(8, "WAVE");
    text(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
    view.setUint16(22, 1, true); view.setUint32(24, 16000, true); view.setUint32(28, 32000, true);
    view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    text(36, "data"); view.setUint32(40, samples.length * 2, true);
    samples.forEach((sample, index) => view.setInt16(44 + index * 2, Math.max(-1, Math.min(1, sample)) * 32767, true));
    return new Blob([buffer], { type: "audio/wav" });
  } finally {
    await context.close();
  }
}
