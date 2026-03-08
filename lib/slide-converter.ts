import JSZip from 'jszip';

export async function extractSlideImagesFromPPTX(buffer: ArrayBuffer): Promise<Map<string, string>> {
  const slideImages = new Map<string, string>();

  try {
    // First, try to convert using the server API (LibreOffice or ConvertAPI)
    const formData = new FormData();
    const file = new File([buffer], 'presentation.pptx', { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
    formData.append('file', file);

    try {
      const response = await fetch('/api/convert-ppt-to-images', {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        if (data.images && Object.keys(data.images).length > 0) {
          console.log(`Successfully converted ${Object.keys(data.images).length} slides using ${data.method || 'server'}`);
          // Convert object to Map
          for (const [key, value] of Object.entries(data.images)) {
            slideImages.set(key.replace('_', '-'), value as string);
          }
          return slideImages;
        }
      }
    } catch (error) {
      console.error('Error calling conversion API:', error);
    }

    // Fallback: Extract embedded images or create previews from PPTX
    console.log('Using fallback method for slide images');
    const zip = new JSZip();
    const contents = await zip.loadAsync(buffer);

    // Extract embedded images from PPTX
    const mediaFiles: { [key: string]: JSZip.JSZipObject } = {};
    const imageFiles: string[] = [];

    // Find all image files in the media folder
    for (const filename in contents.files) {
      if (filename.startsWith('ppt/media/') &&
          (filename.endsWith('.png') ||
           filename.endsWith('.jpg') ||
           filename.endsWith('.jpeg') ||
           filename.endsWith('.gif') ||
           filename.endsWith('.emf') ||
           filename.endsWith('.wmf'))) {
        mediaFiles[filename] = contents.files[filename];
        imageFiles.push(filename);
      }
    }

    // Get slide relationships to find which images belong to which slides
    const slideRels: { [slideNum: number]: string[] } = {};

    for (const filename in contents.files) {
      if (filename.match(/ppt\/slides\/_rels\/slide(\d+)\.xml\.rels$/)) {
        const slideNum = parseInt(filename.match(/slide(\d+)\.xml\.rels$/)?.[1] || '0');
        const relsContent = await contents.files[filename].async('string');

        // Parse relationships to find image references
        const imageRefs: string[] = [];
        const imageMatches = relsContent.matchAll(/Target="\.\.\/media\/([^"]+)"/g);

        for (const match of imageMatches) {
          if (match[1]) {
            imageRefs.push(`ppt/media/${match[1]}`);
          }
        }

        slideRels[slideNum] = imageRefs;
      }
    }

    // Process slides and extract their content as canvas
    const slideFiles: string[] = [];
    for (const filename in contents.files) {
      if (filename.match(/ppt\/slides\/slide\d+\.xml$/)) {
        slideFiles.push(filename);
      }
    }

    slideFiles.sort((a, b) => {
      const numA = parseInt(a.match(/slide(\d+)\.xml$/)?.[1] || '0');
      const numB = parseInt(b.match(/slide(\d+)\.xml$/)?.[1] || '0');
      return numA - numB;
    });

    // For each slide, try to extract or create an image
    for (let i = 0; i < slideFiles.length; i++) {
      const slideNum = i + 1;
      const slideId = `slide-${slideNum}`;

      // Check if this slide has associated images
      if (slideRels[slideNum] && slideRels[slideNum].length > 0) {
        // Use the first image found for this slide
        const imagePath = slideRels[slideNum][0];
        if (mediaFiles[imagePath]) {
          const imageBuffer = await mediaFiles[imagePath].async('nodebuffer');
          const base64 = imageBuffer.toString('base64');
          const mimeType = imagePath.endsWith('.png') ? 'image/png' : 'image/jpeg';
          slideImages.set(slideId, `data:${mimeType};base64,${base64}`);
          continue;
        }
      }

      // If no image found, extract slide content and create a preview
      const slideContent = await contents.files[slideFiles[i]].async('string');
      const preview = await createSlidePreview(slideContent, slideNum);
      slideImages.set(slideId, preview);
    }

  } catch (error) {
    console.error('Error extracting slide images:', error);
  }

  return slideImages;
}

async function createSlidePreview(slideXml: string, slideNum: number): Promise<string> {
  // Extract text content from slide XML
  const texts: string[] = [];
  const textMatches = slideXml.matchAll(/<a:t[^>]*>([^<]+)<\/a:t>/g);

  for (const match of textMatches) {
    if (match[1]) {
      texts.push(match[1]);
    }
  }

  const title = texts[0] || `Slide ${slideNum}`;
  const content = texts.slice(1, 4).join('\\n'); // First few lines of content

  // Create an enhanced SVG preview
  const svg = `
    <svg width="1280" height="720" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="grad${slideNum}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#f8f9fa;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#e9ecef;stop-opacity:1" />
        </linearGradient>
      </defs>

      <!-- Background -->
      <rect width="1280" height="720" fill="url(#grad${slideNum})"/>

      <!-- Border -->
      <rect x="2" y="2" width="1276" height="716" fill="none" stroke="#dee2e6" stroke-width="2"/>

      <!-- Header area -->
      <rect x="0" y="0" width="1280" height="120" fill="#495057" opacity="0.05"/>

      <!-- Slide number -->
      <circle cx="100" cy="60" r="35" fill="#007bff" opacity="0.1"/>
      <text x="100" y="75" font-family="Arial, sans-serif" font-size="36" font-weight="bold" text-anchor="middle" fill="#007bff">
        ${slideNum}
      </text>

      <!-- Title -->
      <text x="180" y="75" font-family="Arial, sans-serif" font-size="42" font-weight="600" fill="#212529">
        ${escapeXml(title.substring(0, 50))}
      </text>

      <!-- Content area -->
      <text x="640" y="380" font-family="Arial, sans-serif" font-size="24" text-anchor="middle" fill="#495057">
        ${escapeXml(content.substring(0, 100))}
      </text>

      <!-- Footer -->
      <text x="640" y="680" font-family="Arial, sans-serif" font-size="16" text-anchor="middle" fill="#6c757d">
        Slide ${slideNum}
      </text>
    </svg>
  `;

  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}