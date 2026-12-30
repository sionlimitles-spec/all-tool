import { Icon } from './Icon';
import { fmtCount, fmtDuration } from '@/lib/format';

export default function VideoSummary({
  video,
}: {
  video: { cover: string; title: string; author: { unique_id: string }; stats: { plays: number; likes: number }; duration: number };
}) {
  return (
    <article className="vcard">
      {video.cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="vcard__cover" src={video.cover} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" />
      ) : (
        <span className="vcard__cover" />
      )}
      <div className="vcard__body">
        <span className="vcard__who">@{video.author.unique_id || 'video'}</span>
        <span className="vcard__title">{video.title || 'Tanpa judul'}</span>
        <span className="vcard__stats">
          <span>
            <Icon name="heart" size={12} /> {fmtCount(video.stats.likes)}
          </span>
          <span>
            <Icon name="play" size={12} /> {fmtCount(video.stats.plays)}
          </span>
          {video.duration ? (
            <span>
              <Icon name="clock" size={12} /> {fmtDuration(video.duration)}
            </span>
          ) : null}
        </span>
      </div>
    </article>
  );
}
