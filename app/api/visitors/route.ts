import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';

const DATA_FILE = path.join(process.cwd(), 'data', 'visitors.json');

interface VisitorData {
  [date: string]: { count: number; ips: string[] };
}

async function readData(): Promise<VisitorData> {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function writeData(data: VisitorData) {
  await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2));
}

function getToday(): string {
  return new Date().toISOString().split('T')[0];
}

// POST: Record a visit
export async function POST(request: NextRequest) {
  const ip = request.headers.get('x-forwarded-for')
    || request.headers.get('x-real-ip')
    || 'unknown';

  const today = getToday();
  const data = await readData();

  if (!data[today]) {
    data[today] = { count: 0, ips: [] };
  }

  // Count unique visitors by IP
  if (!data[today].ips.includes(ip)) {
    data[today].ips.push(ip);
    data[today].count++;
  }

  await writeData(data);

  const totalCount = Object.values(data).reduce((sum, d) => sum + d.count, 0);

  return NextResponse.json({
    today: data[today].count,
    total: totalCount,
    date: today,
  });
}

// GET: Get counts
export async function GET() {
  const today = getToday();
  const data = await readData();
  const totalCount = Object.values(data).reduce((sum, d) => sum + d.count, 0);

  return NextResponse.json({
    today: data[today]?.count || 0,
    total: totalCount,
    date: today,
  });
}
