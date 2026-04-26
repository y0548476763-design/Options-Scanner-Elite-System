import { NextRequest, NextResponse } from 'next/server';
import { getSettings, saveSettings } from '@/lib/database';

export async function GET() {
  try {
    return NextResponse.json(getSettings());
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    saveSettings(body);
    return NextResponse.json({ ok: true, settings: getSettings() });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
