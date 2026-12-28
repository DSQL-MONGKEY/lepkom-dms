export type ReleaseGraphNodeKind = 'version' | 'mr-open' | 'mr-cancelled';

export type ReleaseGraphInputNode = {
  id: string;
  kind: ReleaseGraphNodeKind;
  parentId: string | null;
};

export type ReleaseGraphLaidOutNode = ReleaseGraphInputNode & {
  row: number;
  lane: number;
  parentRow: number | null;
  parentLane: number | null;
};

export type ReleaseGraphEdge = {
  fromRow: number;
  fromLane: number;
  toRow: number;
  toLane: number;
  kind: ReleaseGraphNodeKind;
};

export type ReleaseGraphLayout = {
  nodes: ReleaseGraphLaidOutNode[];
  edges: ReleaseGraphEdge[];
  laneCount: number;
};

/**
 * Menyusun lane ala `git log` untuk daftar node yang sudah terurut dari terbaru ke terlama.
 * Setiap node hanya punya satu induk; beberapa cabang yang menuju induk sama akan
 * diarahkan ke lane induk tersebut (efek garis merge).
 */
export function layoutReleaseGraph(input: ReleaseGraphInputNode[]): ReleaseGraphLayout {
  const nodes: ReleaseGraphLaidOutNode[] = input.map((node) => ({
    ...node,
    row: 0,
    lane: 0,
    parentRow: null,
    parentLane: null
  }));

  const indexById = new Map(nodes.map((node, index) => [node.id, index]));
  // nodeId tujuan -> lane yang sedang menunggu node tersebut
  const waiting = new Map<string, Set<number>>();
  const busyLanes = new Set<number>();
  const laneByRow: number[] = Array.from({ length: nodes.length }, () => 0);

  nodes.forEach((node, row) => {
    const ownWaiting = waiting.get(node.id);
    let lane: number;

    if (ownWaiting && ownWaiting.size > 0) {
      lane = Math.min(...ownWaiting);
      // Lane lain yang ikut menunggu node ini berakhir (merge) di node ini.
      for (const usedLane of ownWaiting) busyLanes.delete(usedLane);
      waiting.delete(node.id);
    } else {
      lane = 0;
      while (busyLanes.has(lane)) lane += 1;
    }

    laneByRow[row] = lane;
    node.row = row;
    node.lane = lane;

    if (node.parentId && indexById.has(node.parentId)) {
      const set = waiting.get(node.parentId) ?? new Set<number>();
      set.add(lane);
      waiting.set(node.parentId, set);
      busyLanes.add(lane);
    }
  });

  const edges: ReleaseGraphEdge[] = [];
  nodes.forEach((node, row) => {
    node.parentRow = null;
    node.parentLane = null;
    if (!node.parentId) return;
    const parentRow = indexById.get(node.parentId);
    if (parentRow === undefined) return;
    const parentLane = laneByRow[parentRow];
    node.parentRow = parentRow;
    node.parentLane = parentLane;
    edges.push({
      fromRow: row,
      fromLane: laneByRow[row],
      toRow: parentRow,
      toLane: parentLane,
      kind: node.kind
    });
  });

  return {
    nodes,
    edges,
    laneCount: nodes.reduce((max, node) => Math.max(max, node.lane + 1), 0)
  };
}
