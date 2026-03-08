import { NextRequest, NextResponse } from 'next/server';
import JSZip from 'jszip';
import { parseString } from 'xml2js';
import { promisify } from 'util';
import sharp from 'sharp';

const parseXml = promisify(parseString);

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      );
    }

    const buffer = await file.arrayBuffer();
    const zip = new JSZip();
    const contents = await zip.loadAsync(buffer);

    const slideImages: { [key: string]: string } = {};

    // Extract images from media folder
    const mediaFiles: { [key: string]: JSZip.JSZipObject } = {};
    for (const filename in contents.files) {
      if (filename.startsWith('ppt/media/') &&
          (filename.endsWith('.png') || filename.endsWith('.jpg') || filename.endsWith('.jpeg'))) {
        mediaFiles[filename] = contents.files[filename];
      }
    }

    // Process relationship files to map slides to images
    const relsFiles: string[] = [];
    for (const filename in contents.files) {
      if (filename.match(/ppt\/slides\/_rels\/slide\d+\.xml\.rels$/)) {
        relsFiles.push(filename);
      }
    }

    // Sort relationship files by slide number
    relsFiles.sort((a, b) => {
      const numA = parseInt(a.match(/slide(\d+)\.xml\.rels$/)?.[1] || '0');
      const numB = parseInt(b.match(/slide(\d+)\.xml\.rels$/)?.[1] || '0');
      return numA - numB;
    });

    // Extract images for each slide
    for (let i = 0; i < relsFiles.length; i++) {
      const slideNum = i + 1;
      const relsContent = await contents.files[relsFiles[i]].async('string');
      const relsData: any = await parseXml(relsContent);

      // Find image relationships
      if (relsData?.Relationships?.Relationship) {
        for (const rel of relsData.Relationships.Relationship) {
          const target = rel.$?.Target;
          if (target && target.includes('/media/')) {
            const mediaPath = `ppt/media/${target.split('/').pop()}`;
            if (mediaFiles[mediaPath]) {
              const imageBuffer = await mediaFiles[mediaPath].async('nodebuffer');
              const base64 = imageBuffer.toString('base64');
              const mimeType = mediaPath.endsWith('.png') ? 'image/png' : 'image/jpeg';
              slideImages[`slide-${slideNum}`] = `data:${mimeType};base64,${base64}`;
              break; // Use first image found for each slide
            }
          }
        }
      }
    }

    // If no images found, create placeholder images with slide content
    if (Object.keys(slideImages).length === 0) {
      // Get slide count
      const slideFiles = Object.keys(contents.files).filter(f =>
        f.match(/ppt\/slides\/slide\d+\.xml$/)
      ).length;

      for (let i = 1; i <= slideFiles; i++) {
        // Create a simple SVG placeholder
        const svg = `
          <svg width="1920" height="1080" xmlns="http://www.w3.org/2000/svg">
            <rect width="1920" height="1080" fill="#f0f0f0"/>
            <text x="960" y="500" font-family="Arial" font-size="120" text-anchor="middle" fill="#333">
              Slide ${i}
            </text>
            <text x="960" y="600" font-family="Arial" font-size="60" text-anchor="middle" fill="#666">
              Preview not available
            </text>
          </svg>
        `;

        const svgBuffer = Buffer.from(svg);
        const pngBuffer = await sharp(svgBuffer).png().toBuffer();
        slideImages[`slide-${i}`] = `data:image/png;base64,${pngBuffer.toString('base64')}`;
      }
    }

    return NextResponse.json({ images: slideImages });
  } catch (error) {
    console.error('Error converting slides:', error);
    return NextResponse.json(
      { error: 'Failed to convert slides to images' },
      { status: 500 }
    );
  }
}