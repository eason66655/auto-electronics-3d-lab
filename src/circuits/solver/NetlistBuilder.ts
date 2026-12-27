import { COMPONENT_CATALOG } from '../catalog/componentCatalog';
import type { CircuitDocument, WireEndpoint } from '../types';

/**
 * Deterministic string key identifying any connectable electrical endpoint
 * (either a component pin or a specific 830-point breadboard hole).
 */
export function endpointKey(ep: WireEndpoint): string {
  if (ep.kind === 'hole' && ep.holeId) {
    return `hole:${ep.holeId}`;
  }
  return `pin:${ep.componentId ?? ''}:${ep.pinId ?? ''}`;
}

/**
 * Maps a breadboard hole ID (e.g. "rail_top_pos_12", "bb_c14_b", "bb_c14_g")
 * to its physical internal phosphor-bronze conductive strip ID.
 *
 * Authentic 830-point MB-102 Breadboard topology:
 * - Top power rails:   rail_top_pos_0..24 -> "strip_top_pos"
 *                      rail_top_neg_0..24 -> "strip_top_neg"
 * - Bottom power rails:rail_bot_pos_0..24 -> "strip_bot_pos"
 *                      rail_bot_neg_0..24 -> "strip_bot_neg"
 * - Terminal columns 0..29 (30 columns, 5 holes per half-column):
 *   Rows a..e share "strip_col_{col}_top"
 *   Rows f..j share "strip_col_{col}_bot" (isolated across central DIP ravine!)
 */
export function getBreadboardStripId(holeId: string): string | null {
  if (holeId.startsWith('rail_top_pos_')) return 'strip_top_pos';
  if (holeId.startsWith('rail_top_neg_')) return 'strip_top_neg';
  if (holeId.startsWith('rail_bot_pos_')) return 'strip_bot_pos';
  if (holeId.startsWith('rail_bot_neg_')) return 'strip_bot_neg';

  const m = /^bb_c(\d+)_([a-j])$/.exec(holeId);
  if (!m) return null;
  const col = m[1];
  const row = m[2];
  const half = row <= 'e' ? 'top' : 'bot';
  return `strip_col_${col}_${half}`;
}

export interface BuiltNetlist {
  /** Number of unique electrical nodes (node 0 is always GND reference) */
  nodeCount: number;
  /** Maps endpointKey ("pin:compId:pinId" or "hole:holeId") -> node index 0..nodeCount-1 */
  endpointToNode: Map<string, number>;
  /** True if an explicit 'ground' component was present in the circuit */
  hasExplicitGround: boolean;
  /** Maps componentId -> pinId -> node index */
  compPinNodes: Map<string, Record<string, number>>;
}

class UnionFind {
  private readonly parent = new Map<string, string>();

  public add(x: string): void {
    if (!this.parent.has(x)) this.parent.set(x, x);
  }

  public find(x: string): string {
    this.add(x);
    let root = x;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    let cur = x;
    while (cur !== root) {
      const next = this.parent.get(cur)!;
      this.parent.set(cur, root);
      cur = next;
    }
    return root;
  }

  public union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }

  public keys(): string[] {
    return Array.from(this.parent.keys());
  }
}

/**
 * Builds an exact electrical node netlist from placed components, user wires,
 * and internal breadboard conductive strips.
 */
export function buildNetlist(doc: CircuitDocument): BuiltNetlist {
  const uf = new UnionFind();
  const explicitGroundKeys: string[] = [];

  // 1. Register every component pin and connect pins inserted into breadboard strips
  for (const comp of doc.components) {
    const def = COMPONENT_CATALOG[comp.type];
    if (!def) continue;

    for (const pin of def.pins) {
      const pKey = endpointKey({ kind: 'pin', componentId: comp.id, pinId: pin.id });
      uf.add(pKey);

      if (comp.type === 'ground') {
        explicitGroundKeys.push(pKey);
      }

      if (doc.breadboardEnabled && comp.breadboardHoles && comp.breadboardHoles[pin.id]) {
        const holeId = comp.breadboardHoles[pin.id];
        const hKey = `hole:${holeId}`;
        uf.union(pKey, hKey);
        const stripId = getBreadboardStripId(holeId);
        if (stripId) {
          uf.union(hKey, `bbstrip:${stripId}`);
        }
      }
    }
  }

  // 2. Union all explicit ground components into a single ground net
  for (let i = 1; i < explicitGroundKeys.length; i++) {
    uf.union(explicitGroundKeys[0], explicitGroundKeys[i]);
  }

  // 3. Union all healthy user wires (wires with hidden open/high_resistance faults stay distinct MNA nodes!)
  for (const wire of doc.wires) {
    const kA = endpointKey(wire.from);
    const kB = endpointKey(wire.to);
    uf.add(kA);
    uf.add(kB);
    const hasWireFault = wire.hiddenFault === 'open' || wire.hiddenFault === 'high_resistance';
    if (!hasWireFault) {
      uf.union(kA, kB);
    }

    if (doc.breadboardEnabled) {
      if (wire.from.kind === 'hole' && wire.from.holeId) {
        const s = getBreadboardStripId(wire.from.holeId);
        if (s) uf.union(kA, `bbstrip:${s}`);
      }
      if (wire.to.kind === 'hole' && wire.to.holeId) {
        const s = getBreadboardStripId(wire.to.holeId);
        if (s) uf.union(kB, `bbstrip:${s}`);
      }
    }
  }

  // 4. Determine Reference Node 0 (GND)
  let groundRoot: string | null = null;
  const hasExplicitGround = explicitGroundKeys.length > 0;
  if (hasExplicitGround) {
    groundRoot = uf.find(explicitGroundKeys[0]);
  } else {
    // Fallback: pick negative/gnd pin of first power source so simulation still has 0V reference
    const powerTypes = new Set(['bench_psu', 'dc_source', 'battery', 'ac_source', 'sig_gen', 'mcu']);
    for (const comp of doc.components) {
      if (powerTypes.has(comp.type)) {
        const negPin = comp.type === 'sig_gen' || comp.type === 'mcu' ? 'gnd' : 'neg';
        groundRoot = uf.find(endpointKey({ kind: 'pin', componentId: comp.id, pinId: negPin }));
        break;
      }
    }
  }

  // 5. Assign contiguous node IDs: 0 for GND, 1..N-1 for remaining nets
  const rootToNode = new Map<string, number>();
  let nextNode = 1;
  if (groundRoot !== null) {
    rootToNode.set(groundRoot, 0);
  }

  const endpointToNode = new Map<string, number>();
  for (const key of uf.keys()) {
    const r = uf.find(key);
    let nodeId = rootToNode.get(r);
    if (nodeId === undefined) {
      nodeId = nextNode++;
      rootToNode.set(r, nodeId);
    }
    if (key.startsWith('pin:') || key.startsWith('hole:')) {
      endpointToNode.set(key, nodeId);
    }
  }

  // 6. Populate fast component->pin->node lookup
  const compPinNodes = new Map<string, Record<string, number>>();
  for (const comp of doc.components) {
    const def = COMPONENT_CATALOG[comp.type];
    if (!def) continue;
    const map: Record<string, number> = {};
    for (const pin of def.pins) {
      const k = endpointKey({ kind: 'pin', componentId: comp.id, pinId: pin.id });
      map[pin.id] = endpointToNode.get(k) ?? 0;
    }
    compPinNodes.set(comp.id, map);
  }

  return {
    nodeCount: Math.max(nextNode, 1),
    endpointToNode,
    hasExplicitGround,
    compPinNodes,
  };
}
