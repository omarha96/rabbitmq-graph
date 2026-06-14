import {
  type Bounds,
  type CC_TYPE,
  type CommonNodeData,
  type CommonNodeModel,
  type DC_TYPE,
  type DEFAULTS_TYPE,
  type DiagramData,
  type EdgeData,
  type KnownNodeType,
  type NodeData,
  type NodeProps,
  type Point,
  type VHostNodeData,
  type X_POS_TYPE,
} from "./types";

const PALETTE: string[] = [
  "#1e293b",
  "#334155",
  "#4f46e5",
  "#7c3aed",
  "#a21caf",
  "#db2777",
  "#e11d48",
  "#dc2626",
  "#ea580c",
  "#d97706",
  "#ca8a04",
  "#65a30d",
  "#16a34a",
  "#0d9488",
  "#0891b2",
  "#0369a1",
  "#1d4ed8",
  "#4338ca",
  "#6366f1",
  "#64748b",
];
const FILL_OP = "1a";
const DEFAULTS: DEFAULTS_TYPE = {
  publisher: { label: "Publisher", w: 140, h: 58, color: "#4f46e5" },
  exchange: { label: "Exchange", w: 180, h: 85, color: "#d97706" },
  queue: { label: "", w: 350, h: 50, color: "#d97706" },
  consumer: { label: "Consumer", w: 165, h: 58, color: "#15803d" },
  message: { label: "Message", w: 150, h: 60, color: "#db2777" },
  binding: { label: "#", w: 110, h: 36, color: "#475569" },
  separator: { label: "", w: 12, h: 260, color: "#64748b" },
  dlq: { label: "", w: 350, h: 50, color: "#dc2626" },
  vhost: { label: "vhost", w: 600, h: 400, color: "#64748b" },
};
const X_POS: X_POS_TYPE = {
  msg: -253,
  pub: 50,
  ex: 325,
  bi: 710,
  q: 995,
  con: 1500,
};
const DC: DC_TYPE = {
  iam: "#4f46e5",
  system: "#0891b2",
  policy: "#dc2626",
  org: "#d97706",
  catalog: "#65a30d",
  inventory: "#ca8a04",
  warehouse: "#0369a1",
  dispensing: "#db2777",
};
const CC: CC_TYPE = {
  audit: "#15803d",
  notification: "#7c3aed",
  reporting: "#0d9488",
  inventory: "#ca8a04",
  warehouse: "#0369a1",
  security: "#64748b",
  integration: "#94a3b8",
};

// ── 1. Core Domain Models ──
export class NodeModel<T extends KnownNodeType | "vhost" = KnownNodeType> {
  public type: T;
  public id: string;
  public x: number;
  public y: number;
  public w: number;
  public h: number;
  public label?: string;
  public subLabel?: string;
  public color?: string;
  public rotation: number;
  public vhostId: string | null;
  public dragOffset?: { x: number; y: number };

  constructor(data: NodeData<T>) {
    this.id = data.id;
    this.type = data.type as T;
    this.x = data.x;
    this.y = data.y;
    this.w = data.w || 0;
    this.h = data.h || 0;
    this.label = data.label;
    this.subLabel = data.sub || data.subLabel;
    this.color = data.color;
    this.rotation = data.rotate || data.rotation || 0;
    this.vhostId = data.vhostId !== undefined ? data.vhostId : null;
  }
  public getCenter(): Point {
    return { x: this.x + this.w / 2, y: this.y + this.h / 2 };
  }

  public getBounds(): Bounds {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  public containsPoint(px: number, py: number): boolean {
    return (
      px >= this.x &&
      px <= this.x + this.w &&
      py >= this.y &&
      py <= this.y + this.h
    );
  }

  public serialize(): CommonNodeData {
    return {
      id: this.id,
      type: this.type,
      x: this.x,
      y: this.y,
      w: this.w,
      h: this.h,
      label: this.label,
      sub: this.subLabel,
      color: this.color,
      rotate: this.rotation,
      vhostId: this.vhostId,
    };
  }
}

export class VHostNodeModel extends NodeModel<"vhost"> {
  constructor(data: CommonNodeData<"vhost">) {
    super(data);
  }
}

export class EdgeModel {
  public id: string;
  public src: string;
  public tgt: string;
  public controlPoints: Point[];

  constructor(data: EdgeData) {
    this.id = data.id;
    this.src = data.src;
    this.tgt = data.tgt;
    this.controlPoints = data.controlPoints || [];
  }
  serialize() {
    return {
      id: this.id,
      src: this.src,
      tgt: this.tgt,
      cps: this.controlPoints,
    };
  }
}

export class NodeFactory {
  static create(data: CommonNodeData): CommonNodeModel {
    return data.type === "vhost"
      ? new VHostNodeModel(data as VHostNodeData)
      : new NodeModel(data);
  }
}

// ── Observer Pattern ──
export class EventEmitter {
  public listeners: { [event: string]: Function[] } = {};
  on(event: string, cb: Function) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(cb);
  }
  off(event: string, cb: Function) {
    if (this.listeners[event])
      this.listeners[event] = this.listeners[event].filter((c) => c !== cb);
  }
  emit(event: string, data?: any) {
    if (this.listeners[event]) {
      console.log("on", event, data);
      this.listeners[event].forEach((cb) => cb(data));
    }
  }
}

// ── Command Pattern ──
export class Command {
  execute(_?: boolean) { }
  undo(_?: boolean) { }
}

export class AddNodeCmd extends Command {
  public state: DiagramState;
  public node: CommonNodeModel;

  constructor(state: DiagramState, node: CommonNodeModel) {
    super();
    this.state = state;
    this.node = node;
  }
  execute(batch: boolean = false) {
    this.state.addNode(this.node, batch);
  }
  undo(batch: boolean = false) {
    this.state.removeNode(this.node.id, batch);
  }
}

export class RemoveActualNodeCmd extends Command {
  public node: CommonNodeModel;
  public state: DiagramState;
  public nodeId: string;

  constructor(state: DiagramState, nodeId: string) {
    super();
    this.state = state;
    this.nodeId = nodeId;
    this.node = state.getNode(nodeId);
  }

  execute(batch: boolean = false) {
    this.state.removeNode(this.nodeId, batch);
  }

  undo(batch: boolean = false) {
    this.state.addNode(this.node, batch);
  }
}

export class RemoveNodeCmd extends Command {
  public node: CommonNodeModel;
  public edges: EdgeModel[];
  public state: DiagramState;
  public nodeId: string;
  public history: HistoryManager;

  constructor(state: DiagramState, nodeId: string, history: HistoryManager) {
    super();
    this.state = state;
    this.nodeId = nodeId;
    this.history = history;

    this.node = state.getNode(nodeId);
    this.edges = state
      .getEdges()
      .filter((e: any) => e.src === nodeId || e.tgt === nodeId)
      .map((e: any) => e.serialize());
  }
  execute(batch: boolean = false) {
    const cmds: Command[] = [];
    cmds.push(
      ...this.edges.map((e: any) => new RemoveEdgeCmd(this.state, e.id)),
    );
    if (this.node && this.node.type === "vhost")
      cmds.push(
        ...this.state
          .getNodes()
          .filter((n) => n.vhostId === this.nodeId)
          .map(
            (n) =>
              new UpdateNodeCmd(this.state, n.id as string, {
                vhostId: null,
              }),
          ),
      );
    cmds.push(new RemoveActualNodeCmd(this.state, this.nodeId));
    if (cmds.length > 0) this.history.execute(new BatchCmd(cmds, this.state));
  }
  undo(batch: boolean = false) {
    const cmds: Command[] = [];
    cmds.push(
      new AddNodeCmd(this.state, this.node),
      ...this.edges.map(
        (e: any) => new AddEdgeCmd(this.state, new EdgeModel(e)),
      ),
    );
    if (this.node && this.node.type === "vhost")
      cmds.push(
        ...this.state
          .getNodes()
          .filter((n) => n.vhostId === this.nodeId)
          .map(
            (n) =>
              new UpdateNodeCmd(this.state, n.id as string, {
                vhostId: n.vhostId,
              }),
          ),
      )
    this.history.execute(new BatchCmd(cmds, this.state))
  }
}

export class UpdateNodeCmd extends Command {
  public state: DiagramState;
  public nodeId: string;
  public oldData: Partial<CommonNodeData> = {};
  public newData: Partial<CommonNodeData>;

  constructor(
    state: DiagramState,
    nodeId: string,
    newData: Partial<CommonNodeData>,
  ) {
    super();
    this.state = state;
    this.nodeId = nodeId;
    this.newData = newData;
  }
  execute(batch: boolean = false) {
    this.oldData = { ...this.state.getNode(this.nodeId) };
    this.state.updateNode(this.nodeId, this.newData, batch);
  }
  undo(batch: boolean = false) {
    console.log(this.oldData)
    this.state.updateNode(this.nodeId, this.oldData, batch);
  }
}

export class AddEdgeCmd extends Command {
  public state: DiagramState;
  public edge: EdgeModel;

  constructor(state: DiagramState, edge: EdgeModel) {
    super();
    this.state = state;
    this.edge = edge;
  }
  execute(batch: boolean = false) {
    this.state.addEdge(this.edge, batch);
  }
  undo(batch: boolean = false) {
    this.state.removeEdge(this.edge.id, batch);
  }
}

export class RemoveEdgeCmd extends Command {
  public state: DiagramState;
  public edgeId: string;
  public edge: EdgeModel;

  constructor(state: DiagramState, edgeId: EdgeModel["id"]) {
    super();
    this.state = state;
    this.edgeId = edgeId;
    this.edge = state.getEdge(edgeId);
  }
  execute(batch: boolean = false) {
    this.state.removeEdge(this.edgeId, batch);
  }
  undo(batch: boolean = false) {
    // if (this.edge) 
    this.state.addEdge(this.edge, batch);
    // else this.state.addEdge(new EdgeModel({}), batch);
  }
}

export class BatchCmd extends Command {
  public cmds: Command[];
  public state: DiagramState;

  constructor(cmds: Command[], state: DiagramState) {
    super();
    this.cmds = cmds;
    this.state = state;
  }
  execute() {
    this.cmds.forEach((c) => c.execute(true));
    this.state.emit("change", { type: "batch", cmds: this.cmds });
  }
  undo() {
    [...this.cmds].reverse().forEach((c) => c.undo(true));
    this.state.emit("change", { type: "batchUndo", cmds: this.cmds });
  }
}

// ── 2. Core Managers ──
export class DiagramState extends EventEmitter {
  public nodes: Map<string, CommonNodeModel>;
  public edges: Map<string, EdgeModel>;
  public uid: number = 0;

  constructor() {
    super();
    this.nodes = new Map();
    this.edges = new Map();
    this.uid = 0;
  }

  generateId(prefix = "n") {
    this.uid++;
    return `${prefix}${this.uid}`;
  }
  addNode(node: CommonNodeModel, bulk: boolean = false) {
    this.nodes.set(node.id, node);
    if (!bulk) {
      this.emit("change", { type: "addNode", node });
    }
  }
  removeNode(id: string, bulk: boolean = false) {
    this.nodes.delete(id);
    if (!bulk) {
      this.emit("change", { type: "removeNode", id });
    }
  }
  updateNode(id: string, data: Partial<NodeData>, bulk: boolean = false) {
    const node = this.nodes.get(id)!;
    if (node) {
      const oldData = { ...node };
      Object.assign(node, data);
      if (!bulk) {
        this.emit("change", { type: "updateNode", node, oldData });
      }
    }
  }
  getNode(id: string) {
    return this.nodes.get(id)!;
  }
  getNodes(): CommonNodeModel[] {
    return Array.from(this.nodes.values());
  }
  addEdge(edge: EdgeModel, bulk: boolean = false) {
    this.edges.set(edge.id, edge);
    if (!bulk) {
      this.emit("change", { type: "addEdge", edge });
    }
  }
  removeEdge(id: string, bulk: boolean = false) {
    this.edges.delete(id);
    if (!bulk) {
      this.emit("change", { type: "removeEdge", id });
    }
  }
  getEdge(id: string) {
    return this.edges.get(id)!;
  }
  getEdges(): EdgeModel[] {
    return Array.from(this.edges.values());
  }
  clear() {
    this.nodes.clear();
    this.edges.clear();
    this.uid = 0;
    this.emit("change", { type: "clear" });
  }
  load(data: DiagramData) {
    this.clear();
    if (data.nodes)
      data.nodes.forEach((n) => {
        const node = NodeFactory.create(n);
        this.addNode(node, true);
      });
    if (data.edges)
      data.edges.forEach((e) => {
        const edge = new EdgeModel(e);
        this.addEdge(edge, true);
      });
    this.emit("change", { type: "load" });
  }
}

export class HistoryManager extends EventEmitter {
  public stack: Command[] = [];
  public currentIndex: number = -1;
  public isUndoing: boolean = false;

  constructor() {
    super();
    this.stack = [];
    this.currentIndex = -1;
    this.isUndoing = false;
  }

  execute(cmd: Command) {
    if (!this.isUndoing) {
      this.stack = this.stack.slice(0, this.currentIndex + 1);
      cmd.execute();
      this.stack.push(cmd);
      this.currentIndex++;
      if (this.stack.length > 100) {
        this.stack.shift();
        this.currentIndex--;
      }
      this.emit("change", { type: "history do" });
    }
  }
  undo() {
    if (this.currentIndex >= 0) {
      this.isUndoing = true;
      this.stack[this.currentIndex].undo();
      this.currentIndex--;
      this.isUndoing = false;
      this.emit("change", { type: "history undo" });
    }
  }
  redo() {
    if (this.currentIndex < this.stack.length - 1) {
      this.isUndoing = true;
      this.currentIndex++;
      this.stack[this.currentIndex].execute();
      this.isUndoing = false;
      this.emit("change", { type: "history redo" });
    }
  }
  canUndo() {
    return this.currentIndex >= 0;
  }
  canRedo() {
    return this.currentIndex < this.stack.length - 1;
  }
  reset() {
    this.stack = [];
    this.currentIndex = -1;
    this.emit("change", { type: "history reset" });
  }
}

export class Viewport {
  public canvasEl: HTMLDivElement;
  public worldEl: HTMLDivElement;
  public zoomLabelEl: HTMLDivElement;
  public scale: number = 1;
  public panX: number = 40;
  public panY: number = 40;

  constructor(
    canvasEl: HTMLDivElement,
    worldEl: HTMLDivElement,
    zoomLabelEl: HTMLDivElement,
  ) {
    this.canvasEl = canvasEl;
    this.worldEl = worldEl;
    this.zoomLabelEl = zoomLabelEl;
    this.scale = 1;
    this.panX = 40;
    this.panY = 40;
  }
  screenToWorld(sx: number, sy: number) {
    return {
      x: (sx - this.panX) / this.scale,
      y: (sy - this.panY) / this.scale,
    };
  }
  worldToScreen(wx: number, wy: number) {
    return { x: wx * this.scale + this.panX, y: wy * this.scale + this.panY };
  }
  zoom(delta: number, cx?: number, cy?: number) {
    const prev = this.scale;
    this.scale = Math.min(4, Math.max(0.15, this.scale + delta));
    cx = cx ?? this.canvasEl.clientWidth / 2;
    cy = cy ?? this.canvasEl.clientHeight / 2;
    this.panX = cx - (cx - this.panX) * (this.scale / prev);
    this.panY = cy - (cy - this.panY) * (this.scale / prev);
    this.apply();
  }
  pan(dx: number, dy: number) {
    this.panX += dx;
    this.panY += dy;
    this.apply();
  }
  apply() {
    this.worldEl.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.scale})`;
    this.zoomLabelEl.textContent = Math.round(this.scale * 100) + "%";
  }
  fitToNodes(nodes: CommonNodeModel[]) {
    if (!nodes || nodes.length === 0) return;
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    nodes.forEach((n) => {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + n.w);
      maxY = Math.max(maxY, n.y + n.h);
    });
    const pad = 60;
    const cw = this.canvasEl.clientWidth || 1200;
    const ch = this.canvasEl.clientHeight || 700;
    // const contentW = maxX - minX + 120;
    // const contentH = maxY - minY + 120;
    // const newScale = Math.min(1, Math.min(cw / contentW, ch / contentH));
    const newScale = Math.min(
      1,
      Math.min(cw / (maxX - minX + pad * 2), ch / (maxY - minY + pad * 2)),
    );
    this.scale = Math.max(0.15, Math.min(1, newScale));
    this.panX = (cw - (maxX - minX) * this.scale) / 2 - minX * this.scale;
    this.panY = (ch - (maxY - minY) * this.scale) / 2 - minY * this.scale;
    this.apply();
  }
}

export class SelectionManager extends EventEmitter {
  public selectedIds: Set<string>;
  public keyboardNavId: string | null;
  public lockedPathId: string | null;

  constructor() {
    super();
    this.selectedIds = new Set();
    this.keyboardNavId = null;
    this.lockedPathId = null;
  }

  select(id: string, additive = false) {
    if (!additive) this.selectedIds.clear();
    this.selectedIds.add(id);
    this.keyboardNavId = id;
    this.emit("change", {
      type: "selection",
      selectedIds: Array.from(this.selectedIds),
    });
  }
  deselect(id: string) {
    this.selectedIds.delete(id);
    this.emit("change", {
      type: "unselection",
      unselectedIds: Array.from(this.selectedIds),
    });
  }
  clear() {
    this.selectedIds.clear();
    this.keyboardNavId = null;
    this.lockedPathId = null;
    this.emit("change", { type: "clearSelection" });
  }
  toggle(id: string) {
    if (this.selectedIds.has(id)) this.selectedIds.delete(id);
    else this.selectedIds.add(id);
    this.emit("change", {
      type: "selection",
      selectedIds: Array.from(this.selectedIds),
    });
  }
  getSelected() {
    return Array.from(this.selectedIds);
  }
  isSelected(id: string) {
    return this.selectedIds.has(id);
  }
}

export class VHostManager extends EventEmitter {
  public state: DiagramState;
  public currentFilter: string;
  public history: HistoryManager;

  constructor(state: DiagramState, history: HistoryManager) {
    super();
    this.state = state;
    this.history = history;
    this.currentFilter = "all";
  }
  setFilter(filterId: string) {
    this.currentFilter = filterId;
    this.emit("change", { type: "vhostFilter", filterId });
  }
  reassignNode(node: CommonNodeModel) {
    if (node.type === "vhost" || node.type === "separator") return;
    const center = new NodeModel(node).getCenter();
    const vhosts = this.state.getNodes().filter((n: any) => n.type === "vhost");
    let newVhostId: string | number | null = null;
    for (const v of vhosts) {
      if (
        center.x >= v.x &&
        center.x <= v.x + v.w &&
        center.y >= v.y &&
        center.y <= v.y + v.h
      ) {
        newVhostId = v.id;
        break;
      }
    }
    if (!newVhostId && vhosts.length > 0) {
      let closest: string | number | null = null,
        minD = Infinity;
      for (const v of vhosts) {
        const d = Math.hypot(
          center.x - (v.x + v.w / 2),
          center.y - (v.y + v.h / 2),
        );
        if (d < minD) {
          minD = d;
          closest = v.id;
        }
      }
      newVhostId = closest;
    }
    if (newVhostId && newVhostId !== node.vhostId) {
      const cmds: Command[] = [];
      cmds.push(
        ...this.severCrossVHostEdges(
          node.id as string,
          newVhostId as string,
        ).map((id) => new RemoveEdgeCmd(this.state, id)),
        new UpdateNodeCmd(this.state, node.id as string, {
          vhostId: newVhostId,
        }),
      );
      this.history.execute(new BatchCmd(cmds, this.state));
    }
  }
  severCrossVHostEdges(nodeId: string, newVhostId: string) {
    const toRemove: string[] = [];
    this.state.getEdges().forEach((e: any) => {
      if (e.src === nodeId) {
        const tgt = this.state.getNode(e.tgt);
        if (tgt && tgt.vhostId !== newVhostId) toRemove.push(e.id);
      } else if (e.tgt === nodeId) {
        const src = this.state.getNode(e.src);
        if (src && src.vhostId !== newVhostId) toRemove.push(e.id);
      }
    });
    return toRemove;
  }
}

export class ConnectionManager extends EventEmitter {
  public state: DiagramState;
  public vhostManager: VHostManager;
  public isConnecting: boolean;
  public src: string | null;
  public tgt: string | null = null;

  constructor(state: DiagramState, vhostManager: VHostManager) {
    super();
    this.state = state;
    this.vhostManager = vhostManager;
    this.isConnecting = false;
    this.src = null;
  }
  start(src: string) {
    this.isConnecting = true;
    this.src = src;
    this.emit("change", { type: "connectionStart", src });
  }
  cancel() {
    this.isConnecting = false;
    this.src = null;
    this.emit("change", { type: "connectionCancel" });
  }
  validateAndCreate(targetId: string) {
    if (!this.isConnecting || !this.src || this.src === targetId) {
      this.cancel();
      return null;
    }
    const src = this.state.getNode(this.src),
      tgt = this.state.getNode(targetId);
    if (
      src &&
      tgt &&
      src.vhostId &&
      tgt.vhostId &&
      src.vhostId !== tgt.vhostId
    ) {
      this.cancel();
      this.emit("change", { type: "connectionError", error: "vhost_mismatch" });
      return null;
    }
    if (
      !this.state
        .getEdges()
        .some((e) => e.src === this.src && e.tgt === targetId)
    ) {
      const edge = new EdgeModel({
        id: this.state.generateId("e"),
        src: this.src,
        tgt: targetId,
        cps: [],
      });
      this.cancel();
      return edge;
    }
    this.cancel();
    return null;
  }
}

export class GraphUtils {
  static bfsUp(state: DiagramState, startIds: string[]) {
    const visited = new Set(startIds);
    const queue = [...startIds];
    while (queue.length) {
      const cur = queue.shift();
      state.getEdges().forEach((e) => {
        if (e.tgt === cur && !visited.has(e.src)) {
          visited.add(e.src);
          queue.push(e.src);
        }
      });
    }
    return visited;
  }

  static bfsDown(state: DiagramState, startIds: string[]) {
    const visited = new Set(startIds),
      queue = [...startIds];
    while (queue.length) {
      const cur = queue.shift();
      state.getEdges().forEach((e: any) => {
        if (e.src === cur && !visited.has(e.tgt)) {
          visited.add(e.tgt);
          queue.push(e.tgt);
        }
      });
    }
    return visited;
  }
  static predecessors(state: DiagramState, id: string) {
    return state
      .getEdges()
      .filter((e: any) => e.tgt === id)
      .map((e: any) => e.src);
  }
  static successors(state: DiagramState, id: string) {
    return state
      .getEdges()
      .filter((e: any) => e.src === id)
      .map((e: any) => e.tgt);
  }
  static bindingMatchesRoutingKey(rkStr: string, bpStr: string) {
    const rk = rkStr.toLowerCase().split("."),
      bp = bpStr.toLowerCase().split(".");
    const dp = Array.from(
      { length: rk.length + 1 },
      () => new Uint8Array(bp.length + 1),
    );
    dp[0][0] = 1;
    for (let j = 1; j <= bp.length; j++)
      if (bp[j - 1] === "#") dp[0][j] = dp[0][j - 1];
    for (let i = 1; i <= rk.length; i++) {
      for (let j = 1; j <= bp.length; j++) {
        if (bp[j - 1] === "#") dp[i][j] = dp[i][j - 1] | dp[i - 1][j];
        else if (bp[j - 1] === "*") dp[i][j] = dp[i - 1][j - 1];
        else dp[i][j] = dp[i - 1][j - 1] & (rk[i - 1] === bp[j - 1] ? 1 : 0);
      }
    }
    return !!dp[rk.length][bp.length];
  }
  static getSmartConnected(state: DiagramState, startId: string) {
    const n = state.getNode(startId);
    if (!n) return new Set([startId]);
    const highlighted = new Set([startId]);
    state.getNodes().forEach((node: any) => {
      if (node.type === "separator") highlighted.add(node.id);
    });
    if (n.type === "message") {
      const pubIds = this.successors(state, startId);
      pubIds.forEach((pid) => highlighted.add(pid));
      pubIds.forEach((pubId) => {
        this.successors(state, pubId).forEach((exId) => {
          const matched = state
            .getEdges()
            .filter((e: any) => e.src === exId)
            .map((e: any) => e.tgt)
            .filter((id: string) => {
              const bn = state.getNode(id);
              return (
                bn &&
                bn.type === "binding" &&
                n.label &&
                bn.label &&
                this.bindingMatchesRoutingKey(n.label, bn.label)
              );
            });
          if (matched.length) {
            highlighted.add(exId);
            matched.forEach((id: string) => {
              highlighted.add(id);
              this.bfsDown(state, [id]).forEach((x) => highlighted.add(x));
            });
          }
        });
      });
      return highlighted;
    }
    if (n.type === "publisher") {
      this.predecessors(state, startId).forEach((id) => highlighted.add(id));
      this.bfsDown(state, [startId]).forEach((id) => highlighted.add(id));
      return highlighted;
    }
    if (n.type === "binding") {
      this.predecessors(state, startId)
        .filter((pid) => {
          const pn = state.getNode(pid);
          return pn && pn.type === "exchange";
        })
        .forEach((exId) => {
          highlighted.add(exId);
          this.predecessors(state, exId).forEach((pid) => highlighted.add(pid));
        });
      this.bfsDown(state, [startId]).forEach((id) => highlighted.add(id));
      return highlighted;
    }
    if (n.type === "exchange") {
      this.bfsDown(state, [startId]).forEach((id) => highlighted.add(id));
      this.predecessors(state, startId).forEach((pid) => highlighted.add(pid));
      return highlighted;
    }
    if (n.type === "queue") {
      const bindingIds = this.predecessors(state, startId).filter((pid) => {
        const pn = state.getNode(pid);
        return pn && pn.type === "binding";
      });
      bindingIds.forEach((bid) => highlighted.add(bid));
      this.bfsDown(state, [startId]).forEach((id) => highlighted.add(id));
      bindingIds.forEach((bid) => {
        this.predecessors(state, bid)
          .filter((pid) => {
            const pn = state.getNode(pid);
            return pn && pn.type === "exchange";
          })
          .forEach((exId) => {
            highlighted.add(exId);
            this.predecessors(state, exId).forEach((pid) =>
              highlighted.add(pid),
            );
          });
      });
      return highlighted;
    }
    if (n.type === "consumer") {
      const queueIds = this.predecessors(state, startId).filter((pid) => {
        const pn = state.getNode(pid);
        return pn && pn.type === "queue";
      });
      queueIds.forEach((qid) => highlighted.add(qid));
      queueIds.forEach((qid) => {
        this.predecessors(state, qid)
          .filter((pid) => {
            const pn = state.getNode(pid);
            return pn && pn.type === "binding";
          })
          .forEach((bid) => {
            highlighted.add(bid);
            this.predecessors(state, bid)
              .filter((pid) => {
                const pn = state.getNode(pid);
                return pn && pn.type === "exchange";
              })
              .forEach((exId) => {
                highlighted.add(exId);
                this.predecessors(state, exId).forEach((pid) =>
                  highlighted.add(pid),
                );
              });
          });
      });
      return highlighted;
    }
    state.getEdges().forEach((e: any) => {
      if (e.src === startId) highlighted.add(e.tgt);
      if (e.tgt === startId) highlighted.add(e.src);
    });
    return highlighted;
  }
}

// tidy & distribute
export class LayoutManager {
  public state: DiagramState;
  public history: HistoryManager;
  public viewport: Viewport;
  public vhostManager: VHostManager;

  constructor(
    state: DiagramState,
    history: HistoryManager,
    viewport: Viewport,
    vhostManager: VHostManager,
  ) {
    this.state = state;
    this.history = history;
    this.viewport = viewport;
    this.vhostManager = vhostManager;
  }
  equalizeAndNormalize(newHistory: boolean = true) {
    const cmds: Command[] = [];
    const colMap: Record<string, string> = {
      msg: "message",
      pub: "publisher",
      ex: "exchange",
      bi: "binding",
      q: "queue",
      con: "consumer",
    };
    const ROW_GAP = 30,
      TOP_PAD = 40;
    const cols: Partial<Record<keyof typeof X_POS, CommonNodeData[]>> = {};
    (Object.keys(X_POS) as (keyof typeof X_POS)[]).forEach((k) => {
      cols[k] = this.state
        .getNodes()
        .filter((n) => n.type === colMap[k as string] && n.type !== "separator")
        .sort((a, b) => a.y - b.y);
      cols[k].forEach((n: CommonNodeData) => {
        const d = DEFAULTS[n.type];
        if (d) {
          n.w = d.w;
          n.h = d.h;
          n.x = X_POS[k];
        }
      });
      cols[k].forEach((n: CommonNodeData) => {
        cmds.push(
          new UpdateNodeCmd(this.state, n.id, {
            x: n.x,
            y: n.y,
            w: n.w,
            h: n.h,
          }),
        );
      });
    });
    const colPackedH: (arr: CommonNodeData[]) => number = (
      arr: CommonNodeData[],
    ) =>
      arr.length
        ? arr.reduce((s, n) => s + n.h, 0) + ROW_GAP * (arr.length - 1)
        : 0;
    const maxH = Math.max(
      ...Object.values(cols)
        .filter((e) => e != null)
        .map(colPackedH),
      100,
    );
    Object.keys(cols).forEach((k) => {
      const arr = cols[k as keyof typeof cols] || [];
      const c = arr.length;
      if (c !== 0) {
        if (c === 1) arr[0].y = TOP_PAD + (maxH - arr[0].h) / 2;
        else
          arr.forEach((n, index) => {
            n.y = TOP_PAD + index * (maxH / (c - 1)) - n.h / 2;
          });
        arr.forEach((n: CommonNodeData) =>
          cmds.push(
            new UpdateNodeCmd(this.state, n.id, {
              x: n.x,
              y: n.y,
              w: n.w,
              h: n.h,
            }),
          ),
        );
      }
    });
    this.state
      .getNodes()
      .filter((n: any) => n.type === "separator")
      .forEach((sep: any) => {
        sep.h = maxH + 80;
        sep.y = TOP_PAD - 40;
        cmds.push(
          new UpdateNodeCmd(this.state, sep.id, { h: sep.h, y: sep.y }),
        );
      });
    const vhosts = this.state.getNodes().filter((n: any) => n.type === "vhost");
    vhosts.forEach((v: any) => {
      const blocks = this.state
        .getNodes()
        .filter(
          (n: any) =>
            n.vhostId === v.id && n.type !== "vhost" && n.type !== "separator",
        );
      if (blocks && blocks.length > 0) {
        let minX = Infinity,
          minY = Infinity,
          maxX = -Infinity,
          maxY = -Infinity;
        blocks.forEach((b: any) => {
          minX = Math.min(minX, b.x);
          minY = Math.min(minY, b.y);
          maxX = Math.max(maxX, b.x + b.w);
          maxY = Math.max(maxY, b.y + b.h);
        });
        cmds.push(
          new UpdateNodeCmd(this.state, v.id, {
            x: minX - 60,
            y: minY - 60,
            w: maxX - minX + 120,
            h: maxY - minY + 120,
          }),
        );
      } else {
        cmds.push(
          new UpdateNodeCmd(this.state, v.id, {
            w: 600,
            h: 400,
            x: -100,
            y: -100,
          }),
        );
      }
    });
    if (vhosts && vhosts.length === 1) {
      const v = vhosts[0];
      cmds.push(
        new UpdateNodeCmd(this.state, v.id, {
          w: Math.max(v.w, 1200),
          h: Math.max(v.h, 800),
          x: Math.min(v.x, -100),
          y: Math.min(v.y, -100),
        }),
      );
    }
    if (cmds.length > 0) {
      if (newHistory) this.history.execute(new BatchCmd(cmds, this.state));
      else {
        cmds.forEach(cmd => cmd.execute(true))
        this.state.emit("change", { type: "equalizeAndNormalize" })
      }
    }
  }
  tidyDiagram() {
    (Object.keys(X_POS) as (keyof typeof X_POS)[]).forEach((k) => {
      X_POS[k] = {
        msg: -253,
        pub: 50,
        ex: 325,
        bi: 710,
        q: 995,
        con: 1500,
      }[k];
    });
    this.equalizeAndNormalize();
    this.state.getEdges().forEach((e: any) => {
      e.controlPoints = [];
    });
    this.state.emit("change", { type: "tidy" });
    if (this.vhostManager.currentFilter !== "all") {
      const v = this.state.getNode(this.vhostManager.currentFilter);
      if (v) {
        const canvasEl = document.getElementById("canvas") as HTMLDivElement;
        if (canvasEl) {
          const cw = canvasEl.clientWidth,
            ch = canvasEl.clientHeight;
          const newScale = Math.min(
            1,
            Math.min(cw / (v.w + 100), ch / (v.h + 100)),
          );
          this.viewport.scale = Math.max(0.15, Math.min(1, newScale));
          this.viewport.panX =
            (cw - v.w * this.viewport.scale) / 2 - v.x * this.viewport.scale;
          this.viewport.panY =
            (ch - v.h * this.viewport.scale) / 2 - v.y * this.viewport.scale;
          this.viewport.apply();
        }
      }
    } else {
      this.viewport.fitToNodes(this.state.getNodes());
    }
  }
}

// import & export
export class IOManager {
  constructor(
    public state: DiagramState,
    public history: HistoryManager,
    public viewport: Viewport,
    public vhostManager: VHostManager,
  ) { }
  exportJSON() {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            nodes: this.state.getNodes().map((n: any) => n.serialize()),
            edges: this.state.getEdges().map((e: any) => e.serialize()),
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "rabbitmq-diagram.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  exportMarkdown() {
    const rows: string[][] = [];
    this.state
      .getNodes()
      .filter((n: any) => n.type === "message")
      .forEach((msg: any) => {
        GraphUtils.successors(this.state, msg.id)
          .map((id) => this.state.getNode(id))
          .filter((n: any) => n && n.type === "publisher")
          .forEach((pub: any) => {
            GraphUtils.successors(this.state, pub.id)
              .map((id) => this.state.getNode(id))
              .filter((n: any) => n && n.type === "exchange")
              .forEach((ex: any) => {
                GraphUtils.successors(this.state, ex.id)
                  .map((id) => this.state.getNode(id))
                  .filter((n: any) => n && n.type === "binding")
                  .forEach((bind: any) => {
                    const queues = GraphUtils.successors(this.state, bind.id)
                      .map((id) => this.state.getNode(id))
                      .filter((n: any) => n && n.type === "queue");
                    queues.forEach((q: any) => {
                      GraphUtils.successors(this.state, q.id)
                        .map((id) => this.state.getNode(id))
                        .filter((n: any) => n && n.type === "consumer")
                        .forEach((con: any) => {
                          rows.push([
                            `\`${msg.label}\``,
                            pub.label || "",
                            `\`${ex.label}\``,
                            `\`${bind.label}\``,
                            `\`${q.label || q.id}\``,
                            con.label || "",
                          ]);
                        });
                    });
                    if (queues.length === 0) {
                      GraphUtils.successors(this.state, bind.id)
                        .map((id) => this.state.getNode(id))
                        .filter((n: any) => n && n.type === "consumer")
                        .forEach((con: any) => {
                          rows.push([
                            `\`${msg.label}\``,
                            pub.label || "",
                            `\`${ex.label}\``,
                            `\`${bind.label}\``,
                            "`-`",
                            con.label || "",
                          ]);
                        });
                    }
                  });
                GraphUtils.successors(this.state, ex.id)
                  .map((id) => this.state.getNode(id))
                  .filter((n: any) => n && n.type === "queue")
                  .forEach((q: any) => {
                    GraphUtils.successors(this.state, q.id)
                      .map((id) => this.state.getNode(id))
                      .filter((n: any) => n && n.type === "consumer")
                      .forEach((con: any) => {
                        rows.push([
                          `\`${msg.label}\``,
                          pub.label || "",
                          `\`${ex.label}\``,
                          "`#`",
                          `\`${q.label || q.id}\``,
                          con.label || "",
                        ]);
                      });
                  });
              });
          });
      });
    const lines = [
      "| Message (Routing Key) | Publisher | Exchange Name (Domain-Hub) | Binding (Routing Key Pattern) | Queue | Consumer |",
      "| :--- | :--- | :--- | :--- | :--- | :--- |",
      ...rows.map((r) => "| " + r.join(" | ") + " |"),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "rabbitmq-routing.md";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  importFromMarkdown(text: string) {
    const rows = text
      .split(/\n/)
      .map((l) => l.trim())
      .filter((l) => l.startsWith("|"))
      .filter((l) => !l.includes(":---"))
      .slice(1)
      .map((l) =>
        l
          .split("|")
          .slice(1, -1)
          .map((s) => s.trim().replace(/^`|`$/g, "").trim()),
      )
      .filter((r) => r.length >= 6);
    if (!rows.length) throw new Error("No data rows found");
    const domColors = [
      "#4f46e5",
      "#0891b2",
      "#dc2626",
      "#d97706",
      "#65a30d",
      "#ca8a04",
      "#0369a1",
      "#db2777",
      "#7c3aed",
      "#0d9488",
    ];
    const conColors = [
      "#15803d",
      "#7c3aed",
      "#0d9488",
      "#ca8a04",
      "#0369a1",
      "#64748b",
      "#94a3b8",
    ];
    const domainColorMap: Record<string, string> = {},
      conColorMap: Record<string, string> = {};
    let dci = 0,
      cci = 0;
    const getDomainColor = (key: string) => {
      if (!domainColorMap[key])
        domainColorMap[key] = domColors[dci++ % domColors.length];
      return domainColorMap[key];
    };
    const getConColor = (key: string) => {
      if (!conColorMap[key])
        conColorMap[key] = conColors[cci++ % conColors.length];
      return conColorMap[key];
    };
    const msgMap: Record<string, any> = {},
      pubMap: Record<string, any> = {},
      exMap: Record<string, any> = {},
      bindMap: Record<string, any> = {},
      qMap: Record<string, any> = {},
      conMap: Record<string, any> = {};
    const getOrCreate = (
      map: Record<string, any>,
      label: string,
      type: KnownNodeType,
      color: string,
    ) => {
      if (map[label]) return map[label];
      const d = DEFAULTS[type];
      const n = new NodeModel({
        id: this.state.generateId(),
        type,
        x: 0,
        y: 0,
        w: d.w,
        h: d.h,
        label:
          type === "publisher" || type === "consumer"
            ? label
              .split(/[-_\s]+/)
              .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
              .join(" ")
            : label,
        sub: d.sub,
        color,
        rotate: 0,
        vhostId: null,
      });
      map[label] = n;
      return n;
    };
    rows.forEach(
      ([msgLabel, pubLabel, exLabel, bindLabel, qLabel, conLabel]) => {
        const domain = exLabel.split(".")[0];
        const msg = getOrCreate(
          msgMap,
          msgLabel,
          "message",
          getDomainColor(domain),
        );
        const pub = getOrCreate(
          pubMap,
          pubLabel,
          "publisher",
          getDomainColor(domain),
        );
        const ex = getOrCreate(
          exMap,
          exLabel,
          "exchange",
          getDomainColor(domain),
        );
        const bind = getOrCreate(
          bindMap,
          bindLabel + "__" + exLabel,
          "binding",
          getConColor(conLabel),
        );
        bind.label = bindLabel;
        const q = getOrCreate(qMap, qLabel, "queue", getConColor(conLabel));
        const con = getOrCreate(
          conMap,
          conLabel,
          "consumer",
          getConColor(conLabel),
        );
        this.state.addEdge(
          new EdgeModel({
            id: this.state.generateId("e"),
            src: msg.id,
            tgt: pub.id,
            cps: [],
          }),
        );
        this.state.addEdge(
          new EdgeModel({
            id: this.state.generateId("e"),
            src: pub.id,
            tgt: ex.id,
            cps: [],
          }),
        );
        this.state.addEdge(
          new EdgeModel({
            id: this.state.generateId("e"),
            src: ex.id,
            tgt: bind.id,
            cps: [],
          }),
        );
        this.state.addEdge(
          new EdgeModel({
            id: this.state.generateId("e"),
            src: bind.id,
            tgt: q.id,
            cps: [],
          }),
        );
        this.state.addEdge(
          new EdgeModel({
            id: this.state.generateId("e"),
            src: q.id,
            tgt: con.id,
            cps: [],
          }),
        );
      },
    );
    if (
      this.state.getNodes().filter((n: any) => n.type === "vhost").length === 0
    ) {
      const d = DEFAULTS.vhost;
      this.state.addNode(
        new VHostNodeModel({
          id: this.state.generateId(),
          x: 0,
          y: 0,
          w: d.w,
          h: d.h,
          label: "default.vhost",
          sub: "",
          color: "#64748b",
          rotate: 0,
          type: "vhost",
          vhostId: null,
        }),
      );
    }
    this.state.getNodes().forEach((n: any) => {
      if (n.type !== "vhost" && n.type !== "separator") {
        const vhost = this.state
          .getNodes()
          .find((x: any) => x.type === "vhost");
        if (vhost) n.vhostId = vhost.id;
      }
    });
    this.history.reset();
    this.viewport.fitToNodes(this.state.getNodes());
  }
  importDiagram(file: File) {
    const isMarkdown = file.name.endsWith(".md") || file.name.endsWith(".txt");
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        if (isMarkdown) {
          this.importFromMarkdown(e.target?.result as string);
        } else {
          const data = JSON.parse(e.target?.result as string);
          if (!data.nodes || !data.edges) throw new Error("Invalid format");
          this.state.load(data);
          if (
            this.state.getNodes().filter((n: any) => n.type === "vhost")
              .length === 0
          ) {
            const d = DEFAULTS.vhost;
            this.state.addNode(
              new VHostNodeModel({
                id: this.state.generateId(),
                x: 0,
                y: 0,
                w: d.w,
                h: d.h,
                label: "default.vhost",
                sub: "",
                color: "#64748b",
                rotate: 0,
                type: "vhost",
                vhostId: null,
              }),
            );
          }
          this.state.getNodes().forEach((n: any) => {
            if (n.type !== "vhost" && n.type !== "separator") {
              const vhost = this.state
                .getNodes()
                .find((x: any) => x.type === "vhost");
              if (vhost) n.vhostId = vhost.id;
            }
          });
          this.history.reset();
          this.viewport.fitToNodes(this.state.getNodes());
        }
      } catch (err: any) {
        alert("Import failed: " + err.message);
      }
    };
    reader.readAsText(file);
  }
}

// ── 3. View & Rendering ──
export class Renderer {
  public inputHandler!: InputHandler;
  public hoveredId: string | null = null;
  public _hoverRaf: number | null = null;
  public _hoverPendingId: string | null = null;
  public history: HistoryManager;

  constructor(
    public state: DiagramState,
    public selection: SelectionManager,
    public viewport: Viewport,
    public vhostManager: VHostManager,
    history: HistoryManager
  ) {
    this.state.on("change", () => this.render());
    // this.state.on("update", ({ id }: { id: string }) => this.renderNode(id));
    this.selection.on("change", () => this.updateSelection());
    this.vhostManager.on("change", () => this.render());
    this.history = history;
  }
  buildShape(type: string, w: number, h: number, color: string) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", String(w));
    svg.setAttribute("height", String(h));
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.style.cssText = "display:block;overflow:visible";
    const mk = (t: string) => document.createElementNS(ns, t);
    const fill = color + FILL_OP;
    let shape: SVGElement;
    if (type === "publisher" || type === "consumer") {
      const t = Math.min(15, h * 0.26);
      const pts =
        type === "publisher"
          ? [
            [0, 0],
            [w - t, 0],
            [w, h / 2],
            [w - t, h],
            [0, h],
          ]
          : [
            [t, 0],
            [w, 0],
            [w, h],
            [t, h],
            [0, h / 2],
          ];
      const r = Math.min(8, Math.max(2, h * 0.06));
      const off = (a: number[], b: number[], dv: number) => {
        const vx = b[0] - a[0],
          vy = b[1] - a[1],
          L = Math.hypot(vx, vy) || 1;
        return [a[0] + (vx / L) * dv, a[1] + (vy / L) * dv];
      };
      let d = "";
      for (let i = 0; i < pts.length; i++) {
        const cur = pts[i],
          prev = pts[(i - 1 + pts.length) % pts.length],
          next = pts[(i + 1) % pts.length];
        const start = off(cur, prev, r),
          end = off(cur, next, r);
        if (i === 0) d += `M ${start[0].toFixed(2)},${start[1].toFixed(2)}`;
        else d += ` L ${start[0].toFixed(2)},${start[1].toFixed(2)}`;
        d += ` Q ${cur[0].toFixed(2)},${cur[1].toFixed(2)} ${end[0].toFixed(2)},${end[1].toFixed(2)}`;
      }
      d += " Z";
      shape = mk("path");
      shape.setAttribute("d", d);
      shape.setAttribute("stroke-linejoin", "round");
      shape.setAttribute("stroke-linecap", "round");
    } else if (type === "separator") {
      shape = mk("line");
      shape.setAttribute("x1", String(w / 2));
      shape.setAttribute("x2", String(w / 2));
      shape.setAttribute("y1", "1");
      shape.setAttribute("y2", String(h - 1));
      shape.setAttribute("stroke-linecap", "round");
      shape.setAttribute("stroke-dasharray", "6 5");
    } else if (type === "binding") {
      shape = mk("rect");
      shape.setAttribute("x", "1");
      shape.setAttribute("y", "1");
      shape.setAttribute("width", String(w - 2));
      shape.setAttribute("height", String(h - 2));
      shape.setAttribute("rx", "3");
      shape.setAttribute("stroke-dasharray", "5 3");
    } else if (type === "vhost") {
      shape = mk("rect");
      shape.setAttribute("x", "1");
      shape.setAttribute("y", "1");
      shape.setAttribute("width", String(w - 2));
      shape.setAttribute("height", String(h - 2));
      shape.setAttribute("rx", "8");
      shape.setAttribute("fill", color);
      shape.setAttribute("fill-opacity", "0.03");
      shape.setAttribute("stroke", color);
      shape.setAttribute("stroke-width", "2");
      shape.setAttribute("stroke-dasharray", "8 4");
    } else {
      shape = mk("rect");
      shape.setAttribute("x", "1");
      shape.setAttribute("y", "1");
      shape.setAttribute("width", String(w - 2));
      shape.setAttribute("height", String(h - 2));
      shape.setAttribute(
        "rx",
        type === "exchange"
          ? String(h / 3)
          : type === "queue"
            ? String((h - 2) / 2)
            : "4",
      );
    }
    if (type !== "vhost") {
      shape.setAttribute("fill", type === "separator" ? "none" : fill);
      shape.setAttribute("stroke", color);
      shape.setAttribute("stroke-width", "1.5");
    }
    shape.classList.add("node-svg-shape");
    const ring = shape.cloneNode() as SVGElement;
    ring.setAttribute("fill", "none");
    ring.setAttribute("stroke", "#2563eb");
    ring.setAttribute("stroke-width", "2");
    ring.removeAttribute("stroke-dasharray");
    ring.classList.add("sel-ring");
    svg.appendChild(shape);
    svg.appendChild(ring);
    return svg;
  }
  renderNode(n: any) {
    const wrap = document.createElement("div");
    wrap.className = "node-wrap";
    wrap.id = n.id;
    wrap.dataset.type = n.type;
    wrap.style.cssText = `left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px;position:absolute;transform:rotate(${n.rotation}deg) scale(0.88);opacity:0;transition:opacity .14s,transform .14s`;
    requestAnimationFrame(() => {
      wrap.style.transform = `rotate(${n.rotation}deg) scale(1)`;
      wrap.style.opacity = "1";
      // setTimeout(() => {
      //   wrap.style.opacity = "";
      //   wrap.style.transition = "";
      // }, 160);
    });
    if (n.type === "vhost") {
      wrap.style.cursor = "default";
      wrap.style.zIndex = "0";
    } else if (n.type === "separator") {
      wrap.style.cursor = "grab";
    }
    const svgWrap = document.createElement("div");
    svgWrap.className = "node-svg";
    svgWrap.appendChild(this.buildShape(n.type, n.w, n.h, n.color || "#000"));
    wrap.appendChild(svgWrap);
    const lw = document.createElement("div");
    lw.className = "node-lbl";
    lw.style.color = n.color || "#000";
    if (n.type === "vhost") {
      lw.style.justifyContent = "flex-start";
      lw.style.alignItems = "flex-start";
      lw.style.padding = "12px 16px";
      lw.style.fontWeight = "600";
      lw.style.fontSize = "13px";
      lw.style.opacity = "0.7";
      lw.style.pointerEvents = "none";
    }
    if (n.type !== "separator" && n.type !== "vhost") {
      const lm = document.createElement("div");
      lm.className = "node-lbl-main";
      lm.textContent = n.label || "";
      lw.appendChild(lm);
      if (n.subLabel) {
        const ls = document.createElement("div");
        ls.className = "node-lbl-sub";
        ls.textContent = n.subLabel;
        lw.appendChild(ls);
      }
    } else if (n.type === "vhost") {
      const lm = document.createElement("div");
      lm.className = "node-lbl-main";
      lm.textContent = n.label || "";
      lw.appendChild(lm);
    }
    wrap.appendChild(lw);
    const handleContainer = document.createElement("div");
    handleContainer.style.cssText =
      "position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:25";
    wrap.appendChild(handleContainer);
    if (n.type === "separator" || n.type === "vhost") {
      if (n.type === "separator") {
        const rh = document.createElement("div");
        rh.className = "resize-handle sep-resize";
        rh.style.pointerEvents = "all";
        rh.style.position = "absolute";
        rh.addEventListener("pointerdown", (e) =>
          this.inputHandler.startResize(e, n.id),
        );
        handleContainer.appendChild(rh);
      }
    } else {
      const del = document.createElement("div");
      del.className = "delete-btn";
      del.textContent = "✕";
      del.style.pointerEvents = "all";
      del.style.position = "absolute";
      del.style.top = "-8px";
      del.style.right = "-8px";
      del.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        this.inputHandler.history.execute(
          new RemoveNodeCmd(this.inputHandler.state, n.id, this.history),
        );
      });
      handleContainer.appendChild(del);
      const rh = document.createElement("div");
      rh.className = "resize-handle";
      rh.style.bottom = "-5px";
      rh.style.right = "-5px";
      rh.style.pointerEvents = "all";
      rh.style.position = "absolute";
      rh.addEventListener("pointerdown", (e) =>
        this.inputHandler.startResize(e, n.id),
      );
      handleContainer.appendChild(rh);
      const rot = document.createElement("div");
      rot.className = "rotate-handle";
      rot.innerHTML = "↻";
      rot.title = "Drag to rotate";
      rot.style.pointerEvents = "all";
      rot.style.position = "absolute";
      rot.style.top = "-10px";
      rot.style.left = "50%";
      rot.style.transform = "translateX(-50%)";
      rot.addEventListener("pointerdown", (e) => {
        // console.log("rotate")
        this.inputHandler.startRotate(e, n.id)
      });
      handleContainer.appendChild(rot);
    }
    wrap.addEventListener("pointerdown", (e) =>
      this.inputHandler.onNodeDown(e, n.id),
    );
    wrap.addEventListener("pointerenter", () => this.onHoverEnter(n.id));
    wrap.addEventListener("pointerleave", () => this.onHoverLeave());
    const worldEl = document.getElementById("world") as HTMLDivElement;
    if (n.type === "vhost") worldEl.insertBefore(wrap, worldEl.firstChild);
    else worldEl.appendChild(wrap);
    if (this.selection.isSelected(n.id)) wrap.classList.add("selected");
    return wrap;
  }
  render() {
    const worldEl = document.getElementById("world") as HTMLDivElement;
    const svgEl = document.querySelector<SVGSVGElement>("#svg-layer");
    if (!worldEl || !svgEl) return;
    worldEl.querySelectorAll(".node-wrap").forEach((e) => e.remove());
    svgEl
      .querySelectorAll(".edge-path,.edge-hit,.edge-cp-group")
      .forEach((e) => e.remove());
    const filter = this.vhostManager.currentFilter;
    this.state.getNodes().forEach((n: any) => {
      if (filter === "all" || n.id === filter || n.vhostId === filter)
        this.renderNode(n);
    });
    this.renderEdges();
  }
  renderEdges() {
    const svgEl = document.querySelector<SVGSVGElement>("#svg-layer");
    if (!svgEl) return;
    const ns = "http://www.w3.org/2000/svg";
    const filter = this.vhostManager.currentFilter;
    this.state.getEdges().forEach((edge: any) => {
      const src = this.state.getNode(edge.src),
        tgt = this.state.getNode(edge.tgt);
      if (!src || !tgt) return;
      if (
        filter !== "all" &&
        ((src.id !== filter && src.vhostId !== filter) ||
          (tgt.id !== filter && tgt.vhostId !== filter))
      )
        return;
      const sc = { x: src.x + src.w / 2, y: src.y + src.h / 2 },
        tc = { x: tgt.x + tgt.w / 2, y: tgt.y + tgt.h / 2 };
      const horiz = tgt.x > src.x + src.w * 0.5;
      const sp = {
        x: src.x + (horiz ? src.w : src.w / 2),
        y: src.y + (horiz ? src.h / 2 : tc.y > src.y + src.h / 2 ? src.h : 0),
      };
      const ep = {
        x: tgt.x + (horiz ? 0 : tgt.w / 2),
        y: tgt.y + (horiz ? tgt.h / 2 : sc.y > tgt.y + tgt.h / 2 ? tgt.h : 0),
      };
      const dx = ep.x - sp.x,
        dy = ep.y - sp.y,
        tx = Math.max(Math.abs(dx) * 0.5, 60);
      const c1x = sp.x + (horiz ? tx : 0),
        c1y = sp.y + (horiz ? 0 : dy >= 0 ? 40 : -40);
      const c2x = ep.x - (horiz ? tx : 0),
        c2y = ep.y + (horiz ? 0 : dy >= 0 ? -40 : 40);
      const d = `M${sp.x},${sp.y} C${c1x},${c1y} ${c2x},${c2y} ${ep.x},${ep.y}`;
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", d);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", src.color || "#000");
      path.setAttribute("stroke-width", "1.5");
      path.setAttribute("stroke-opacity", "0.72");
      path.setAttribute("marker-end", "url(#arr)");
      path.classList.add("edge-path");
      (path as any).dataset.eid = edge.id;
      const hit = document.createElementNS(ns, "path");
      hit.setAttribute("d", d);
      hit.setAttribute("fill", "none");
      hit.setAttribute("stroke", "transparent");
      hit.setAttribute("stroke-width", "14");
      hit.classList.add("edge-hit");
      (hit as any).dataset.eid = edge.id;
      hit.style.cssText = "cursor:pointer;pointer-events:stroke";
      svgEl.appendChild(path);
      svgEl.appendChild(hit);
      hit.addEventListener("mouseenter", () => {
        path.setAttribute("stroke-width", "2.5");
        path.setAttribute("stroke-opacity", "1");
        path.setAttribute("marker-end", "url(#arr-hi)");
      });
      hit.addEventListener("mouseleave", () => {
        path.setAttribute("stroke-width", "1.5");
        path.setAttribute("stroke-opacity", "0.72");
        path.setAttribute("marker-end", "url(#arr)");
      });
      if (edge.controlPoints.length > 0) {
        const g = document.createElementNS(ns, "g");
        g.classList.add("edge-cp-group");
        edge.controlPoints.forEach((cp: any, ci: number) => {
          const c = document.createElementNS(ns, "circle");
          c.setAttribute("cx", String(cp.x));
          c.setAttribute("cy", String(cp.y));
          c.setAttribute("r", "5");
          c.setAttribute("fill", "#fff");
          c.setAttribute("stroke", "#2563eb");
          c.setAttribute("stroke-width", "1.3");
          c.classList.add("edge-cp");
          c.style.pointerEvents = "all";
          g.appendChild(c);
        });
        svgEl.appendChild(g);
      }
    });
  }
  updateSelection() {
    this.state.getNodes().forEach((n: any) => {
      const el = document.getElementById(n.id);
      if (el) el.classList.toggle("selected", this.selection.isSelected(n.id));
    });
  }
  clearHoverState() {
    if (this._hoverRaf) {
      cancelAnimationFrame(this._hoverRaf);
      this._hoverRaf = null;
    }
    this._hoverPendingId = null;
    this.hoveredId = null;
    const worldEl = document.getElementById("world");
    if (worldEl) worldEl.classList.remove("hover-active");
    this.state.getNodes().forEach((n: any) => {
      const el = document.getElementById(n.id);
      if (el) el.classList.remove("dimmed", "highlighted");
      // if (el) el.classList.add("focused");
    });
    document.querySelectorAll(".edge-path").forEach((p) => {
      p.classList.remove("edge-dimmed", "edge-highlighted");
      (p as SVGPathElement).style.opacity = "";
    });
  }
  onHoverEnter(id: string) {
    const n = this.state.getNode(id);
    if (n && n.type === "vhost") return;
    this._hoverPendingId = id;
    if (this._hoverRaf) return;
    this._hoverRaf = requestAnimationFrame(() => {
      this._hoverRaf = null;
      const tgt = this._hoverPendingId;
      this._hoverPendingId = null;
      if (!tgt) return;
      this.hoveredId = tgt;
      if (
        this.selection.keyboardNavId &&
        this.selection.keyboardNavId !== tgt
      ) {
        const prevEl = document.getElementById(this.selection.keyboardNavId);
        if (prevEl) prevEl.classList.remove("focused");
        this.selection.keyboardNavId = null;
      }
      const connected = GraphUtils.getSmartConnected(this.state, tgt);
      const worldEl = document.getElementById("world");
      if (worldEl) worldEl.classList.add("hover-active");
      this.state.getNodes().forEach((node: any) => {
        if (node.type === "vhost") return;
        const el = document.getElementById(node.id);
        if (el) {
          if (connected.has(node.id)) {
            el.classList.remove("dimmed");
            el.classList.add("highlighted");
          } else {
            el.classList.add("dimmed");
            el.classList.remove("highlighted");
          }
        }
      });
      document.querySelectorAll(".edge-path").forEach((p) => {
        const e = this.state
          .getEdges()
          .find((x: any) => x.id === (p as any).dataset.eid);
        if (!e) return;
        const rel = connected.has(e.src) && connected.has(e.tgt);
        p.classList.toggle("edge-dimmed", !rel);
        p.classList.toggle("edge-highlighted", rel);
      });
    });
  }
  onHoverLeave() {
    if (this.selection.keyboardNavId) {
      const worldEl = document.getElementById("world");
      if (worldEl) worldEl.classList.add("hover-active");
      const connected = GraphUtils.getSmartConnected(
        this.state,
        this.selection.keyboardNavId,
      );
      this.state.getNodes().forEach((n: any) => {
        if (n.type === "vhost") return;
        const el = document.getElementById(n.id);
        if (el) {
          if (connected.has(n.id)) {
            el.classList.remove("dimmed");
            el.classList.add("highlighted");
          } else {
            el.classList.add("dimmed");
            el.classList.remove("highlighted");
          }
        }
      });
      document.querySelectorAll(".edge-path").forEach((p) => {
        const e = this.state
          .getEdges()
          .find((x: any) => x.id === (p as any).dataset.eid);
        if (!e) return;
        const rel = connected.has(e.src) && connected.has(e.tgt);
        p.classList.toggle("edge-dimmed", !rel);
        p.classList.toggle("edge-highlighted", rel);
      });
      return;
    }
    this.clearHoverState();
  }
}

export class InputHandler {
  public panning = false;
  public panStart = { x: 0, y: 0 };
  public panTool = false;
  public spacePan = false;
  public dragId: string | null = null;
  public dragMoved = false;
  public resId: string | null = null;
  public resStart: any = {};
  public rotId: string | null = null;
  public rotStart: any = {};
  public selStart: { x: number; y: number } | null = null;
  public selBox: HTMLDivElement | null = null;
  public pathDragState: any = null;
  public arrowKeys: Record<string, boolean> = {
    ArrowUp: false,
    ArrowDown: false,
    ArrowLeft: false,
    ArrowRight: false,
  };
  public arrowMoved = false;
  public ctrlHeld = false;
  public navRepeatTimeout: any = null;
  public navRepeatInterval: any = null;
  public moveRafId: any = null;
  public dragType: KnownNodeType | "vhost" | null = null;
  public didMove = false;
  public dragGhost: HTMLDivElement | null = null;

  constructor(
    public state: DiagramState,
    public history: HistoryManager,
    public viewport: Viewport,
    public selection: SelectionManager,
    public connectionManager: ConnectionManager,
    public vhostManager: VHostManager,
    public layoutManager: LayoutManager,
    public renderer: Renderer,
    public uiManager: UIManager,
  ) {
    const canvas = document.getElementById("canvas") as HTMLDivElement;
    canvas.addEventListener("pointerdown", this.onCanvasDown.bind(this));
    canvas.addEventListener("wheel", this.onWheel.bind(this), {
      passive: false,
    });
    document.addEventListener("pointermove", this.onPointerMove.bind(this));
    document.addEventListener("pointerup", this.onPointerUp.bind(this));
    document.addEventListener("keydown", this.onKeyDown.bind(this));
    document.addEventListener("keyup", this.onKeyUp.bind(this));

    document
      .querySelectorAll<HTMLButtonElement>(".block-btn")
      .forEach((btn) => {
        btn.addEventListener("pointerdown", (e: PointerEvent) => {
          if (e.button !== 0 && e.pointerType === "mouse") return;
          this.dragType =
            (btn.dataset.blockType as KnownNodeType | "vhost") || null;
          this.didMove = false;
          btn.classList.add("dragging");
          this.dragGhost = document.createElement("div");
          this.dragGhost.style.cssText = `position:fixed;pointer-events:none;z-index:9999;opacity:0.82;transform:translate(-50%,-50%);left:${e.clientX}px;top:${e.clientY}px;`;
          this.dragGhost.innerHTML = btn.querySelector("svg")?.outerHTML || "";
          document.body.appendChild(this.dragGhost);
          btn.setPointerCapture(e.pointerId);
          e.preventDefault();
        });
        btn.addEventListener("pointermove", (e: PointerEvent) => {
          if (!this.dragType || this.dragType !== btn.dataset.blockType) return;
          this.didMove = true;
          if (this.dragGhost) {
            this.dragGhost.style.left = e.clientX + "px";
            this.dragGhost.style.top = e.clientY + "px";
          }
        });
        btn.addEventListener("pointerup", (e: PointerEvent) => {
          if (!this.dragType || this.dragType !== btn.dataset.blockType) return;
          btn.classList.remove("dragging");
          if (this.dragGhost) {
            this.dragGhost.remove();
            this.dragGhost = null;
          }
          if (!this.didMove) {
            this.dragType = null;
            requestAnimationFrame(
              () =>
                this.dragType &&
                this.uiManager.addNode(
                  this.dragType || btn.dataset.blockType || "",
                ),
            );
            return;
          }
          const rect = canvas.getBoundingClientRect();
          if (
            e.clientX >= rect.left &&
            e.clientX <= rect.right &&
            e.clientY >= rect.top &&
            e.clientY <= rect.bottom
          ) {
            this.uiManager.addNode(
              btn.dataset.blockType || "",
              (e.clientX - rect.left - this.viewport.panX) /
              this.viewport.scale,
              (e.clientY - rect.top - this.viewport.panY) / this.viewport.scale,
            );
          }
          this.dragType = null;
        });
      });

    const resizer = document.getElementById("sidebar-resizer");
    let resizerActive = false,
      resizerStartX = 0,
      resizerStartW = 0;
    if (resizer) {
      resizer.addEventListener("pointerdown", (e: PointerEvent) => {
        resizerActive = true;
        resizerStartX = e.clientX;
        resizerStartW = (document.getElementById("sidebar") as HTMLElement)
          .offsetWidth;
        resizer.classList.add("dragging");
        resizer.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      resizer.addEventListener("pointermove", (e: PointerEvent) => {
        if (!resizerActive) return;
        const dx = resizerStartX - e.clientX;
        const raw = resizerStartW + dx;
        const newW = raw < 36 ? 0 : Math.min(280, Math.max(72, raw));
        const sidebar = document.getElementById("sidebar") as HTMLElement;
        sidebar.style.width = newW + "px";
        sidebar.style.overflow = newW === 0 ? "hidden" : "";
      });
      resizer.addEventListener("pointerup", () => {
        resizerActive = false;
        document
          .getElementById("sidebar-resizer")
          ?.classList.remove("dragging");
      });
    }
  }
  isPanActive() {
    return this.panTool || this.spacePan;
  }
  clearActiveInteractions() {
    this.panning = false;
    (document.getElementById("canvas") as HTMLElement).classList.remove(
      "panning",
    );
    this.dragId = null;
    this.resId = null;
    this.rotId = null;
    this.pathDragState = null;
    this.selStart = null;
    if (this.selBox) {
      this.selBox.remove();
      this.selBox = null;
    }
    this.renderer.clearHoverState();
  }
  // represents the start of a drag on a node, edge, or empty canvas. handles selection logic and initiates drag state
  onNodeDown(e: PointerEvent, id: string) {
    // ignore right click for mouse, but allow all touches (including stylus pen right click)
    if (e.button !== 0) return;
    // for touch, if not already connecting or panning, start dragging immediately without changing selection (to allow quick dragging from sidebar)
    if (
      e.pointerType === "touch" &&
      !this.connectionManager.isConnecting &&
      !this.isPanActive()
    ) {
      e.stopPropagation();
      this.dragMoved = false;
      this.dragId = id;
      return;
    }
    // for mouse, always handle selection on pointer down, and then decide whether to start dragging or panning
    e.stopPropagation();
    this.dragMoved = false;
    this.clearActiveInteractions();
    if (e.shiftKey || e.ctrlKey) {
      const nodeEl = document.getElementById(id);
      // toggle selection of the node
      if (nodeEl) {
        if (this.selection.isSelected(id)) {
          // if already selected, deselect it
          nodeEl.classList.remove("selected");
          this.selection.deselect(id);
        } else {
          // if not selected, select it
          nodeEl.classList.add("selected");
          this.selection.select(id, true);
        }
      }
    }
    // if not holding shift or ctrl, select the node if it's not already the only selected node
    if (!this.selection.isSelected(id)) this.selection.select(id);
    // if the node is already the only selected node, do nothing (prevents deselecting and reselecting the same node which can cause issues with some interactions)
    else if (this.selection.getSelected().length === 1)
      this.uiManager.updatePanel();

    // if pan tool is active, start panning instead of dragging the node
    if (this.isPanActive()) {
      this.panning = true;
      this.panStart = {
        x: e.clientX - this.viewport.panX,
        y: e.clientY - this.viewport.panY,
      };
      (document.getElementById("canvas") as HTMLElement).classList.add(
        "panning",
      );
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    // if already connecting, allow dragging the node without changing selection (to allow quick dragging of new nodes onto connections)
    if (this.connectionManager.isConnecting) {
      this.dragId = id;
      return;
    }
    this.dragId = id;

    // store the offset of the pointer from the top-left corner of each selected node, to allow smooth dragging without jumpiness
    this.selection.getSelected().forEach((selId) => {
      const node = this.state.getNode(selId);
      if (node)
        (node as any).dragOffset = {
          x: (e.clientX - this.viewport.panX) / this.viewport.scale - node.x,
          y: (e.clientY - this.viewport.panY) / this.viewport.scale - node.y,
        };
    });
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  startResize(e: PointerEvent, id: string) {
    e.stopPropagation();
    e.preventDefault();
    this.clearActiveInteractions();
    const n = this.state.getNode(id);
    if (!n) return;
    this.resId = id;
    this.resStart = { cx: e.clientX, cy: e.clientY, w: n.w, h: n.h };
    this.dragMoved = false;
    const el = document.getElementById(id);
    if (el) el.classList.add("resizing");
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }
  startRotate(e: PointerEvent, id: string) {
    // console.log("startRotate")
    e.stopPropagation();
    e.preventDefault();
    // this.clearActiveInteractions();
    const n = this.state.getNode(id);
    if (!n) return;
    const el = document.getElementById(id);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2,
      cy = rect.top + rect.height / 2;
    this.rotId = id;
    this.rotStart = {
      cx,
      cy,
      startAngle: Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI),
      startRot: n.rotation || 0,
    };
    el.classList.add("rotating");
    (e.target as HTMLElement).setPointerCapture(e.pointerId);

  }
  onCanvasDown(e: PointerEvent) {
    this.renderer.clearHoverState();
    // middle click or left click + alt or when pan tool is active
    if (
      e.button === 1 ||
      (e.button === 0 && (e.altKey || this.isPanActive()))
    ) {
      this.panning = true;
      this.panStart = {
        x: e.clientX - this.viewport.panX,
        y: e.clientY - this.viewport.panY,
      };
      (document.getElementById("canvas") as HTMLElement).classList.add(
        "panning",
      );
      e.preventDefault();
      return;
    }
    // only start selection box if clicked on empty area, not on nodes or edges
    if (e.button === 0) {
      const canvas = document.getElementById("canvas") as HTMLElement;
      const isEmpty =
        e.target === canvas ||
        e.target === document.getElementById("world") ||
        e.target === document.getElementById("svg-layer") ||
        ((e.target as HTMLElement).closest &&
          (e.target as HTMLElement).closest("#svg-layer") &&
          !(e.target as HTMLElement).closest(".node-wrap"));
      if (isEmpty) {
        if (
          !this.connectionManager.isConnecting &&
          !this.panTool &&
          !this.spacePan &&
          e.pointerType !== "touch"
        ) {
          const rect = canvas.getBoundingClientRect();
          this.selStart = { x: e.clientX - rect.left, y: e.clientY - rect.top };
          if (!(e as MouseEvent).ctrlKey && !(e as MouseEvent).shiftKey)
            this.selection.clear();
          e.preventDefault();
          return;
        }
        if (this.connectionManager.isConnecting && this.connectionManager.src)
          this.connectionManager.cancel();
        else this.selection.clear();
      }
    }
  }
  onWheel(e: WheelEvent) {
    e.preventDefault();
    const r = (
      document.getElementById("canvas") as HTMLElement
    ).getBoundingClientRect();
    this.viewport.zoom(
      e.deltaY > 0 ? -0.08 : 0.08,
      e.clientX - r.left,
      e.clientY - r.top,
    );
  }
  onPointerMove(e: PointerEvent) {
    // if selection box is active, update its size and the selection of nodes within it
    if (this.selStart && !this.panning) {
      const rect = (
        document.getElementById("canvas") as HTMLElement
      ).getBoundingClientRect();
      const curX = e.clientX - rect.left,
        curY = e.clientY - rect.top;
      if (!this.selBox) {
        this.selBox = document.createElement("div");
        this.selBox.className = "selection-box";
        (document.getElementById("canvas") as HTMLElement).appendChild(
          this.selBox,
        );
      }
      const left = Math.min(this.selStart.x, curX),
        top = Math.min(this.selStart.y, curY),
        width = Math.abs(curX - this.selStart.x),
        height = Math.abs(curY - this.selStart.y);
      this.selBox.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px;display:block`;
      const selWL = (left - this.viewport.panX) / this.viewport.scale,
        selWT = (top - this.viewport.panY) / this.viewport.scale;
      const selWR = (left + width - this.viewport.panX) / this.viewport.scale,
        selWB = (top + height - this.viewport.panY) / this.viewport.scale;
      this.selection.selectedIds.clear();
      this.state.getNodes().forEach((n: any) => {
        const el = document.getElementById(n.id);
        if (!el) return;
        const intersects =
          n.x < selWR && n.x + n.w > selWL && n.y < selWB && n.y + n.h > selWT;
        el.classList.toggle("selected", intersects);
        if (intersects) this.selection.selectedIds.add(n.id);
      });
      this.selection.emit("change", { type: "selectionBox", box: { left, top, width, height } });
      return;
    }

    // if dragging a control point of an edge, update the position of that control point (and create it if it doesn't exist yet because we just started dragging)
    if (this.pathDragState) {
      e.preventDefault();
      if (
        Math.hypot(
          e.clientX - this.pathDragState.startX,
          e.clientY - this.pathDragState.startY,
        ) > 4
      ) {
        const r = (
          document.getElementById("canvas") as HTMLElement
        ).getBoundingClientRect();
        const wx =
          (e.clientX - r.left - this.viewport.panX) / this.viewport.scale,
          wy = (e.clientY - r.top - this.viewport.panY) / this.viewport.scale;
        const edgeObj = this.state
          .getEdges()
          .find((x: any) => x.id === this.pathDragState.edgeId);
        if (!edgeObj) return;

        if (this.pathDragState.spawned) {
          if (edgeObj.controlPoints[this.pathDragState.cpIdx] !== undefined)
            edgeObj.controlPoints[this.pathDragState.cpIdx] = { x: wx, y: wy };
        } else {
          this.pathDragState.spawned = true;
          edgeObj.controlPoints.splice(this.pathDragState.insertIdx, 0, {
            x: wx,
            y: wy,
          });
          this.pathDragState.cpIdx = this.pathDragState.insertIdx;
        }
        this.state.emit("change", { type: "updateEdge", edge: edgeObj });
      }
      return;
    }

    // if middle-click dragging or space+left-click dragging, pan the viewport
    if (this.panning) {
      this.viewport.pan(
        e.clientX - this.panStart.x - this.viewport.panX,
        e.clientY - this.panStart.y - this.viewport.panY,
      );
      return;
    }

    // if dragging a rotate handle, calculate the new rotation based on the angle between the center of the node and the current pointer position, and update the node's rotation 
    if (this.rotId) {
      this.dragMoved = true;
      const n = this.state.getNode(this.rotId);
      if (!n) return;
      // const rect = document.getElementById(this.rotId)!.getBoundingClientRect();
      // const cx = rect.left + rect.width / 2,
      //   cy = rect.top + rect.height / 2;
      const a = Math.atan2(e.clientY - this.rotStart.cy, e.clientX - this.rotStart.cx) * (180 / Math.PI);
      let r = this.rotStart.startRot + (a - this.rotStart.startAngle);
      if ((e as MouseEvent).shiftKey) r = Math.round(r / 15) * 15;

      this.state.updateNode(this.rotId, { rotate: Math.round(r) }, true);      
      // this.renderer.renderNode(this.state.nodes.get(this.rotId))
      // this.state.emit("change", { type: "dragging rotation point", id: this.rotId })
      return;
    }

    // if dragging a resize handle, calculate the new width and height based on the distance dragged from the original pointer down position, and update the node's size
    if (this.resId) {
      this.dragMoved = true;
      const n = this.state.getNode(this.resId);
      if (!n) return;
      const dx = (e.clientX - this.resStart.cx) / this.viewport.scale,
        dy = (e.clientY - this.resStart.cy) / this.viewport.scale;
      const newData: any = {};
      if (n.type === "separator")
        newData.h = Math.max(20, this.resStart.h + dy);
      else {
        newData.w = Math.max(60, this.resStart.w + dx);
        newData.h = Math.max(30, this.resStart.h + dy);
      }
      this.state.updateNode(this.resId, newData, true);
      // this.history.execute(new UpdateNodeCmd(this.state, this.resId, newData));
      return;
    }

    // if dragging a node, update the position of all selected nodes based on the distance dragged from the original pointer down position, maintaining the offset of the pointer from each node to allow smooth dragging without jumpiness. if currently connecting, also update the potential connection line to follow the dragged node
    if (this.dragId && !this.connectionManager.isConnecting) {
      this.dragMoved = true;
      // const cmds: Command[] = [];
      this.selection.getSelected().forEach((id) => {
        const node = this.state.getNode(id);
        if (node) {
          if (!(node as any).dragOffset)
            (node as any).dragOffset = {
              x:
                (e.clientX - this.viewport.panX) / this.viewport.scale - node.x,
              y:
                (e.clientY - this.viewport.panY) / this.viewport.scale - node.y,
            };
          // cmds.push(
          this.state.updateNode(id, {
            x:
              (e.clientX - this.viewport.panX) / this.viewport.scale -
              (node as any).dragOffset.x,
            y:
              (e.clientY - this.viewport.panY) / this.viewport.scale -
              (node as any).dragOffset.y,
          }, true)
          // );
        }
      });
      // if (cmds.length > 0) this.history.execute(new BatchCmd(cmds, this.state));
      return;
    }
  }

  onPointerUp(e: PointerEvent) {
    // clear any active interactions (dragging, resizing, rotating, selection box)
    if (this.dragId || this.resId || this.rotId || this.pathDragState)
      this.renderer.clearHoverState();

    // represents the end of dragging a control point of an edge. if it was moved enough to count as a drag, save the new position. if it was newly created for this drag and not moved enough to count as a drag, remove it
    if (this.pathDragState) {
      if (!this.pathDragState.spawned)
        this.history.execute(
          new RemoveEdgeCmd(this.state, this.pathDragState.edgeId),
        );
      this.pathDragState = null;
      return;
    }

    // if selection box is active, clear it and finalize the selection of nodes within it 
    if (this.selStart && e.button === 0) {
      if (this.selBox) {
        this.selBox.remove();
        this.selBox = null;
      }
      this.selStart = null;
      return;
    }

    // ignore if released a different button than we started dragging with (e.g. right click release after left click drag), 
    if (e.button !== 0 && e.button !== 1) return;

    // if middle-click dragging or space+left-click dragging, end panning
    if (this.panning) {
      this.panning = false;
      (document.getElementById("canvas") as HTMLElement).classList.remove(
        "panning",
      );
      this.dragId = null;
      this.resId = null;
      return;
    }

    // if dragging a rotate handle but didn't move enough to count as a drag, revert the rotation to avoid small accidental rotations from misclicks. otherwise save the new rotation
    if (this.rotId) {
      if (this.dragMoved)
        this.history.execute(new UpdateNodeCmd(this.state, this.rotId, { rotation: this.state.nodes.get(this.rotId)?.rotation}));
      const el = document.getElementById(this.rotId);
      if (el) el.classList.remove("rotating");
      this.rotId = null;
      return;
    }

    // if dragging a resize handle but didn't move enough to count as a drag, revert the size to avoid small accidental resizes from misclicks. otherwise save the new size
    if (this.resId) {
      if (this.dragMoved)
        this.history.execute(new UpdateNodeCmd(this.state, this.resId, {}));
      this.resId = null;
      return;
    }

    // if we were dragging to connect nodes and ended on another node, validate and create the connection if valid, otherwise cancel the connection. if we were dragging to connect nodes but ended on empty space, cancel the connection.
    if (this.connectionManager.isConnecting && this.dragId) {
      if (!this.dragMoved) {
        const res = this.connectionManager.validateAndCreate(this.dragId);
        if (!res)
          this.uiManager.toast("Cannot connect blocks in different vhosts!");
        else if (res) this.history.execute(new AddEdgeCmd(this.state, res));
      }
      this.dragId = null;
      return;
    }

    // if dragging a node but didn't move enough to count as a drag, just select that node without changing the position. if we were dragging a node and did move it enough to count as a drag, save the new position. in either case, end the drag.
    if (this.dragId) {
      if (this.dragMoved) {
        if (this.connectionManager.isConnecting)
          this.connectionManager.cancel();
        this.selection.getSelected().forEach((id) => {
          const n = this.state.getNode(id);
          if (n) {
            delete (n as any).dragOffset;
            this.vhostManager.reassignNode(n);
          }
        });
      } else this.selection.select(this.dragId);
      this.dragId = null;
    }
  }


  onKeyDown(e: KeyboardEvent) {
    if (e.repeat) return;
    const typing =
      document.activeElement?.tagName === "INPUT" ||
      document.activeElement?.tagName === "TEXTAREA";
    if (e.key === "Escape") {
      this.renderer.clearHoverState();
      if (this.connectionManager.isConnecting) this.connectionManager.cancel();
      else this.selection.clear();
    }
    if (!typing && e.key === " " && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      this.spacePan = true;
      document.body.classList.add("space-pan");
    }
    if (!typing && e.key.toLowerCase() === "h" && !e.ctrlKey && !e.metaKey) {
      this.panTool = !this.panTool;
      document
        .getElementById("btn-pan")
        ?.classList.toggle("active", this.panTool);
      (document.getElementById("canvas") as HTMLElement).classList.toggle(
        "pan-tool",
        this.panTool,
      );
    }
    if (!typing && e.key.toLowerCase() === "c" && !e.ctrlKey && !e.metaKey) {
      if (this.connectionManager.isConnecting) this.connectionManager.cancel();
      else {
        this.connectionManager.start(
          this.selection.keyboardNavId || this.selection.getSelected()[0],
        );
        this.uiManager.toast(
          "Click source node → click target node. ESC to cancel.",
        );
      }
    }
    if (!typing && e.key.toLowerCase() === "t" && !e.ctrlKey && !e.metaKey)
      this.layoutManager.tidyDiagram();
    if (!typing && e.key === "0" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      this.viewport.fitToNodes(this.state.getNodes());
    }
    if (!typing && e.key.toLowerCase() === "e" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      this.uiManager.ioManager.exportJSON();
    }
    if (!typing && e.key.toLowerCase() === "m" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      this.uiManager.ioManager.exportMarkdown();
    }
    if (!typing && e.key.toLowerCase() === "a" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      this.uiManager.openRouteModal();
    }
    if (!typing && e.key.toLowerCase() === "i" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      document.getElementById("import-input")?.click();
    }
    if (!typing && e.key.toLowerCase() === "s" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      this.uiManager.toggleTheme();
    }
    if (!typing && (e.key === "+" || e.key === "=")) {
      e.preventDefault();
      this.viewport.zoom(0.1);
    }
    if (!typing && e.key === "-") {
      e.preventDefault();
      this.viewport.zoom(-0.1);
    }
    if (e.key === "Tab" && !typing) {
      e.preventDefault();
      const sb = document.getElementById("sidebar") as HTMLElement;
      const collapsed =
        sb.style.width === "0px" || parseInt(sb.style.width || "92") < 10;
      sb.style.width = collapsed ? "92px" : "0px";
      sb.style.overflow = collapsed ? "" : "hidden";
    }
    if (
      !typing &&
      (e.key === "Delete" || e.key === "Backspace") &&
      this.selection.getSelected().length > 0
    ) {
      e.preventDefault();
      this.selection
        .getSelected()
        .forEach((id) =>
          this.history.execute(new RemoveNodeCmd(this.state, id, this.history)),
        );
      this.selection.clear();
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      if (!this.ctrlHeld) {
        this.ctrlHeld = true;
        if (this.selection.keyboardNavId && !this.selection.lockedPathId)
          this.selection.lockedPathId = this.selection.keyboardNavId;
      }
      if (!e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        this.history.undo();
      }
      if (
        e.key.toLowerCase() === "y" ||
        (e.key.toLowerCase() === "z" && e.shiftKey)
      ) {
        e.preventDefault();
        this.history.redo();
      }
    }
    if (
      !typing &&
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)
    ) {
      e.preventDefault();
      if (!this.arrowKeys[e.key]) {
        this.arrowKeys[e.key] = true;
        this.startMovement();
      }
    }
    if (!typing && (e.key === "PageUp" || e.key === "PageDown")) {
      e.preventDefault();
      const select = document.getElementById(
        "vhost-filter",
      ) as HTMLSelectElement;
      if (!select) return;
      const options = Array.from(select.options);
      const currentIndex = select.selectedIndex;
      select.selectedIndex =
        e.key === "PageDown"
          ? (currentIndex + 1) % options.length
          : (currentIndex - 1 + options.length) % options.length;
      this.vhostManager.setFilter(select.value);
    }
  }
  onKeyUp(e: KeyboardEvent) {
    if (!e.ctrlKey && !e.metaKey) {
      this.ctrlHeld = false;
      this.selection.lockedPathId = null;
    }
    if (e.key === " ") {
      this.spacePan = false;
      document.body.classList.remove("space-pan");
      if (this.panning && !this.panTool) {
        this.panning = false;
        (document.getElementById("canvas") as HTMLElement).classList.remove(
          "panning",
        );
      }
    }
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      this.arrowKeys[e.key] = false;
      if (
        !this.arrowKeys.ArrowUp &&
        !this.arrowKeys.ArrowDown &&
        !this.arrowKeys.ArrowLeft &&
        !this.arrowKeys.ArrowRight
      )
        this.stopMovement();
    }
  }
  startMovement() {
    this.performMovementStep();
    if (this.selection.getSelected().length > 0) {
      if (!this.moveRafId)
        this.moveRafId = requestAnimationFrame(this.animateMovement.bind(this));
    } else {
      this.clearNavTimers();
      this.navRepeatTimeout = setTimeout(() => {
        this.navRepeatInterval = setInterval(
          this.performMovementStep.bind(this),
          150,
        );
      }, 400);
    }
  }
  animateMovement() {
    this.performMovementStep();
    if (
      this.arrowKeys.ArrowUp ||
      this.arrowKeys.ArrowDown ||
      this.arrowKeys.ArrowLeft ||
      this.arrowKeys.ArrowRight
    )
      this.moveRafId = requestAnimationFrame(this.animateMovement.bind(this));
  }
  stopMovement() {
    this.clearNavTimers();
    if (this.moveRafId) {
      cancelAnimationFrame(this.moveRafId);
      this.moveRafId = null;
    }
    this.arrowMoved = false;
  }
  clearNavTimers() {
    if (this.navRepeatTimeout) {
      clearTimeout(this.navRepeatTimeout);
      this.navRepeatTimeout = null;
    }
    if (this.navRepeatInterval) {
      clearInterval(this.navRepeatInterval);
      this.navRepeatInterval = null;
    }
  }
  performMovementStep() {
    let dx = 0,
      dy = 0;
    const step = 2;
    if (this.arrowKeys.ArrowLeft) dx -= step;
    if (this.arrowKeys.ArrowRight) dx += step;
    if (this.arrowKeys.ArrowUp) dy -= step;
    if (this.arrowKeys.ArrowDown) dy += step;
    if (dx === 0 && dy === 0) return;
    if (this.selection.getSelected().length > 0) {
      this.arrowMoved = true;
      const cmds: Command[] = [];
      this.selection.getSelected().forEach((id) => {
        const n = this.state.getNode(id);
        if (n)
          cmds.push(
            new UpdateNodeCmd(
              this.state,
              id,
              // { x: n.x, y: n.y },
              { x: n.x + dx, y: n.y + dy },
            ),
          );
      });
      if (cmds.length > 0) this.history.execute(new BatchCmd(cmds, this.state));
    } else {
      let dir: string | null = null;
      if (dx !== 0 && dy !== 0)
        dir =
          Math.abs(dx) >= Math.abs(dy)
            ? dx < 0
              ? "left"
              : "right"
            : dy < 0
              ? "up"
              : "down";
      else if (dx !== 0) dir = dx < 0 ? "left" : "right";
      else dir = dy < 0 ? "up" : "down";
      const q = this.state.getNodes();
      if (!q) return;
      if (!this.selection.keyboardNavId && q.length > 0) {
        let best = q[0];
        for (const n of q) {
          if (
            n.x + n.w / 2 > best.x + best.w / 2 ||
            (Math.abs(n.x + n.w / 2 - (best.x + best.w / 2)) < 10 &&
              n.y < best.y)
          )
            best = n;
        }
        this.selection.keyboardNavId = best.id as string;
        const el = document.getElementById(this.selection.keyboardNavId);
        if (el) el.classList.add("focused");
      }
      if (this.selection.keyboardNavId) {
        if (this.ctrlHeld) {
          const anchor =
            this.selection.lockedPathId || this.selection.keyboardNavId;
          const connected = GraphUtils.getSmartConnected(this.state, anchor);
          const connectedNodes = this.state
            .getNodes()
            .filter(
              (n: any) =>
                connected.has(n.id) &&
                n.id !== this.selection.keyboardNavId &&
                n.type !== "separator",
            );
          const cur = this.state.getNode(this.selection.keyboardNavId);
          if (!cur) return;
          let best: any = null,
            bestScore = Infinity;
          connectedNodes.forEach((n: any) => {
            const nx = n.x + n.w / 2,
              ny = n.y + n.h / 2,
              cx = cur.x + cur.w / 2,
              cy = cur.y + cur.h / 2,
              ddx = nx - cx,
              ddy = ny - cy;
            let score = Infinity;
            if (dir === "right" && ddx > 10) score = ddx + Math.abs(ddy) * 0.4;
            if (dir === "left" && ddx < -10) score = -ddx + Math.abs(ddy) * 0.4;
            if (dir === "down" && ddy > 10) score = ddy + Math.abs(ddx) * 0.4;
            if (dir === "up" && ddy < -10) score = -ddy + Math.abs(ddx) * 0.4;
            if (score < bestScore) {
              bestScore = score;
              best = n;
            }
          });
          if (best) {
            const prevEl = document.getElementById(
              this.selection.keyboardNavId,
            );
            if (prevEl) prevEl.classList.remove("focused");
            this.selection.keyboardNavId = best.id;
            const el = document.getElementById(best.id);
            if (el) el.classList.add("focused");
          }
        } else {
          const current = this.state.getNode(this.selection.keyboardNavId)!;
          const cx = current.x + current.w / 2,
            cy = current.y + current.h / 2;
          const candidates = this.state
            .getNodes()
            .filter((n: any) => n.id !== this.selection.keyboardNavId);
          let verticalCandidates = candidates.filter(
            (n: any) => Math.abs(n.x + n.w / 2 - cx) < 60,
          );
          if (verticalCandidates.length === 0) verticalCandidates = candidates;
          if (dir === "up") {
            verticalCandidates = verticalCandidates
              .filter((n: any) => n.y + n.h / 2 < cy)
              .sort((a: any, b: any) => b.y + b.h / 2 - (a.y + a.h / 2));
          } else if (dir === "down") {
            verticalCandidates = verticalCandidates
              .filter((n: any) => n.y + n.h / 2 > cy)
              .sort((a: any, b: any) => a.y + a.h / 2 - (b.y + b.h / 2));
          } else if (dir === "left") {
            verticalCandidates = verticalCandidates
              .filter((n: any) => n.x + n.w / 2 < cx)
              .sort((a: any, b: any) => b.x + b.w / 2 - (a.x + a.w / 2));
          } else {
            verticalCandidates = verticalCandidates
              .filter((n: any) => n.x + n.w / 2 > cx)
              .sort((a: any, b: any) => a.x + a.w / 2 - (b.x + b.w / 2));
          }
          if (verticalCandidates.length > 0) {
            const prevEl = document.getElementById(
              this.selection.keyboardNavId,
            );
            if (prevEl) prevEl.classList.remove("focused");
            this.selection.keyboardNavId = verticalCandidates[0].id;
            const el = document.getElementById(
              this.selection.keyboardNavId ?? "",
            );
            if (el) el.classList.add("focused");
          }
        }
      }
    }
  }
}

export class UIManager {
  public isDark = true;
  public toastT: any = null;
  constructor(
    public state: DiagramState,
    public selection: SelectionManager,
    public history: HistoryManager,
    public vhostManager: VHostManager,
    public layoutManager: LayoutManager,
    public ioManager: IOManager,
  ) {
    document
      .getElementById("btn-undo")
      ?.addEventListener("click", () => this.history.undo());
    document
      .getElementById("btn-redo")
      ?.addEventListener("click", () => this.history.redo());
    document
      .getElementById("btn-add-route")
      ?.addEventListener("click", () => this.openRouteModal());
    document
      .getElementById("btn-tidy")
      ?.addEventListener("click", () => this.layoutManager.tidyDiagram());
    document
      .getElementById("btn-export-json")
      ?.addEventListener("click", () => this.ioManager.exportJSON());
    document
      .getElementById("btn-export-md")
      ?.addEventListener("click", () => this.ioManager.exportMarkdown());
    document
      .getElementById("btn-import")
      ?.addEventListener("click", () =>
        document.getElementById("import-input")?.click(),
      );
    document
      .getElementById("import-input")
      ?.addEventListener("change", (e: Event) => {
        const target = e.target as HTMLInputElement;
        if (target.files && target.files[0]) {
          this.ioManager.importDiagram(target.files[0]);
          target.value = "";
        }
      });
    document.getElementById("btn-clear")?.addEventListener("click", () => {
      if (this.state.getNodes().length && confirm("Clear all?")) {
        this.state.clear();
        this.history.reset();
      }
    });
    document
      .getElementById("btn-theme")
      ?.addEventListener("click", () => this.toggleTheme());
    document
      .getElementById("vhost-filter")
      ?.addEventListener("change", (e: Event) =>
        this.vhostManager.setFilter((e.target as HTMLSelectElement).value),
      );
    document
      .getElementById("panel-close")
      ?.addEventListener("click", () => this.selection.clear());
    document
      .getElementById("zb-out")
      ?.addEventListener("click", () =>
        (window as any).app.viewport.zoom(-0.1),
      );
    document
      .getElementById("zb-in")
      ?.addEventListener("click", () => (window as any).app.viewport.zoom(0.1));
    document
      .getElementById("zb-fit")
      ?.addEventListener("click", () =>
        (window as any).app.viewport.fitToNodes(
          (window as any).app.state.getNodes(),
        ),
      );
    this.state.on("change", () => this.updateStats());
    this.selection.on("change", () => this.updatePanel());
    this.history.on("change", () => this.updateHistoryButtons());
    this.vhostManager.on("change", () => this.updateVhostFilter());
    this.setupRouteModal();
  }
  toggleTheme() {
    this.isDark = !this.isDark;
    document.body.classList.toggle("dark", this.isDark);
    const btn = document.getElementById("btn-theme");
    if (btn) {
      btn.innerHTML = this.isDark
        ? '<svg width="12" height="12" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="2.5" stroke="currentColor" stroke-width="1.3"/><path d="M6 1v1M6 10v1M1 6h1M10 6h1M2.5 2.5l.7.7M8.8 8.8l.7.7M2.5 9.5l.7-.7M8.8 3.2l.7-.7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg> Light'
        : '<svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M10 6.5A4.5 4.5 0 015.5 2c0-.28.03-.55.07-.82A4.5 4.5 0 1010 6.5z" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg> Dark';
    }
  }
  updateHistoryButtons() {
    const undoBtn = document.getElementById("btn-undo") as HTMLButtonElement,
      redoBtn = document.getElementById("btn-redo") as HTMLButtonElement;
    if (undoBtn) undoBtn.disabled = !this.history.canUndo();
    if (redoBtn) redoBtn.disabled = !this.history.canRedo();
  }
  updateVhostFilter() {
    const select = document.getElementById("vhost-filter") as HTMLSelectElement;
    if (!select) return;
    select.innerHTML = "";
    const vhosts = this.state
      .getNodes()
      .filter((n: any) => n.type === "vhost")
      .map((n: any) => n.serialize());
    if (vhosts.length === 1) {
      const opt = document.createElement("option");
      opt.value = vhosts[0].id;
      opt.textContent = vhosts[0].label || vhosts[0].id;
      select.appendChild(opt);
      select.value = vhosts[0].id;
    } else {
      const allOpt = document.createElement("option");
      allOpt.value = "all";
      allOpt.textContent = "All Vhosts";
      select.appendChild(allOpt);
      vhosts.forEach((v: any) => {
        const opt = document.createElement("option");
        opt.value = v.id;
        opt.textContent = v.label || v.id;
        select.appendChild(opt);
      });
      select.value =
        this.vhostManager.currentFilter === "all"
          ? "all"
          : vhosts.find((v: any) => v.id === this.vhostManager.currentFilter)
            ? this.vhostManager.currentFilter
            : "all";
    }
  }
  updateStats() {
    const panel = document.getElementById("stats-panel");
    if (!panel) return;
    if (document.getElementById("panel")?.classList.contains("visible")) {
      panel.style.display = "none";
      return;
    }
    panel.style.display = "block";
    let filteredNodes = this.state.getNodes();
    if (this.vhostManager.currentFilter !== "all")
      filteredNodes = filteredNodes.filter(
        (n: any) =>
          n.id === this.vhostManager.currentFilter ||
          n.vhostId === this.vhostManager.currentFilter,
      );
    const counts: Record<string, number> = {
      message: 0,
      publisher: 0,
      exchange: 0,
      binding: 0,
      queue: 0,
      consumer: 0,
      separator: 0,
      vhost: 0,
    };
    filteredNodes.forEach((n: any) => {
      if (counts[n.type] !== undefined) counts[n.type]++;
    });
    let paths = 0;
    const filteredIds = new Set(filteredNodes.map((n: any) => n.id));
    filteredNodes
      .filter((n: any) => n.type === "message")
      .forEach((msg: any) => {
        GraphUtils.successors(this.state, msg.id)
          .filter(
            (id) =>
              filteredIds.has(id) &&
              this.state.getNode(id)?.type === "publisher",
          )
          .forEach((pubId) => {
            GraphUtils.successors(this.state, pubId)
              .filter(
                (id) =>
                  filteredIds.has(id) &&
                  this.state.getNode(id)?.type === "exchange",
              )
              .forEach((exId) => {
                GraphUtils.successors(this.state, exId)
                  .filter(
                    (id) =>
                      filteredIds.has(id) &&
                      this.state.getNode(id)?.type === "binding",
                  )
                  .forEach((bId) => {
                    GraphUtils.successors(this.state, bId)
                      .filter(
                        (id) =>
                          filteredIds.has(id) &&
                          this.state.getNode(id)?.type === "queue",
                      )
                      .forEach((qId) => {
                        const cons = GraphUtils.successors(
                          this.state,
                          qId,
                        ).filter(
                          (id) =>
                            filteredIds.has(id) &&
                            this.state.getNode(id)?.type === "consumer",
                        );
                        paths += cons.length;
                      });
                  });
              });
          });
      });
    const typeColors: Record<string, string> = {
      message: "#db2877",
      publisher: "#4f46e5",
      exchange: "#d97706",
      binding: "#475569",
      queue: "#d97706",
      consumer: "#15803d",
      vhost: "#64748b",
    };
    const typeLabels: Record<string, string> = {
      message: "Messages",
      publisher: "Publishers",
      exchange: "Exchanges",
      binding: "Bindings",
      queue: "Queues",
      consumer: "Consumers",
      vhost: "VHosts",
    };
    let html = "";
    if (this.vhostManager.currentFilter !== "all") {
      const vhost = this.state.getNode(this.vhostManager.currentFilter);
      if (vhost)
        html += `<div class="stat-section">VHost: ${vhost.label || vhost.id}</div>`;
    }
    [
      "message",
      "publisher",
      "exchange",
      "binding",
      "queue",
      "consumer",
      "vhost",
    ].forEach((t) => {
      if (counts[t] !== 0)
        html += `<div class="stat-row"><span class="stat-label"><span class="stat-dot" style="background:${typeColors[t]}"></span>${typeLabels[t]}</span><span class="stat-val">${counts[t]}</span></div>`;
    });
    if (paths > 0)
      html += `<div class="stat-section">Routing</div><div class="stat-row"><span class="stat-label">Complete paths</span><span class="stat-val">${paths}</span></div>`;
    html += `<div class="stat-section">Canvas</div><div class="stat-row"><span class="stat-label">Total blocks</span><span class="stat-val">${filteredNodes.filter((n: any) => n.type !== "separator" && n.type !== "vhost").length}</span></div>`;
    const filteredEdges = this.state
      .getEdges()
      .filter((e: any) => filteredIds.has(e.src) && filteredIds.has(e.tgt));
    html += `<div class="stat-row"><span class="stat-label">Connections</span><span class="stat-val">${filteredEdges.length}</span></div>`;
    const contentEl = document.getElementById("stats-content");
    if (contentEl) contentEl.innerHTML = html;
  }
  updatePanel() {
    const id = this.selection.getSelected()[0];
    const panel = document.getElementById("panel");
    if (!id || !panel) {
      panel?.classList.remove("visible");
      return;
    }
    const n = this.state.getNode(id);
    if (!n) return;
    panel.classList.add("visible");
    const titleEl = document.getElementById("panel-title");
    if (titleEl)
      titleEl.textContent = n.type.charAt(0).toUpperCase() + n.type.slice(1);

    const f: NodeProps = {
      message: { label: true, sub: false, rotate: true, resize: true },
      publisher: { label: true, sub: false, rotate: true, resize: true },
      exchange: { label: true, sub: false, rotate: true, resize: true },
      binding: { label: true, sub: false, rotate: false, resize: true },
      queue: { label: true, sub: false, rotate: false, resize: true },
      consumer: { label: true, sub: false, rotate: true, resize: true },
      separator: { label: false, sub: false, rotate: false, resize: true },
      dlq: { label: false, sub: false, rotate: false, resize: true },
      vhost: { label: true, sub: false, rotate: false, resize: false },
    }[n.type];

    const setVis = (elId: string, show: boolean) => {
      const el = document.getElementById(elId);
      if (el && el.closest(".pr"))
        (el.closest(".pr") as HTMLElement).style.display = show ? "" : "none";
    };
    setVis("pp-label", f.label);
    setVis("pp-sub", f.sub);
    setVis("pp-rot", f.rotate);
    setVis("pp-w", f.resize);
    setVis("pp-h", f.resize);
    const vhostRow = document.getElementById("pr-vhost");
    if (n.type !== "separator" && n.type !== "vhost") {
      if (vhostRow) vhostRow.style.display = "";
      const select = document.getElementById("pp-vhost") as HTMLSelectElement;
      if (select) {
        select.innerHTML = "";
        this.state
          .getNodes()
          .filter((node: any) => node.type === "vhost")
          .forEach((v: any) => {
            const opt = document.createElement("option");
            opt.value = v.id;
            opt.textContent = v.label || v.id;
            if (v.id === n.vhostId) opt.selected = true;
            select.appendChild(opt);
          });
      }
    } else {
      if (vhostRow) vhostRow.style.display = "none";
    }
    if (f.label) {
      const el = document.getElementById("pp-label") as HTMLInputElement;
      if (el) el.value = n.label || "";
    }
    if (f.sub) {
      const el = document.getElementById("pp-sub") as HTMLInputElement;
      if (el) el.value = n.subLabel || "";
    }
    if (f.rotate) {
      const el = document.getElementById("pp-rot") as HTMLInputElement;
      const vrot = document.getElementById("vrot");
      if (el) el.value = String(n.rotation);
      if (vrot) vrot.textContent = n.rotation + "°";
    }
    if (f.resize) {
      const wEl = document.getElementById("pp-w") as HTMLInputElement;
      const vwEl = document.getElementById("vw");
      const hEl = document.getElementById("pp-h") as HTMLInputElement;
      const vhEl = document.getElementById("vh");
      if (wEl) wEl.value = String(n.w);
      if (vwEl) vwEl.textContent = Math.round(n.w).toString();
      if (hEl) hEl.value = String(n.h);
      if (vhEl) vhEl.textContent = Math.round(n.h).toString();
    }
    const c = document.getElementById("swatches");
    if (c) {
      c.innerHTML = "";
      PALETTE.forEach((col) => {
        const s = document.createElement("div");
        s.className = "sw" + (col === n.color ? " active" : "");
        s.style.background = col;
        s.addEventListener("click", () => {
          this.history.execute(
            new UpdateNodeCmd(
              this.state,
              id,
              { color: col },
            ),
          );
          c.querySelectorAll(".sw").forEach((x) =>
            x.classList.remove("active"),
          );
          s.classList.add("active");
        });
        c.appendChild(s);
      });
    }
    const bindInput = (elId: string, prop: string) => {
      const el = document.getElementById(elId) as HTMLInputElement;
      if (!el) return;
      el.oninput = () => {
        const val =
          prop === "rotation" || prop === "w" || prop === "h"
            ? +el.value
            : el.value;
        this.history.execute(
          new UpdateNodeCmd(
            this.state,
            id,
            // { [prop]: (n as any)[prop] },
            { [prop]: val },
          ),
        );
        if (prop === "rotation") {
          const vrot = document.getElementById("vrot");
          if (vrot) vrot.textContent = val + "°";
        }
        if (prop === "w") {
          const vw = document.getElementById("vw");
          if (vw) vw.textContent = Math.round(val as number).toString();
        }
        if (prop === "h") {
          const vh = document.getElementById("vh");
          if (vh) vh.textContent = Math.round(val as number).toString();
        }
      };
    };
    bindInput("pp-label", "label");
    bindInput("pp-sub", "subLabel");
    bindInput("pp-rot", "rotation");
    bindInput("pp-w", "w");
    bindInput("pp-h", "h");
    const vhostSelect = document.getElementById(
      "pp-vhost",
    ) as HTMLSelectElement;
    if (vhostSelect) {
      vhostSelect.onchange = (e) => {
        const target = e.target as HTMLSelectElement;
        this.vhostManager.severCrossVHostEdges(id, target.value);
        this.history.execute(
          new UpdateNodeCmd(
            this.state,
            id,
            // { vhostId: n.vhostId },
            { vhostId: target.value },
          ),
        );
      };
    }
  }
  addNode(type: KnownNodeType | "vhost", x?: number, y?: number) {
    const d = DEFAULTS[type];
    const canvas = document.getElementById("canvas") as HTMLDivElement;
    const cx =
      x ??
      (canvas
        ? (canvas.clientWidth / 2 - (window as any).app.viewport.panX) /
        (window as any).app.viewport.scale
        : 0);
    const cy =
      y ??
      (canvas
        ? (canvas.clientHeight / 2 - (window as any).app.viewport.panY) /
        (window as any).app.viewport.scale
        : 0);
    const n = new NodeModel({
      id: this.state.generateId(),
      type,
      x: cx - d.w / 2 + (Math.random() - 0.5) * 80,
      y: cy - d.h / 2 + (Math.random() - 0.5) * 80,
      w: d.w,
      h: d.h,
      label: d.label,
      sub: d.sub,
      color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
      rotate: 0,
      vhostId: null,
    });
    this.history.execute(new AddNodeCmd(this.state, n));
    this.vhostManager.reassignNode(n);
    if (type === "vhost") this.updateVhostFilter();
    this.selection.select(n.id as string);
  }
  toast(msg: string) {
    const t = document.getElementById("toast") as HTMLElement;
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => t.classList.remove("show"), 2800);
  }
  openRouteModal() {
    const overlay = document.getElementById("route-modal-overlay");
    if (overlay) {
      overlay.style.display = "flex";
      setTimeout(() => {
        const pasteEl = document.getElementById("rm-paste") as HTMLInputElement;
        if (pasteEl) pasteEl.focus();
      }, 80);
    }
  }
  closeRouteModal() {
    const overlay = document.getElementById("route-modal-overlay");
    if (overlay) overlay.style.display = "none";
  }
  setupRouteModal() {
    document
      .getElementById("route-modal-overlay")
      ?.addEventListener("click", (e) => {
        if ((e.target as HTMLElement).id === "route-modal-overlay")
          this.closeRouteModal();
      });
    document
      .getElementById("route-modal")
      ?.addEventListener("click", (e) => e.stopPropagation());
    document.addEventListener("keydown", (e) => {
      const overlay = document.getElementById("route-modal-overlay");
      if (overlay && overlay.style.display === "flex") {
        if (e.key === "Escape") {
          e.preventDefault();
          this.closeRouteModal();
        }
        if (
          e.key === "Enter" &&
          !e.shiftKey &&
          document.activeElement?.tagName !== "TEXTAREA"
        ) {
          e.preventDefault();
          this.submitRoute();
        }
      }
    });
  }
  submitRoute() {
    const getVal = (id: string) =>
      (document.getElementById(id) as HTMLInputElement)?.value.trim() || "";
    const vals = {
      msg: getVal("rm-msg"),
      pub: getVal("rm-pub"),
      ex: getVal("rm-ex"),
      bind: getVal("rm-bind"),
      q: getVal("rm-q"),
      con: getVal("rm-con"),
    };
    if (
      !vals.msg ||
      !vals.pub ||
      !vals.ex ||
      !vals.bind ||
      !vals.q ||
      !vals.con
    ) {
      this.toast("Please fill all fields");
      return;
    }
    const domColor =
      (DC as any)[vals.ex.split(".")[0].toLowerCase()] ||
      PALETTE[Math.floor(Math.random() * PALETTE.length)];
    const conColor =
      (CC as any)[
      Object.keys(CC).find((k) =>
        vals.con.toLowerCase().includes(k),
      ) as keyof typeof CC
      ] || PALETTE[Math.floor(Math.random() * PALETTE.length)];
    const getOrMake = (
      type: KnownNodeType | "vhost",
      label: string,
      color: string,
    ) => {
      const existing = this.state
        .getNodes()
        .find(
          (n: any) =>
            n.type === type && n.label?.toLowerCase() === label.toLowerCase(),
        );
      if (existing) return existing;
      const d = DEFAULTS[type];
      const xPosMap: Record<string, string> = {
        message: "msg",
        publisher: "pub",
        exchange: "ex",
        binding: "bi",
        queue: "q",
        consumer: "con",
      };
      const n = new NodeModel({
        id: this.state.generateId(),
        type,
        x: (X_POS as any)[xPosMap[type]] || 0,
        y: 0,
        w: d.w,
        h: d.h,
        label:
          type === "publisher" || type === "consumer"
            ? label
              .split(/[-_\s]+/)
              .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
              .join(" ")
            : label,
        sub: "",
        color,
        rotate: 0,
        vhostId: null,
      });
      this.history.execute(new AddNodeCmd(this.state, n));
      return n;
    };
    const nMsg = getOrMake("message", vals.msg, domColor),
      nPub = getOrMake("publisher", vals.pub, domColor),
      nEx = getOrMake("exchange", vals.ex, domColor);
    const nBind = getOrMake("binding", vals.bind, conColor),
      nQ = getOrMake("queue", vals.q, conColor),
      nCon = getOrMake("consumer", vals.con, conColor);
    const linkIfNew = (s: any, t: any) => {
      if (
        !this.state
          .getEdges()
          .some((e: any) => e.src === s.id && e.tgt === t.id)
      )
        this.history.execute(
          new AddEdgeCmd(
            this.state,
            new EdgeModel({
              id: this.state.generateId("e"),
              src: s.id,
              tgt: t.id,
              cps: [],
            }),
          ),
        );
    };
    linkIfNew(nMsg, nPub);
    linkIfNew(nPub, nEx);
    linkIfNew(nEx, nBind);
    linkIfNew(nBind, nQ);
    linkIfNew(nQ, nCon);
    if (
      this.state.getNodes().filter((n: any) => n.type === "vhost").length === 0
    ) {
      const d = DEFAULTS.vhost;
      this.history.execute(
        new AddNodeCmd(
          this.state,
          new VHostNodeModel({
            id: this.state.generateId(),
            type: "vhost",
            x: 0,
            y: 0,
            w: d.w,
            h: d.h,
            label: "default.vhost",
            sub: "",
            color: "#64748b",
            rotate: 0,
            vhostId: null,
          }),
        ),
      );
    }
    [nMsg, nPub, nEx, nBind, nQ, nCon].forEach((n: any) => {
      const vhost = this.state.getNodes().find((x: any) => x.type === "vhost");
      if (vhost) n.vhostId = vhost.id;
    });
    this.layoutManager.equalizeAndNormalize();
    (window as any).app.viewport.fitToNodes(this.state.getNodes());
    this.closeRouteModal();
    this.toast("Route added");
  }
}

// ── 4. Orchestrator ──
export class DiagramApp {
  public state: DiagramState;
  public history: HistoryManager;
  public viewport: Viewport;
  public selection: SelectionManager;
  public vhostManager: VHostManager;
  public connectionManager: ConnectionManager;
  public layoutManager: LayoutManager;
  public ioManager: IOManager;
  public renderer!: Renderer;
  public uiManager!: UIManager;
  public inputHandler!: InputHandler;

  constructor() {
    this.state = new DiagramState();
    this.history = new HistoryManager();
    this.viewport = new Viewport(
      document.getElementById("canvas") as HTMLDivElement,
      document.getElementById("world") as HTMLDivElement,
      document.getElementById("zlbl") as HTMLDivElement,
    );
    this.selection = new SelectionManager();
    this.vhostManager = new VHostManager(this.state, this.history);
    this.connectionManager = new ConnectionManager(
      this.state,
      this.vhostManager,
    );
    this.layoutManager = new LayoutManager(
      this.state,
      this.history,
      this.viewport,
      this.vhostManager,
    );
    this.ioManager = new IOManager(
      this.state,
      this.history,
      this.viewport,
      this.vhostManager,
    );
    this.uiManager = new UIManager(
      this.state,
      this.selection,
      this.history,
      this.vhostManager,
      this.layoutManager,
      this.ioManager,
    );
    this.renderer = new Renderer(
      this.state,
      this.selection,
      this.viewport,
      this.vhostManager,
      this.history
    );
    this.inputHandler = new InputHandler(
      this.state,
      this.history,
      this.viewport,
      this.selection,
      this.connectionManager,
      this.vhostManager,
      this.layoutManager,
      this.renderer,
      this.uiManager,
    );
    this.renderer.inputHandler = this.inputHandler;
    this.initDefaultDiagram();
  }
  initDefaultDiagram() {
    const formatServiceName = (s: string) =>
      s
        .split(/[-_\s]+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");

    const mkN = (
      type: KnownNodeType | "vhost",
      x: number,
      y: number,
      label: string,
      sub: string,
      color: string,
    ) => {

      const d = DEFAULTS[type];
      return new NodeModel({
        id: this.state.generateId(),
        type,
        x,
        y,
        w: d.w,
        h: d.h,
        label:
          type === "publisher" || type === "consumer"
            ? formatServiceName(label)
            : label,
        sub,
        color,
        rotate: 0,
        vhostId: null,
      });
    };
    const mkE = (s: any, t: any) =>
      new EdgeModel({
        id: this.state.generateId("e"),
        src: s.id,
        tgt: t.id,
        cps: [],
      });


    const m1 = mkN("message", -253, 0, "iam.user.created", "", (DC as any).iam),
      m2 = mkN(
        "message",
        -253,
        0,
        "iam.user.role.changed",
        "",
        (DC as any).iam,
      ),
      m3 = mkN(
        "message",
        -253,
        0,
        "system.client.registered",
        "",
        (DC as any).system,
      );
    const m4 = mkN(
      "message",
      -253,
      0,
      "policy.access.denied",
      "",
      (DC as any).policy,
    ),
      m5 = mkN("message", -253, 0, "org.facility.created", "", (DC as any).org),
      m6 = mkN(
        "message",
        -253,
        0,
        "catalog.drug.created",
        "",
        (DC as any).catalog,
      );
    const m7 = mkN(
      "message",
      -253,
      0,
      "inventory.stock.changed",
      "",
      (DC as any).inventory,
    ),
      m8 = mkN(
        "message",
        -253,
        0,
        "inventory.low-stock.detected",
        "",
        (DC as any).inventory,
      ),
      m9 = mkN(
        "message",
        -253,
        0,
        "warehouse.transfer.approved",
        "",
        (DC as any).warehouse,
      );
    const m10 = mkN(
      "message",
      -253,
      0,
      "dispensing.medication.dispensed",
      "",
      (DC as any).dispensing,
    );
    const pub1 = mkN("publisher", 50, 0, "iam-service", "", (DC as any).iam),
      pub2 = mkN("publisher", 50, 0, "system-registry", "", (DC as any).system),
      pub3 = mkN("publisher", 50, 0, "policy-service", "", (DC as any).policy);
    const pub4 = mkN("publisher", 50, 0, "org-service", "", (DC as any).org),
      pub5 = mkN(
        "publisher",
        50,
        0,
        "drug-catalog-service",
        "",
        (DC as any).catalog,
      ),
      pub6 = mkN(
        "publisher",
        50,
        0,
        "inventory-service",
        "",
        (DC as any).inventory,
      );
    const pub7 = mkN(
      "publisher",
      50,
      0,
      "warehouse-service",
      "",
      (DC as any).warehouse,
    ),
      pub8 = mkN(
        "publisher",
        50,
        0,
        "dispensing-service",
        "",
        (DC as any).dispensing,
      );
    const sep1 = mkN("separator", -33, 0, "", "", "#64748b88");
    const ex_iam = mkN("exchange", 325, 0, "iam.exchange", "", (DC as any).iam),
      ex_sys = mkN(
        "exchange",
        325,
        0,
        "system.exchange",
        "",
        (DC as any).system,
      ),
      ex_pol = mkN(
        "exchange",
        325,
        0,
        "policy.exchange",
        "",
        (DC as any).policy,
      );
    const ex_org = mkN("exchange", 325, 0, "org.exchange", "", (DC as any).org),
      ex_cat = mkN(
        "exchange",
        325,
        0,
        "catalog.exchange",
        "",
        (DC as any).catalog,
      ),
      ex_inv = mkN(
        "exchange",
        325,
        0,
        "inventory.exchange",
        "",
        (DC as any).inventory,
      );
    const ex_wh = mkN(
      "exchange",
      325,
      0,
      "warehouse.exchange",
      "",
      (DC as any).warehouse,
    ),
      ex_disp = mkN(
        "exchange",
        325,
        0,
        "dispensing.exchange",
        "",
        (DC as any).dispensing,
      );
    const b1_1 = mkN("binding", 710, 0, "#", "", (CC as any).audit),
      b1_2 = mkN(
        "binding",
        710,
        0,
        "iam.user.created",
        "",
        (CC as any).notification,
      ),
      b3 = mkN("binding", 710, 0, "#", "", (CC as any).audit);
    const b4_1 = mkN("binding", 710, 0, "#", "", (CC as any).audit),
      b4_2 = mkN(
        "binding",
        710,
        0,
        "policy.access.denied",
        "",
        (CC as any).security,
      ),
      b5_1 = mkN("binding", 710, 0, "#", "", (CC as any).audit);
    const b5_2 = mkN(
      "binding",
      710,
      0,
      "org.facility.created",
      "",
      (CC as any).reporting,
    ),
      b6_1 = mkN("binding", 710, 0, "#", "", (CC as any).audit),
      b6_2 = mkN(
        "binding",
        710,
        0,
        "catalog.drug.created",
        "",
        (CC as any).reporting,
      );
    const b6_3 = mkN(
      "binding",
      710,
      0,
      "catalog.drug.created",
      "",
      (CC as any).inventory,
    ),
      b7_1 = mkN("binding", 710, 0, "#", "", (CC as any).audit),
      b7_2 = mkN("binding", 710, 0, "inventory.#", "", (CC as any).reporting);
    const b7_3 = mkN(
      "binding",
      710,
      0,
      "inventory.#",
      "",
      (CC as any).notification,
    ),
      b8_3 = mkN(
        "binding",
        710,
        0,
        "inventory.low-stock.detected",
        "",
        (CC as any).warehouse,
      ),
      b9_1 = mkN(
        "binding",
        710,
        0,
        "warehouse.transfer.approved",
        "",
        (CC as any).inventory,
      );
    const b9_2 = mkN("binding", 710, 0, "#", "", (CC as any).audit),
      b9_3 = mkN(
        "binding",
        710,
        0,
        "warehouse.transfer.approved",
        "",
        (CC as any).notification,
      ),
      b10_1 = mkN("binding", 710, 0, "#", "", (CC as any).audit);
    const b10_2 = mkN(
      "binding",
      710,
      0,
      "dispensing.medication.dispensed",
      "",
      (CC as any).reporting,
    ),
      b10_3 = mkN(
        "binding",
        710,
        0,
        "dispensing.medication.dispensed",
        "",
        (CC as any).integration,
      );
    const q_aud = mkN(
      "queue",
      995,
      0,
      "audit-service.queue",
      "",
      (CC as any).audit,
    ),
      q_not = mkN(
        "queue",
        995,
        0,
        "notification-service.queue",
        "",
        (CC as any).notification,
      ),
      q_rep = mkN(
        "queue",
        995,
        0,
        "reporting-service.queue",
        "",
        (CC as any).reporting,
      );
    const q_inv = mkN(
      "queue",
      995,
      0,
      "inventory-service.queue",
      "",
      (CC as any).inventory,
    ),
      q_wh = mkN(
        "queue",
        995,
        0,
        "warehouse-service.queue",
        "",
        (CC as any).warehouse,
      ),
      q_sec = mkN(
        "queue",
        995,
        0,
        "security-service.queue",
        "",
        (CC as any).security,
      );
    const q_int = mkN(
      "queue",
      995,
      0,
      "integration-service.queue",
      "",
      (CC as any).integration,
    );
    const c_aud = mkN(
      "consumer",
      1500,
      0,
      "audit-service",
      "",
      (CC as any).audit,
    ),
      c_not = mkN(
        "consumer",
        1500,
        0,
        "notification-service",
        "",
        (CC as any).notification,
      ),
      c_rep = mkN("consumer", 1500, 0, "Reporting", "", (CC as any).reporting);
    const c_inv = mkN(
      "consumer",
      1500,
      0,
      "inventory-service",
      "",
      (CC as any).inventory,
    ),
      c_wh = mkN(
        "consumer",
        1500,
        0,
        "warehouse-service",
        "",
        (CC as any).warehouse,
      ),
      c_sec = mkN(
        "consumer",
        1500,
        0,
        "Security Monitoring",
        "",
        (CC as any).security,
      );
    const c_int = mkN(
      "consumer",
      1500,
      0,
      "Integration Adapters",
      "",
      (CC as any).integration,
    );
    const defaultVhost = new VHostNodeModel({
      id: this.state.generateId(),
      type: "vhost",
      x: -300,
      y: -100,
      w: 600,
      h: 400,
      label: "default.vhost",
      sub: "",
      color: "#64748b",
      rotate: 0,
      vhostId: null,
    });
    const uniqueNodes = [
      m1,
      m2,
      m3,
      m4,
      m5,
      m6,
      m7,
      m8,
      m9,
      m10,
      pub1,
      pub2,
      pub3,
      pub4,
      pub5,
      pub6,
      pub7,
      pub8,
      sep1,
      ex_iam,
      ex_sys,
      ex_pol,
      ex_org,
      ex_cat,
      ex_inv,
      ex_wh,
      ex_disp,
      b1_1,
      b1_2,
      b3,
      b4_1,
      b4_2,
      b5_1,
      b5_2,
      b6_1,
      b6_2,
      b6_3,
      b7_1,
      b7_2,
      b7_3,
      b8_3,
      b9_1,
      b9_2,
      b9_3,
      b10_1,
      b10_2,
      b10_3,
      q_aud,
      q_not,
      q_rep,
      q_inv,
      q_wh,
      q_sec,
      q_int,
      c_aud,
      c_not,
      c_rep,
      c_inv,
      c_wh,
      c_sec,
      c_int,
      defaultVhost,
    ];
    const cmds: Command[] = [];

    cmds.push(...uniqueNodes.map((n: any) => new AddNodeCmd(this.state, n)));
    uniqueNodes.forEach((n: any) => {
      if (n.type !== "vhost" && n.type !== "separator")
        n.vhostId = defaultVhost.id;
    });
    cmds.push(
      ...[
        mkE(m1, pub1),
        mkE(m2, pub1),
        mkE(m3, pub2),
        mkE(m4, pub3),
        mkE(m5, pub4),
        mkE(m6, pub5),
        mkE(m7, pub6),
        mkE(m8, pub6),
        mkE(m9, pub7),
        mkE(m10, pub8),
        mkE(pub1, ex_iam),
        mkE(pub2, ex_sys),
        mkE(pub3, ex_pol),
        mkE(pub4, ex_org),
        mkE(pub5, ex_cat),
        mkE(pub6, ex_inv),
        mkE(pub7, ex_wh),
        mkE(pub8, ex_disp),
        mkE(ex_iam, b1_1),
        mkE(ex_iam, b1_2),
        mkE(ex_sys, b3),
        mkE(ex_pol, b4_1),
        mkE(ex_pol, b4_2),
        mkE(ex_org, b5_1),
        mkE(ex_org, b5_2),
        mkE(ex_cat, b6_1),
        mkE(ex_cat, b6_2),
        mkE(ex_cat, b6_3),
        mkE(ex_inv, b7_1),
        mkE(ex_inv, b7_2),
        mkE(ex_inv, b7_3),
        mkE(ex_inv, b8_3),
        mkE(ex_wh, b9_1),
        mkE(ex_wh, b9_2),
        mkE(ex_wh, b9_3),
        mkE(ex_disp, b10_1),
        mkE(ex_disp, b10_2),
        mkE(ex_disp, b10_3),
        mkE(b1_1, q_aud),
        mkE(b1_2, q_not),
        mkE(b3, q_aud),
        mkE(b4_1, q_aud),
        mkE(b4_2, q_sec),
        mkE(b5_1, q_aud),
        mkE(b5_2, q_rep),
        mkE(b6_1, q_aud),
        mkE(b6_2, q_rep),
        mkE(b6_3, q_inv),
        mkE(b7_1, q_aud),
        mkE(b7_2, q_rep),
        mkE(b7_3, q_not),
        mkE(b8_3, q_wh),
        mkE(b9_1, q_inv),
        mkE(b9_2, q_aud),
        mkE(b9_3, q_not),
        mkE(b10_1, q_aud),
        mkE(b10_2, q_rep),
        mkE(b10_3, q_int),
        mkE(q_aud, c_aud),
        mkE(q_not, c_not),
        mkE(q_rep, c_rep),
        mkE(q_inv, c_inv),
        mkE(q_wh, c_wh),
        mkE(q_sec, c_sec),
        mkE(q_int, c_int),
      ].map((e: any) => new AddEdgeCmd(this.state, e)),
    );
    this.history.execute(new BatchCmd(cmds, this.state));

    this.uiManager.updateVhostFilter();
    this.layoutManager.equalizeAndNormalize(false);
    this.viewport.fitToNodes(this.state.getNodes());
  }
}

declare global {
  interface Window {
    app: DiagramApp;
    gpKey: (key: string, down: boolean) => void;
  }
}
(() => {
  const app = new DiagramApp();
  (window as any).app = app;
  window.gpKey = function (key: string, down: boolean) {
    (app.inputHandler.arrowKeys as any)[key] = down;
    if (down) app.inputHandler.startMovement();
    else if (
      !app.inputHandler.arrowKeys.ArrowUp &&
      !app.inputHandler.arrowKeys.ArrowDown &&
      !app.inputHandler.arrowKeys.ArrowLeft &&
      !app.inputHandler.arrowKeys.ArrowRight
    )
      app.inputHandler.stopMovement();
  };
})();
