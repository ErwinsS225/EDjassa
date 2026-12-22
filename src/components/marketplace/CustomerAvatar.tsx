import { useEffect, useState } from 'react';

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function CustomerAvatar({
  fullName,
  avatarDataUrl,
  size = 'md',
}: {
  fullName: string;
  avatarDataUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [avatarDataUrl]);

  const dims =
    size === 'xs'
      ? 'w-6 h-6 text-[10px]'
      : size === 'sm'
        ? 'w-8 h-8 text-xs'
        : size === 'lg'
          ? 'w-16 h-16 text-lg'
          : 'w-12 h-12 text-sm';

  if (avatarDataUrl && !imgError) {
    return (
      <img
        src={avatarDataUrl}
        alt={`Avatar de ${fullName}`}
        onError={() => setImgError(true)}
        className={`${dims} rounded-full object-cover border border-slate-200 dark:border-neutral-700 bg-slate-100 dark:bg-neutral-800 shrink-0`}
      />
    );
  }

  return (
    <span
      className={`${dims} rounded-full bg-slate-900 dark:bg-teal-700 text-white font-semibold inline-flex items-center justify-center shrink-0 select-none`}
      aria-hidden="true"
    >
      {getInitials(fullName)}
    </span>
  );
}
