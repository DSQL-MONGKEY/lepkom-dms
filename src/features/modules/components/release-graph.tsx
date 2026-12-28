'use client';
/* oxlint-disable jsx-a11y/control-has-associated-label -- Base UI render-prop triggers false positives; controls have visible text or aria-label */

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icons } from '@/components/icons';
import { formatDate } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { layoutReleaseGraph, type ReleaseGraphNodeKind } from '../lib/release-graph';
import { ActivateVersionButton } from './module-actions';

export type ReleaseGraphVersion = {
  id: string;
  versionNo: number;
  year: number;
  changeSummary: string;
  source: 'WORKSPACE' | 'IMPORT';
  isActive: boolean;
  basedOnVersionId: string | null;
  originWorkspaceId: string | null;
  publishedAt: string;
  publishedByName: string;
};

export type ReleaseGraphWorkspace = {
  id: string;
  sequenceNo: number;
  title: string;
  scope: string;
  targetYear: number;
  status: 'OPEN' | 'PUBLISHED' | 'CANCELLED';
  basedOnVersionId: string;
  createdAt: string;
  requiredTotal: number;
  requiredApproved: number;
  candidateReady: boolean;
  baseStillActive: boolean;
  mergeReady: boolean;
};

type ReleaseGraphProps = {
  moduleId: string;
  versions: ReleaseGraphVersion[];
  workspaces: ReleaseGraphWorkspace[];
  canActivate: boolean;
};

const ROW_HEIGHT = 156;
const LANE_STEP = 22;
const LANE_START = 24;
const LANE_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--primary)'
];

type Row =
  | { type: 'version'; nodeId: string; version: ReleaseGraphVersion }
  | { type: 'mr'; nodeId: string; workspace: ReleaseGraphWorkspace };

function laneColor(lane: number) {
  return LANE_COLORS[lane % LANE_COLORS.length];
}

function nodeX(lane: number) {
  return LANE_START + lane * LANE_STEP;
}

function nodeY(row: number) {
  return row * ROW_HEIGHT + ROW_HEIGHT / 2;
}

export function ReleaseGraph({ moduleId, versions, workspaces, canActivate }: ReleaseGraphProps) {
  const [showCancelled, setShowCancelled] = useState(false);
  const cancelledCount = workspaces.filter((workspace) => workspace.status === 'CANCELLED').length;

  const rows = useMemo<Row[]>(() => {
    const versionOrder = new Map(versions.map((version, index) => [version.id, index]));
    const sortedWorkspaces = [...workspaces].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const openMrs = sortedWorkspaces.filter((workspace) => workspace.status === 'OPEN');
    const cancelledMrs = showCancelled
      ? sortedWorkspaces.filter((workspace) => workspace.status === 'CANCELLED')
      : [];

    const mrRows: Row[] = [...openMrs, ...cancelledMrs].map((workspace) => ({
      type: 'mr',
      nodeId: `workspace:${workspace.id}`,
      workspace
    }));

    const versionRows: Row[] = [...versions]
      .sort((a, b) => {
        const byVersion = b.versionNo - a.versionNo;
        if (byVersion !== 0) return byVersion;
        return (versionOrder.get(a.id) ?? 0) - (versionOrder.get(b.id) ?? 0);
      })
      .map((version) => ({
        type: 'version',
        nodeId: `version:${version.id}`,
        version
      }));

    return [...mrRows, ...versionRows];
  }, [showCancelled, versions, workspaces]);

  const layout = useMemo(
    () =>
      layoutReleaseGraph(
        rows.map((row) => ({
          id: row.nodeId,
          kind: (row.type === 'version'
            ? 'version'
            : row.workspace.status === 'OPEN'
              ? 'mr-open'
              : 'mr-cancelled') as ReleaseGraphNodeKind,
          parentId:
            row.type === 'version'
              ? row.version.basedOnVersionId
                ? `version:${row.version.basedOnVersionId}`
                : null
              : `version:${row.workspace.basedOnVersionId}`
        }))
      ),
    [rows]
  );

  const laidOutById = useMemo(
    () => new Map(layout.nodes.map((node) => [node.id, node])),
    [layout.nodes]
  );
  const versionsById = useMemo(
    () => new Map(versions.map((version) => [version.id, version])),
    [versions]
  );
  const workspacesById = useMemo(
    () => new Map(workspaces.map((workspace) => [workspace.id, workspace])),
    [workspaces]
  );
  const gutter = LANE_START + Math.max(0, layout.laneCount - 1) * LANE_STEP + LANE_START;
  const svgHeight = rows.length * ROW_HEIGHT;

  return (
    <div className='bg-card overflow-hidden rounded-2xl border'>
      <div className='flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between'>
        <div className='text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs'>
          <span className='text-foreground inline-flex items-center gap-1.5 font-medium'>
            <Icons.gitBranch className='size-3.5' />
            Grafik rilis
          </span>
          <span className='inline-flex items-center gap-1.5'>
            <span className='bg-primary inline-block size-2 rounded-full' />
            Versi terbit
          </span>
          <span className='inline-flex items-center gap-1.5'>
            <span className='border-primary inline-block size-2 rounded-full border-2' />
            MR terbuka
          </span>
          <span className='inline-flex items-center gap-1.5'>
            <Icons.gitMerge className='size-3.5' />
            Digabung
          </span>
        </div>
        {cancelledCount > 0 && (
          <Button
            type='button'
            variant='ghost'
            size='xs'
            onClick={() => setShowCancelled((value) => !value)}
            aria-pressed={showCancelled}
          >
            <Icons.gitPullRequest className='size-3.5' />
            {showCancelled ? 'Sembunyikan' : 'Tampilkan'} {cancelledCount} MR ditutup
          </Button>
        )}
      </div>

      {rows.length === 0 ? (
        <div className='flex flex-col items-center justify-center gap-2 px-6 py-14 text-center'>
          <div className='bg-muted text-muted-foreground flex size-11 items-center justify-center rounded-xl'>
            <Icons.gitCommit className='size-5' />
          </div>
          <p className='text-sm font-medium'>Belum ada commit di grafik</p>
          <p className='text-muted-foreground max-w-md text-xs leading-relaxed'>
            Impor versi arsip atau mulai revisi untuk melihat riwayat modul sebagai grafik commit
            dan merge request.
          </p>
        </div>
      ) : (
        <div className='relative'>
          <svg
            aria-hidden='true'
            className='pointer-events-none absolute top-0 left-0 z-0'
            width={gutter}
            height={svgHeight}
            viewBox={`0 0 ${gutter} ${svgHeight}`}
          >
            {layout.edges.map((edge) => {
              const x1 = nodeX(edge.fromLane);
              const y1 = nodeY(edge.fromRow);
              const x2 = nodeX(edge.toLane);
              const y2 = nodeY(edge.toRow);
              const line =
                x1 === x2
                  ? `M ${x1} ${y1} L ${x2} ${y2}`
                  : `M ${x1} ${y1} C ${x1} ${y1 + (y2 - y1) * 0.45}, ${x2} ${y2 - (y2 - y1) * 0.45}, ${x2} ${y2}`;
              return (
                <path
                  key={`${edge.fromRow}-${edge.toRow}-${edge.fromLane}-${edge.toLane}`}
                  d={line}
                  fill='none'
                  stroke={laneColor(edge.fromLane)}
                  strokeWidth={2.5}
                  strokeLinecap='round'
                  opacity={edge.kind === 'version' ? 0.62 : 0.9}
                  strokeDasharray={
                    edge.kind === 'mr-open'
                      ? '5 5'
                      : edge.kind === 'mr-cancelled'
                        ? '2 6'
                        : undefined
                  }
                />
              );
            })}

            {layout.nodes.map((node) => {
              const row = rows[node.row];
              const x = nodeX(node.lane);
              const y = nodeY(node.row);
              const color = laneColor(node.lane);

              if (row.type === 'version') {
                const version = row.version;
                if (version.isActive) {
                  return (
                    <g key={node.id}>
                      <circle cx={x} cy={y} r={9.5} fill='var(--primary)' />
                      <circle cx={x} cy={y} r={3} fill='var(--primary-foreground)' />
                    </g>
                  );
                }
                return (
                  <g key={node.id}>
                    <circle
                      cx={x}
                      cy={y}
                      r={7}
                      fill='var(--card)'
                      stroke={color}
                      strokeWidth={2.5}
                    />
                    {version.originWorkspaceId && <circle cx={x} cy={y} r={2.4} fill={color} />}
                  </g>
                );
              }

              if (row.workspace.status === 'OPEN') {
                return (
                  <g key={node.id}>
                    <circle
                      cx={x}
                      cy={y}
                      r={12}
                      fill='none'
                      stroke={color}
                      strokeOpacity={0.2}
                      strokeWidth={2}
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r={7.5}
                      fill='var(--card)'
                      stroke={color}
                      strokeWidth={2.5}
                    />
                    <circle cx={x} cy={y} r={2.6} fill={color} />
                  </g>
                );
              }

              return (
                <g key={node.id}>
                  <circle
                    cx={x}
                    cy={y}
                    r={7}
                    fill='var(--card)'
                    stroke='var(--muted-foreground)'
                    strokeWidth={2}
                    strokeDasharray='3 3'
                  />
                  <path
                    d={`M ${x - 3} ${y - 3} L ${x + 3} ${y + 3} M ${x + 3} ${y - 3} L ${x - 3} ${y + 3}`}
                    stroke='var(--muted-foreground)'
                    strokeWidth={1.8}
                    strokeLinecap='round'
                  />
                </g>
              );
            })}
          </svg>

          <ol className='relative z-10'>
            {rows.map((row) =>
              row.type === 'version' ? (
                <VersionRow
                  key={row.nodeId}
                  version={row.version}
                  originWorkspace={
                    row.version.originWorkspaceId
                      ? workspacesById.get(row.version.originWorkspaceId)
                      : undefined
                  }
                  moduleId={moduleId}
                  canActivate={canActivate}
                  gutter={gutter}
                />
              ) : (
                <MergeRequestRow
                  key={row.nodeId}
                  workspace={row.workspace}
                  baseVersion={versionsById.get(row.workspace.basedOnVersionId)}
                  gutter={gutter}
                />
              )
            )}
          </ol>
        </div>
      )}
    </div>
  );
}

function VersionRow({
  version,
  originWorkspace,
  moduleId,
  canActivate,
  gutter
}: {
  version: ReleaseGraphVersion;
  originWorkspace: ReleaseGraphWorkspace | undefined;
  moduleId: string;
  canActivate: boolean;
  gutter: number;
}) {
  return (
    <li
      style={{ height: ROW_HEIGHT, paddingLeft: gutter }}
      data-graph-node={`version:${version.id}`}
    >
      <div className='group hover:bg-muted/25 flex h-full min-w-0 flex-col justify-center gap-1.5 border-b pr-4 transition-colors'>
        <div className='flex flex-wrap items-center gap-1.5'>
          <span className='font-mono text-sm font-semibold tracking-tight'>
            v{version.versionNo}
          </span>
          <Badge variant='outline'>{version.year}</Badge>
          {version.isActive && (
            <Badge>
              <Icons.circleCheck />
              AKTIF
            </Badge>
          )}
          {originWorkspace ? (
            <Badge variant='secondary'>
              <Icons.gitMerge />!{originWorkspace.sequenceNo} digabung
            </Badge>
          ) : version.originWorkspaceId ? (
            <Badge variant='secondary'>
              <Icons.gitMerge />
              MR digabung
            </Badge>
          ) : null}
          {version.source === 'IMPORT' && <Badge variant='outline'>Impor arsip</Badge>}
        </div>

        <p
          className='text-foreground line-clamp-2 text-sm leading-snug'
          title={version.changeSummary}
        >
          {version.changeSummary}
        </p>

        <div className='flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5'>
          <p className='text-muted-foreground text-[11px]'>
            Diterbitkan {formatDate(version.publishedAt)} oleh {version.publishedByName}
          </p>
          <div className='flex flex-wrap items-center gap-1.5'>
            <Button
              variant='outline'
              size='xs'
              render={<Link href={`/dashboard/versions/${version.id}`} />}
            >
              <Icons.page />
              Detail versi
            </Button>
            {version.originWorkspaceId && (
              <Button
                variant='ghost'
                size='xs'
                render={<Link href={`/dashboard/workspaces/${version.originWorkspaceId}`} />}
              >
                <Icons.history />
                Jejak revisi
              </Button>
            )}
            {canActivate && !version.isActive && (
              <ActivateVersionButton moduleId={moduleId} versionId={version.id} />
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

function MergeRequestRow({
  workspace,
  baseVersion,
  gutter
}: {
  workspace: ReleaseGraphWorkspace;
  baseVersion: ReleaseGraphVersion | undefined;
  gutter: number;
}) {
  const isOpen = workspace.status === 'OPEN';
  const progress =
    workspace.requiredTotal > 0
      ? Math.round((workspace.requiredApproved / workspace.requiredTotal) * 100)
      : 0;
  const stateLabel = isOpen
    ? workspace.mergeReady
      ? 'Siap di-merge'
      : 'MR terbuka'
    : 'MR ditutup';
  const stateVariant = !isOpen ? 'outline' : workspace.mergeReady ? 'default' : 'secondary';
  const barColor = !isOpen
    ? 'bg-muted-foreground/40'
    : workspace.mergeReady
      ? 'bg-primary'
      : 'bg-chart-2';

  return (
    <li
      style={{ height: ROW_HEIGHT, paddingLeft: gutter }}
      data-graph-node={`workspace:${workspace.id}`}
    >
      <div
        className={cn(
          'hover:bg-muted/25 flex h-full min-w-0 flex-col justify-center gap-2 border-b pr-4 transition-colors',
          !isOpen && 'opacity-75'
        )}
      >
        <div className='flex flex-wrap items-center gap-1.5'>
          <span className='font-mono text-sm font-semibold tracking-tight'>
            !{workspace.sequenceNo}
          </span>
          <Badge variant={stateVariant}>
            {isOpen ? <Icons.gitPullRequest /> : <Icons.close />}
            {stateLabel}
          </Badge>
          {isOpen && !workspace.baseStillActive && <Badge variant='destructive'>Basis usang</Badge>}
          <span className='truncate text-sm font-medium'>{workspace.title}</span>
        </div>

        <p className='text-muted-foreground line-clamp-1 text-xs' title={workspace.scope}>
          {workspace.scope}
        </p>

        <div className='flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground'>
          <span className='font-mono'>revisi/{workspace.targetYear}</span>
          <span>→ target v{baseVersion?.versionNo ?? '?'}</span>
          <span>
            {workspace.requiredApproved}/{workspace.requiredTotal} item wajib
          </span>
          {isOpen && (
            <span className='inline-flex items-center gap-1'>
              <span
                className={cn(
                  'inline-block size-1.5 rounded-full',
                  workspace.candidateReady ? 'bg-primary' : 'bg-muted-foreground/40'
                )}
              />
              {workspace.candidateReady ? 'File final siap' : 'File final belum ada'}
            </span>
          )}
        </div>

        <div className='flex flex-wrap items-center justify-between gap-2'>
          <div
            className='bg-muted h-1.5 w-full max-w-40 overflow-hidden rounded-full'
            role='progressbar'
            aria-label={`Progres item wajib ${workspace.title}`}
            aria-valuemin={0}
            aria-valuemax={Math.max(workspace.requiredTotal, 1)}
            aria-valuenow={workspace.requiredApproved}
          >
            <div
              className={cn('h-full rounded-full transition-[width]', barColor)}
              style={{ width: `${progress}%` }}
            />
          </div>
          <Button
            variant={isOpen ? 'secondary' : 'outline'}
            size='xs'
            render={<Link href={`/dashboard/workspaces/${workspace.id}`} />}
          >
            <Icons.gitPullRequest />
            {isOpen ? 'Buka MR' : 'Lihat MR'}
          </Button>
        </div>
      </div>
    </li>
  );
}
