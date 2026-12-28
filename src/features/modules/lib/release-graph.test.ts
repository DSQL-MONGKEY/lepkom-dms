import { describe, expect, it } from 'vitest';
import { layoutReleaseGraph, type ReleaseGraphInputNode } from './release-graph';

function lanes(nodes: ReleaseGraphInputNode[]) {
  return layoutReleaseGraph(nodes).nodes.map((node) => ({
    id: node.id,
    lane: node.lane,
    parentLane: node.parentLane
  }));
}

describe('layoutReleaseGraph', () => {
  it('keeps a linear version chain on one lane', () => {
    const layout = layoutReleaseGraph([
      { id: 'v3', kind: 'version', parentId: 'v2' },
      { id: 'v2', kind: 'version', parentId: 'v1' },
      { id: 'v1', kind: 'version', parentId: null }
    ]);
    expect(layout.laneCount).toBe(1);
    expect(layout.nodes.map((node) => node.lane)).toEqual([0, 0, 0]);
    expect(layout.edges).toHaveLength(2);
  });

  it('opens a new lane for an open merge request and merges it into its base', () => {
    const layout = layoutReleaseGraph([
      { id: 'mr1', kind: 'mr-open', parentId: 'v2' },
      { id: 'v3', kind: 'version', parentId: 'v2' },
      { id: 'v2', kind: 'version', parentId: 'v1' },
      { id: 'v1', kind: 'version', parentId: null }
    ]);
    expect(layout.laneCount).toBe(2);
    const byId = Object.fromEntries(layout.nodes.map((node) => [node.id, node]));
    expect(byId.mr1.lane).toBe(0);
    expect(byId.v3.lane).toBe(1);
    expect(byId.v2.lane).toBe(0);
    expect(byId.v3.parentLane).toBe(0);
    expect(byId.mr1.parentLane).toBe(0);
    // Dua cabang menuju v2: MR lane 0 dan v3 lane 1.
    expect(layout.edges.filter((edge) => edge.toRow === byId.v2.row)).toHaveLength(2);
  });

  it('shows a fork after rollback to an older version', () => {
    const layout = layoutReleaseGraph([
      { id: 'v4', kind: 'version', parentId: 'v1' },
      { id: 'v3', kind: 'version', parentId: 'v2' },
      { id: 'v2', kind: 'version', parentId: 'v1' },
      { id: 'v1', kind: 'version', parentId: null }
    ]);
    const byId = Object.fromEntries(layout.nodes.map((node) => [node.id, node]));
    expect(layout.laneCount).toBe(2);
    expect(byId.v4.lane).not.toBe(byId.v3.lane);
    expect(byId.v4.parentLane).toBe(byId.v1.lane);
    expect(byId.v3.parentLane).toBe(byId.v2.lane);
    expect(byId.v2.parentLane).toBe(byId.v1.lane);
  });

  it('renders a cancelled merge request as a closed branch', () => {
    const layout = layoutReleaseGraph([
      { id: 'mr-closed', kind: 'mr-cancelled', parentId: 'v1' },
      { id: 'v2', kind: 'version', parentId: 'v1' },
      { id: 'v1', kind: 'version', parentId: null }
    ]);
    const byId = Object.fromEntries(layout.nodes.map((node) => [node.id, node]));
    expect(layout.laneCount).toBe(2);
    expect(byId['mr-closed'].lane).toBe(0);
    expect(byId.v2.lane).toBe(1);
    expect(byId['mr-closed'].parentLane).toBe(0);
  });

  it('ignores an unknown parent without crashing', () => {
    const layout = layoutReleaseGraph([
      { id: 'v2', kind: 'version', parentId: 'missing' },
      { id: 'v1', kind: 'version', parentId: null }
    ]);
    expect(layout.nodes[0].parentRow).toBeNull();
    expect(layout.edges).toHaveLength(0);
    expect(layout.laneCount).toBe(1);
  });

  it('starts a fresh lane for an independent second root', () => {
    const layout = layoutReleaseGraph([
      { id: 'b', kind: 'version', parentId: null },
      { id: 'a', kind: 'version', parentId: null }
    ]);
    expect(
      lanes([
        { id: 'b', kind: 'version', parentId: null },
        { id: 'a', kind: 'version', parentId: null }
      ])
    ).toEqual([
      { id: 'b', lane: 0, parentLane: null },
      { id: 'a', lane: 0, parentLane: null }
    ]);
    expect(layout.laneCount).toBe(1);
  });
});
