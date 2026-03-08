import { NextRequest, NextResponse } from 'next/server';
import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

const execAsync = promisify(exec);
import OpenAI from 'openai';

function getOpenAI() {
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}

// Find ffmpeg path
async function findFfmpeg(): Promise<string> {
  const paths = [
    '/usr/bin/ffmpeg',
    '/usr/local/Cellar/ffmpeg/8.0.1_4/bin/ffmpeg',
    '/usr/local/bin/ffmpeg',
    '/opt/homebrew/bin/ffmpeg',
    'ffmpeg',
  ];
  for (const p of paths) {
    try {
      await execAsync(`"${p}" -version`);
      return p;
    } catch { /* continue */ }
  }
  throw new Error('ffmpeg not found');
}

async function generateTTS(text: string, outputPath: string): Promise<void> {
  const response = await getOpenAI().audio.speech.create({
    model: 'tts-1',
    voice: 'nova',
    input: text.trim(),
  });

  const buffer = Buffer.from(await response.arrayBuffer());
  await fs.writeFile(outputPath, buffer);
}

export async function POST(request: NextRequest) {
  const jobId = uuidv4();
  const workDir = path.join('/tmp', `lecture-${jobId}`);
  const outputDir = path.join(process.cwd(), 'public', 'videos');

  try {
    const { presentation } = await request.json();

    if (!presentation?.slides) {
      return NextResponse.json({ error: 'No presentation data' }, { status: 400 });
    }

    const slidesWithoutScripts = presentation.slides.filter(
      (s: any) => !s.script || s.script.trim() === ''
    );
    if (slidesWithoutScripts.length > 0) {
      return NextResponse.json({
        error: `스크립트가 없는 슬라이드: ${slidesWithoutScripts.map((s: any) => s.slideNumber).join(', ')}`,
      }, { status: 400 });
    }

    // Setup directories
    await fs.mkdir(workDir, { recursive: true });
    await fs.mkdir(outputDir, { recursive: true });

    const ffmpegPath = await findFfmpeg();
    const slideData: { image: string; audio: string }[] = [];

    // Step 1: Save slide images and generate TTS audio
    for (let i = 0; i < presentation.slides.length; i++) {
      const slide = presentation.slides[i];
      const imgPath = path.join(workDir, `slide_${i}.png`);
      const audioPath = path.join(workDir, `slide_${i}.mp3`);

      // Save slide image
      if (slide.imageUrl && slide.imageUrl.startsWith('data:image')) {
        const base64Data = slide.imageUrl.replace(/^data:image\/\w+;base64,/, '');
        await fs.writeFile(imgPath, Buffer.from(base64Data, 'base64'));
      } else {
        // Create a simple placeholder image if no image
        const { createCanvas } = await import('canvas').catch(() => ({ createCanvas: null }));
        // Fallback: create a white image with text using ffmpeg
        await execAsync(
          `"${ffmpegPath}" -y -f lavfi -i "color=white:s=1920x1080:d=1" -frames:v 1 "${imgPath}"`,
        );
      }

      // Generate TTS audio
      console.log(`Generating TTS for slide ${i + 1}/${presentation.slides.length}...`);
      await generateTTS(slide.script, audioPath);

      // Rate limit - ElevenLabs has per-second limits
      if (i < presentation.slides.length - 1) {
        await new Promise(r => setTimeout(r, 500));
      }

      slideData.push({ image: imgPath, audio: audioPath });
    }

    // Step 2: Create merge config and run merge script
    const configPath = path.join(workDir, 'config.json');
    await fs.writeFile(configPath, JSON.stringify({
      slides: slideData,
      ffmpeg: ffmpegPath,
    }));

    const outputFile = path.join(outputDir, `${jobId}.mp4`);
    const scriptPath = path.join(process.cwd(), 'scripts', 'merge_video.py');

    console.log('Merging video...');
    const { stdout, stderr } = await execAsync(
      `python3 "${scriptPath}" "${configPath}" "${outputFile}"`,
      { maxBuffer: 10 * 1024 * 1024, timeout: 600000 }
    );

    if (stderr) {
      console.log('merge_video stderr:', stderr);
    }

    const result = JSON.parse(stdout);

    if (!result.success) {
      throw new Error(result.error || 'Video merge failed');
    }

    console.log(`Video created: ${result.duration}s, ${(result.fileSize / 1024 / 1024).toFixed(1)}MB`);

    return NextResponse.json({
      success: true,
      videoUrl: `/videos/${jobId}.mp4`,
      duration: result.duration,
      fileSize: result.fileSize,
      slideCount: result.slideCount,
    });

  } catch (error) {
    console.error('Video generation error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Video generation failed' },
      { status: 500 }
    );
  } finally {
    // Cleanup work directory
    try {
      await fs.rm(workDir, { recursive: true, force: true });
    } catch { /* ignore */ }
  }
}
