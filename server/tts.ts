import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const CACHE_LIMIT = 40;
const cache = new Map<string, Buffer>();

function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function pickEdgeVoice(voiceName: string): string {
  const name = voiceName || '';
  if (/en[-_]GB|british|united kingdom|\buk\b|sonia|libby|ryan/i.test(name)) {
    return 'en-GB-SoniaNeural';
  }
  if (/male|guy|davis|andrew|brian|christopher|eric|roger|steffan/i.test(name)) {
    return 'en-US-GuyNeural';
  }
  return 'en-US-AriaNeural';
}

export async function synthesizeSpeech(text: string, voiceName = ''): Promise<Buffer> {
  const clean = text.replace(/\s+/g, ' ').trim();
  const voice = pickEdgeVoice(voiceName);
  const key = `${voice}\u0000${clean}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const tts = new MsEdgeTTS({
    connectionTimeoutMs: 12000,
    synthesisTimeoutMs: 30000,
  });

  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = await tts.toStream(escapeXml(clean));

    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('语音合成超时。')), 35000);
      const finish = (err?: unknown) => {
        clearTimeout(timer);
        if (err) reject(err);
        else resolve();
      };
      audioStream.on('data', (chunk: Buffer | Uint8Array) => chunks.push(Buffer.from(chunk)));
      audioStream.once('end', () => finish());
      audioStream.once('close', () => finish());
      audioStream.once('error', (err: unknown) => finish(err));
    });

    const audio = Buffer.concat(chunks);
    if (!audio.length) throw new Error('语音合成没有返回音频。');

    if (cache.size >= CACHE_LIMIT) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(key, audio);
    return audio;
  } finally {
    try {
      tts.close();
    } catch {
      // ignore cleanup errors
    }
  }
}
