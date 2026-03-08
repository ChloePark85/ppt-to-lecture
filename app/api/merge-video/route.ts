import { NextRequest, NextResponse } from 'next/server';
import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

const execAsync = promisify(exec);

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

export async function POST(request: NextRequest) {
  const jobId = uuidv4();
  const workDir = path.join('/tmp', `merge-${jobId}`);
  const outputDir = path.join(process.cwd(), 'public', 'videos');

  try {
    const formData = await request.formData();
    const slideCount = parseInt(formData.get('slideCount') as string);

    if (!slideCount || slideCount < 1) {
      return NextResponse.json({ error: 'No slides provided' }, { status: 400 });
    }

    await fs.mkdir(workDir, { recursive: true });
    await fs.mkdir(outputDir, { recursive: true });

    const ffmpegPath = await findFfmpeg();
    const slideData: { image: string; audio: string }[] = [];

    // Save all uploaded files
    for (let i = 0; i < slideCount; i++) {
      const image = formData.get(`image_${i}`) as File;
      const audio = formData.get(`audio_${i}`) as File;

      if (!image || !audio) {
        throw new Error(`Missing image or audio for slide ${i + 1}`);
      }

      const imgPath = path.join(workDir, `slide_${i}.png`);
      const audioPath = path.join(workDir, `slide_${i}.mp3`);

      await fs.writeFile(imgPath, Buffer.from(await image.arrayBuffer()));
      await fs.writeFile(audioPath, Buffer.from(await audio.arrayBuffer()));

      slideData.push({ image: imgPath, audio: audioPath });
    }

    // Run merge script
    const configPath = path.join(workDir, 'config.json');
    await fs.writeFile(configPath, JSON.stringify({
      slides: slideData,
      ffmpeg: ffmpegPath,
    }));

    const outputFile = path.join(outputDir, `${jobId}.mp4`);
    const scriptPath = path.join(process.cwd(), 'scripts', 'merge_video.py');

    const { stdout, stderr } = await execAsync(
      `python3 "${scriptPath}" "${configPath}" "${outputFile}"`,
      { maxBuffer: 10 * 1024 * 1024, timeout: 600000 }
    );

    if (stderr) console.log('merge stderr:', stderr);

    const result = JSON.parse(stdout);

    if (!result.success) {
      throw new Error(result.error || 'Video merge failed');
    }

    return NextResponse.json({
      success: true,
      videoUrl: `/videos/${jobId}.mp4`,
      duration: result.duration,
      fileSize: result.fileSize,
      slideCount: result.slideCount,
    });

  } catch (error) {
    console.error('Merge error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Merge failed' },
      { status: 500 }
    );
  } finally {
    try {
      await fs.rm(workDir, { recursive: true, force: true });
    } catch { /* ignore */ }
  }
}
