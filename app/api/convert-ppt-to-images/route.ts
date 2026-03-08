import { NextRequest, NextResponse } from 'next/server';
import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

const execAsync = promisify(exec);

export async function POST(request: NextRequest) {
  const tempDir = path.join('/tmp', `ppt-${uuidv4()}`);

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    // Create temp directory
    await fs.mkdir(tempDir, { recursive: true });

    // Save uploaded file
    const buffer = Buffer.from(await file.arrayBuffer());
    const inputPath = path.join(tempDir, 'input.pptx');
    await fs.writeFile(inputPath, buffer);

    // Use Python script for conversion (python-pptx + Pillow)
    const scriptPath = path.join(process.cwd(), 'scripts', 'pptx_to_images.py');
    const outputDir = path.join(tempDir, 'images');

    console.log('Converting PPTX to images using Python script...');

    const { stdout, stderr } = await execAsync(
      `python3 "${scriptPath}" "${inputPath}" "${outputDir}"`,
      { maxBuffer: 50 * 1024 * 1024, timeout: 120000 }
    );

    if (stderr) {
      console.warn('Python script stderr:', stderr);
    }

    const result = JSON.parse(stdout);

    if (result.error) {
      console.error('Python conversion error:', result.error);
      return NextResponse.json({
        images: {},
        error: result.error,
      });
    }

    console.log(`Successfully converted ${result.slideCount} slides`);

    return NextResponse.json({
      images: result.images,
      slideCount: result.slideCount,
      method: result.method,
    });

  } catch (error) {
    console.error('Error converting PPT to images:', error);
    return NextResponse.json(
      {
        error: 'Failed to convert PPT to images',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  } finally {
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch (cleanupError) {
      console.error('Error cleaning up temp directory:', cleanupError);
    }
  }
}
