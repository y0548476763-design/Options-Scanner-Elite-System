import { NextRequest, NextResponse } from 'next/server';
import { getSessions, insertSession, updateSession, deleteSession } from '@/lib/database';
import { RollSession } from '@/lib/types';

export async function GET() {
  try {
    const sessions = getSessions();
    return NextResponse.json({ sessions });
  } catch (error) {
    console.error('Failed to get sessions:', error);
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const data = await req.json();
    const sessionId = insertSession(data as Omit<RollSession, 'id'>);
    return NextResponse.json({ success: true, sessionId });
  } catch (error) {
    console.error('Failed to create session:', error);
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const data = await req.json();
    updateSession(data as RollSession);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to update session:', error);
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    // We expect ?id=123
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });
    
    deleteSession(parseInt(id, 10));
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete session:', error);
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}
