import { NodeModel } from "./app";

export interface EdgeData {
  id: string;
  source: string;
  target: string;
}

export interface DiagramData {
  nodes: CommonNodeData[];
  edges: EdgeData[];
}

export interface VHostFilter {
  vhost: string;
}

export interface DiagramApp {
  constructor(): void;
  wireUp(): void;
  initDefaultDiagram(): void;
}
export interface DiagramAppConstructor {
  new (): DiagramApp;
}
export type KnownNodeType =  "msg" | "pub" | "ex" | "bi" | "q" | "con" | "separator";

export interface NodeData<T extends string = KnownNodeType | "vhost"> {
  id: string | number;
  type: T;
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
  sub?: string;
  subLabel?: string;
  color?: string;
  rotate?: number;
  rotation?: number;
  vhostId?: string | number | null;
}


export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SerializedNode {
  id: string | number;
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
  sub?: string;
  color?: string;
  rotate: number;
  vhostId: string | number | null;
}

export interface VHostNodeData extends NodeData<"vhost"> {}

export type CommonNodeData = VHostNodeData | NodeData;

export interface EdgeData {
  id: string;
  sourceId: string;
  targetId: string;
  controlPoints?: Point[];
  src?: string;
  tgt?: string;
  cps?: Point[];
}

// export interface VHostNodeModelConstructor {
//   new (data: any): VHostNodeModel;
// }

export interface EdgeModel {
    
  constructor(data: any): void;
  serialize(): EdgeData;
}
export interface EdgeModelConstructor {
  new (data: any): EdgeModel;
}

// export interface NodeFactory {
//   createNode(type: string, data: any): NodeModel;
// }

export interface EventEmitter {
  constructor(): void;
  on(event: string, cb: Function): void;
  off(event: string, cb: Function): void;
  emit(event: string, data?: any): void;
}

export interface Command {
  execute(): void;
  undo(): void;
}

export interface AddNodeCmd extends Command {
  constructor(state: DiagramData, node: CommonNodeData): void;
}

export interface RemoveNodeCmd extends Command {
  constructor(state: DiagramData, nodeId: string): void;
}

export interface UpdateNodeCmd extends Command {
  constructor(
    state: DiagramData,
    nodeId: string,
    oldData: any,
    newData: any,
  ): void;
}

export interface AddEdgeCmd extends Command {
  constructor(state: DiagramData, edge: EdgeModel): void;
}

export interface RemoveEdgeCmd extends Command {
  constructor(state: DiagramData, edgeId: string): void;
}

export interface BatchCmd extends Command {
  constructor(cmds: Command[]): void;
}

export interface DiagramState {
  constructor(): void;
  generateId(prefix?: string): string;
  addNode(node: NodeModel): void;
  removeNode(id: string): void;
  updateNode(id: string, data: any): void;
  getNode(id: string): NodeModel | undefined;
  getNodes(): NodeModel[];
  addEdge(edge: EdgeModel): void;
  removeEdge(id: string): void;
  getEdge(id: string): EdgeModel | undefined;
  getEdges(): EdgeModel[];
  clear(): void;
  load(data: DiagramData): void;
  on(event: string, cb: Function): void;
  off(event: string, cb: Function): void;
  emit(event: string, data?: any): void;
}

export interface HistoryManager {
  constructor(): void;
  execute(cmd: Command): void;
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;
  reset(): void;
  on(event: string, cb: Function): void;
  off(event: string, cb: Function): void;
  emit(event: string, data?: any): void;
}

export interface Viewport {
  constructor(
    canvasEl: HTMLCanvasElement,
    worldEl: HTMLElement,
    zoomLabelEl: HTMLElement,
  ): void;
  screenToWorld(sx: number, sy: number): { x: number; y: number };
  worldToScreen(wx: number, wy: number): { x: number; y: number };
  zoom(delta: number, cx: number, cy: number): void;
  pan(dx: number, dy: number): void;
  apply(): void;
  fitToNodes(nodes: NodeModel[]): void;
}

export interface SelectionManager {
  constructor(): void;
  select(id: string, additive?: boolean): void;
  deselect(id: string): void;
  clear(): void;
  toggle(id: string): void;
  getSelected(): string[];
  isSelected(id: string): boolean;
  on(event: string, cb: Function): void;
  off(event: string, cb: Function): void;
  emit(event: string, data?: any): void;
}

export interface VHostManager {
  constructor(state: DiagramData): void;
  setFilter(filterId: string): void;
  reassignNode(node: NodeModel): void;
  severCrossVHostEdges(nodeId: string, newVhostId: string): void;
  on(event: string, cb: Function): void;
  off(event: string, cb: Function): void;
  emit(event: string, data?: any): void;
}

export interface ConnectionManager {
  constructor(state: DiagramData, vhostManager: VHostManager): void;
  start(sourceId: string): void;
  cancel(): void;
  validateAndCreate(targetId: string): void;
  on(event: string, cb: Function): void;
  off(event: string, cb: Function): void;
  emit(event: string, data?: any): void;
}

export interface GraphUtils {
  getEdgePath(source: NodeModel, target: NodeModel): string;
}

export interface LayoutManager {
  constructor(
    state: DiagramData,
    history: HistoryManager,
    viewport: Viewport,
    vhostManager: VHostManager,
  ): void;
  equalizeAndNormalize(): void;
  tidyDiagram(): void;
}

export interface IOManager {
  constructor(
    state: DiagramData,
    history: HistoryManager,
    viewport: Viewport,
    vhostManager: VHostManager,
  ): void;
  exportJSON(): string;
  exportMarkdown(): string;
  importFromMarkdown(text: string): void;
  importDiagram(file: File): void;
}

export interface Renderer {
  constructor(
    state: DiagramData,
    selection: SelectionManager,
    viewport: Viewport,
    vhostManager: VHostManager,
  ): void;
  buildShape(type: string, w: number, h: number, color: string): Path2D;
  renderNode(n: NodeModel): void;
  render(): void;
  renderEdges(): void;
  updateSelection(): void;
  clearHoverState(): void;
  onHoverEnter(id: string): void;
  onHoverLeave(): void;
}

export interface InputHandler {
  constructor(
    state: DiagramData,
    history: HistoryManager,
    viewport: Viewport,
    selection: SelectionManager,
    connectionManager: ConnectionManager,
    vhostManager: VHostManager,
    layoutManager: LayoutManager,
    renderer: Renderer,
    uiManager: UIManager,
  ): void;
  onCanvasDown(e: PointerEvent): void;
  onWheel(e: WheelEvent): void;
  onPointerMove(e: PointerEvent): void;
  onPointerUp(e: PointerEvent): void;
  onKeyDown(e: KeyboardEvent): void;
  onKeyUp(e: KeyboardEvent): void;
  isPanActive(): boolean;
  startMovement(): void;
  animateMovement(): void;
  stopMovement(): void;
  clearNavTimers(): void;
  performMovementStep(): void;
}

export interface UIManager {
  constructor(
    state: DiagramData,
    selection: SelectionManager,
    history: HistoryManager,
    vhostManager: VHostManager,
    layoutManager: LayoutManager,
    ioManager: IOManager,
  ): void;
  toggleTheme(): void;
  updateHistoryButtons(): void;
  updateVhostFilter(): void;
  updateStats(): void;
  updatePanel(): void;
  addNode(type: string, x: number, y: number): void;
  toast(msg: string): void;
  openRouteModal(): void;
  closeRouteModal(): void;
  setupRouteModal(): void;
  submitRoute(): void;
}

export interface UIManagerConstructor {
  new (
    state: DiagramData,
    selection: SelectionManager,
    history: HistoryManager,
    vhostManager: VHostManager,
    layoutManager: LayoutManager,
    ioManager: IOManager,
  ): UIManager;
}

export interface DiagramApp {
  constructor(): void;
  wireUp(): void;
  initDefaultDiagram(): void;
}
export interface DiagramAppConstructor {
  new (): DiagramApp;
}

export interface DiagramAppConstructor {
  new (): DiagramApp;
}

export interface DEFAULTS_TYPE {
  publisher: {
    label: string;
    sub: string;
    w: number;
    h: number;
    color: string;
  };
  exchange: {
    label: string;
    sub: string;
    w: number;
    h: number;
    color: string;
  };
  queue: {
    label: string;
    sub: string;
    w: number;
    h: number;
    color: string;
  };
  consumer: {
    label: string;
    sub: string;
    w: number;
    h: number;
    color: string;
  };
  message: {
    label: string;
    sub: string;
    w: number;
    h: number;
    color: string;
  };
  binding: {
    label: string;
    sub: string;
    w: number;
    h: number;
    color: string;
  };
  separator: {
    label: string;
    sub: string;
    w: number;
    h: number;
    color: string;
  };
  dlq: {
    label: string;
    sub: string;
    w: number;
    h: number;
    color: string;
  };
  vhost: {
    label: string;
    sub: string;
    w: number;
    h: number;
    color: string;
  };
}

export interface X_POS_TYPE {
  msg: number;
  pub: number;
  ex: number;
  bi: number;
  q: number;
  con: number;
}

export interface DC_TYPE {
  iam: string;
  system: string;
  policy: string;
  org: string;
  catalog: string;
  inventory: string;
  warehouse: string;
  dispensing: string;
}
export interface CC_TYPE {
  audit: string;
  notification: string;
  reporting: string;
  inventory: string;
  warehouse: string;
  security: string;
  integration: string;
}
