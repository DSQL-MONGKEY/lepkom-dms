import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

interface UserAvatarProfileProps {
  className?: string;
  showInfo?: boolean;
  user: {
    name?: string | null;
    email?: string | null;
  } | null;
}

function initials(name: string | null | undefined) {
  if (!name) return 'LK';
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'LK'
  );
}

export function UserAvatarProfile({ className, showInfo = false, user }: UserAvatarProfileProps) {
  return (
    <div className='flex min-w-0 items-center gap-2'>
      <Avatar className={cn('size-8', className)}>
        <AvatarFallback className='bg-primary/10 text-primary rounded-lg text-xs font-semibold'>
          {initials(user?.name)}
        </AvatarFallback>
      </Avatar>

      {showInfo && (
        <div className='grid min-w-0 flex-1 text-left text-sm leading-tight'>
          <span className='truncate font-medium'>{user?.name || ''}</span>
          <span className='text-muted-foreground truncate text-xs'>{user?.email || ''}</span>
        </div>
      )}
    </div>
  );
}
