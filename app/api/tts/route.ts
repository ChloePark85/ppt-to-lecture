import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';

function getOpenAI() {
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}

const OPENAI_VOICES = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer'] as const;

export async function POST(request: NextRequest) {
  try {
    const { text, voice, elevenlabsApiKey, elevenlabsVoiceId } = await request.json();

    if (!text || text.trim() === '') {
      return NextResponse.json({ error: 'No text provided' }, { status: 400 });
    }

    // Use ElevenLabs if API key provided
    if (elevenlabsApiKey) {
      const voiceId = elevenlabsVoiceId || 'pFZP5JQG7iQjIQuC4Bku';
      const response = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'xi-api-key': elevenlabsApiKey,
          },
          body: JSON.stringify({
            text: text.trim(),
            model_id: 'eleven_multilingual_v2',
            voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.3 },
          }),
        }
      );

      if (!response.ok) {
        const err = await response.text();
        return NextResponse.json(
          { error: `ElevenLabs error: ${response.status} - ${err}` },
          { status: response.status }
        );
      }

      const audioBuffer = await response.arrayBuffer();
      return new NextResponse(audioBuffer, {
        headers: { 'Content-Type': 'audio/mpeg' },
      });
    }

    // Default: OpenAI TTS
    const selectedVoice = OPENAI_VOICES.includes(voice) ? voice : 'nova';
    const response = await getOpenAI().audio.speech.create({
      model: 'tts-1',
      voice: selectedVoice,
      input: text.trim(),
    });

    const audioBuffer = await response.arrayBuffer();
    return new NextResponse(audioBuffer, {
      headers: { 'Content-Type': 'audio/mpeg' },
    });

  } catch (error) {
    console.error('TTS error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'TTS generation failed' },
      { status: 500 }
    );
  }
}

// GET: List available voices (with optional ElevenLabs)
export async function GET(request: NextRequest) {
  const elevenlabsKey = request.nextUrl.searchParams.get('elevenlabsApiKey');

  const openaiVoices = OPENAI_VOICES.map(v => ({
    id: v, name: `OpenAI - ${v}`, provider: 'openai',
  }));

  if (elevenlabsKey) {
    try {
      const response = await fetch('https://api.elevenlabs.io/v1/voices', {
        headers: { 'xi-api-key': elevenlabsKey },
      });
      if (response.ok) {
        const data = await response.json();
        const elVoices = data.voices.map((v: any) => ({
          id: v.voice_id,
          name: `ElevenLabs - ${v.name}`,
          provider: 'elevenlabs',
          previewUrl: v.preview_url,
        }));
        return NextResponse.json({ voices: [...elVoices, ...openaiVoices] });
      }
    } catch { /* fall through */ }
  }

  return NextResponse.json({ voices: openaiVoices });
}
