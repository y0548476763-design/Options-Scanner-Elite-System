import { NextRequest, NextResponse } from 'next/server';
import { getSettings } from '@/lib/database';
import https from 'https';

export async function POST(req: NextRequest) {
  try {
    const settings = getSettings();
    const { telegramBotToken, telegramChatId } = settings;
    const token = telegramBotToken?.trim();
    const chatId = telegramChatId?.trim();

    if (!token || !chatId) {
      return NextResponse.json({ 
        success: false, 
        error: 'Telegram לא מוגדר (חסר Token או Chat ID בהגדרות)' 
      });
    }

    const message = "🧪 *בדיקת מערכת אופטימיזציית PMCC*\n\nהודעה זו נשלחה מהדשבורד כדי לוודא שחיבור הטלגרם תקין (Bypassing SSL chain error).";
    
    const payload = JSON.stringify({
      chat_id: chatId,
      text: message,
      parse_mode: 'Markdown',
    });

    const options = {
      hostname: 'api.telegram.org',
      port: 443,
      path: `/bot${token}/sendMessage`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
      },
      // This is the fix for the user's issue:
      rejectUnauthorized: false 
    };

    const result = await new Promise((resolve, reject) => {
      const req = https.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => data += chunk);
        res.on('end', () => resolve(JSON.parse(data)));
      });

      req.on('error', (err) => reject(err));
      req.write(payload);
      req.end();
    });

    const json: any = result;
    if (json.ok) {
      return NextResponse.json({ success: true });
    } else {
      return NextResponse.json({ success: false, error: json.description });
    }
  } catch (err: any) {
    console.error('[POST /api/settings/test] Error:', err);
    return NextResponse.json({ 
      success: false, 
      error: `שגיאת תקשורת: ${err.message}`
    });
  }
}
