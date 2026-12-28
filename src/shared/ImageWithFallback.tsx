import { useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { isSafeHttpUrl } from './commerce';

interface Props {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function ImageWithFallback({ src, alt, className = '', fallbackLabel }: Props) {
  const [failed, setFailed] = useState(false);
  const valid = Boolean(src && isSafeHttpUrl(src) && !failed);

  if (!valid) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F7E8EE] via-[#FBF8F8] to-[#EFE7E9] text-[#8E7780] p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <ImageIcon className="w-6 h-6 mb-2 opacity-60" strokeWidth={1.5} />
        {fallbackLabel && (
          <span className="text-xs font-medium leading-snug max-w-[160px] truncate">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src!}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
