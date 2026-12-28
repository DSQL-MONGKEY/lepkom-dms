/* oxlint-disable jsx-a11y/control-has-associated-label -- Base UI render-prop triggers false positives; controls have visible text or aria-label */
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Icons } from '@/components/icons';
import { previewStatusLabels, previewStatusTone } from '@/lib/labels';
import { formatBytes } from '@/lib/utils';

type FileLinksProps = {
  file: {
    id: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    previewStatus: string;
    previewError?: string | null;
  };
  allowDownload?: boolean;
  publicToken?: string;
};

export function FileLinks({ file, allowDownload = true, publicToken }: FileLinksProps) {
  const isPdf = file.mimeType === 'application/pdf';
  const previewReady = isPdf || file.previewStatus === 'READY';
  const previewPending = file.previewStatus === 'PENDING' || file.previewStatus === 'PROCESSING';
  const previewFailed = file.previewStatus === 'FAILED';

  const previewHref = publicToken
    ? `/api/public/share/${publicToken}/preview`
    : `/api/files/${file.id}/preview`;
  const downloadHref = publicToken
    ? `/api/public/share/${publicToken}/download`
    : `/api/files/${file.id}/download`;

  return (
    <div className='space-y-2'>
      <div className='flex flex-wrap items-center gap-2'>
        <div className='bg-muted flex size-8 shrink-0 items-center justify-center rounded-lg'>
          {isPdf ? (
            <Icons.fileTypePdf className='size-4' />
          ) : (
            <Icons.fileTypeDoc className='size-4' />
          )}
        </div>
        <div className='min-w-0 flex-1'>
          <p className='truncate text-sm font-medium'>{file.filename}</p>
          <p className='text-muted-foreground text-xs'>
            {formatBytes(file.sizeBytes)} · {isPdf ? 'PDF' : 'Dokumen Word'}
          </p>
        </div>
        <div className='flex flex-wrap gap-2'>
          {previewReady && (
            <Button
              variant='secondary'
              size='sm'
              render={<a href={previewHref} target='_blank' rel='noreferrer' />}
            >
              <Icons.page className='size-4' />
              Lihat PDF
            </Button>
          )}
          {allowDownload && (
            <Button variant='outline' size='sm' render={<a href={downloadHref} />}>
              <Icons.upload className='size-4 rotate-180' />
              Unduh
            </Button>
          )}
        </div>
      </div>
      {!isPdf && (
        <div className='flex flex-wrap items-center gap-2 text-xs'>
          <span className='text-muted-foreground'>Preview PDF:</span>
          <Badge variant={previewStatusTone(file.previewStatus)}>
            {previewStatusLabels[file.previewStatus] ?? file.previewStatus}
          </Badge>
          {previewFailed && file.previewError && (
            <span className='text-destructive line-clamp-2'>{file.previewError}</span>
          )}
          {previewPending && (
            <span className='text-muted-foreground'>Worker akan memproses otomatis.</span>
          )}
        </div>
      )}
    </div>
  );
}
