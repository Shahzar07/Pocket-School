'use client';

import { useTranslation } from 'react-i18next';
import { AlertTriangle } from 'lucide-react';

export function VideoEmbed({ url }: { url: string }) {
  const { t } = useTranslation();
  const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/);
  const vimeo = url.match(/vimeo\.com\/(\d+)/);
  const src = yt ? `https://www.youtube.com/embed/${yt[1]}` : vimeo ? `https://player.vimeo.com/video/${vimeo[1]}` : null;
  if (src) {
    return <iframe src={src} className="w-full aspect-video rounded-xl border border-border" allowFullScreen title={t('launch.embedded', "Embedded video")} />;
  }
  if (/\.(mp4|webm|ogg)(\?|$)/i.test(url)) {
    return <video src={url} controls className="w-full aspect-video rounded-xl bg-black" />;
  }
  return <p className="text-xs text-[var(--ps-cyan-text)] flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" /> {t('launch.invalidVideo', "Unrecognised video URL — use YouTube, Vimeo or a direct MP4 link.")}</p>;
}
