import { NextRequest, NextResponse } from 'next/server';
import { parseRealPPTX } from '@/lib/ppt-parser-real';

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

    // Parse the actual PPT file
    const { slides, images } = await parseRealPPTX(buffer);

    // Convert images Map to object for JSON serialization
    const imagesObject = Object.fromEntries(images);

    return NextResponse.json({
      slides,
      images: imagesObject,
    });
  } catch (error) {
    console.error('Error parsing PPT:', error);
    return NextResponse.json(
      { error: 'Failed to parse PPT file' },
      { status: 500 }
    );
  }
}