import type { Metadata } from 'next';
import { Assistant } from 'next/font/google';
import './globals.css';

const assistant = Assistant({
  subsets: ['hebrew', 'latin'],
  weight: ['300', '400', '500', '600', '700', '800'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'מנוע אופטימיזציה לגלגול ליפסים | LEAPS Roll Optimizer',
  description:
    'מערכת חכמה לזיהוי הזדמנויות אופטימליות לגלגול אופציות ליפסים בסגנון PMCC. ' +
    'מבוסס על Yahoo Finance — עלות ליום, IV, תטא ושיקולי דלתא.',
  keywords: ['LEAPS', 'PMCC', 'options', 'roll optimizer', 'ליפסים', 'אופציות'],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl">
      <body className={assistant.className}>{children}</body>
    </html>
  );
}
