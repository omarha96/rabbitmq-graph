import { NodeModel } from "./src/Core Domain Models";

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

export type KnownNodeType =
  | "message"
  | "publisher"
  | "exchange"
  | "binding"
  | "queue"
  | "consumer"
  | "separator"
  | "dlq";

export interface NodeData<T extends string = KnownNodeType | "vhost"> {
  id: string;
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
  vhostId?: string | null;
}

export interface NodeProps {
  label: boolean;
  sub: boolean;
  rotate: boolean;
  resize: boolean;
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
export type CommonNodeData<T extends string = KnownNodeType | "vhost"> =
  NodeData<T>;
export interface CommonNodeModel extends NodeModel<KnownNodeType | "vhost"> {}

export interface EdgeData {
  id: string;
  controlPoints?: Point[];
  src: string;
  tgt: string;
  cps?: Point[];
}

export interface DiagramData {
  nodes: CommonNodeData[];
  edges: EdgeData[];
}

export interface EventEmitter {
  on(event: string, cb: Function): void;
  off(event: string, cb: Function): void;
  emit(event: string, data?: any): void;
}

export interface Command {
  execute(): void;
  undo(): void;
}

export interface DiagramState extends EventEmitter {
  generateId(prefix?: string): string;
  addNode(node: any): void;
  removeNode(id: string): void;
  updateNode(id: string, data: any, batch?: boolean): void;
  getNode(id: string): any | undefined;
  getNodes(): any[];
  addEdge(edge: any): void;
  removeEdge(id: string): void;
  getEdge(id: string): any | undefined;
  getEdges(): any[];
  clear(): void;
  load(data: DiagramData): void;
}

export interface HistoryManager extends EventEmitter {
  execute(cmd: Command): void;
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;
  reset(): void;
}

export interface Viewport {
  scale: number;
  panX: number;
  panY: number;
  screenToWorld(sx: number, sy: number): { x: number; y: number };
  worldToScreen(wx: number, wy: number): { x: number; y: number };
  zoom(delta: number, cx?: number, cy?: number): void;
  pan(dx: number, dy: number): void;
  apply(): void;
  fitToNodes(nodes: any[]): void;
}

export interface SelectionManager extends EventEmitter {
  selectedIds: Set<string>;
  keyboardNavId: string | null;
  lockedPathId: string | null;
  select(id: string, additive?: boolean): void;
  deselect(id: string): void;
  clear(): void;
  toggle(id: string): void;
  getSelected(): string[];
  isSelected(id: string): boolean;
}

export interface VHostManager extends EventEmitter {
  currentFilter: string;
  setFilter(filterId: string): void;
  reassignNode(node: any): void;
  severCrossVHostEdges(nodeId: string, newVhostId: string): void;
}

export interface ConnectionManager extends EventEmitter {
  isConnecting: boolean;
  src: string | null;
  start(src: string): void;
  cancel(): void;
  validateAndCreate(targetId: string): any;
}

export interface LayoutManager {
  equalizeAndNormalize(): void;
  tidyDiagram(): void;
}

export interface IOManager {
  exportJSON(): void;
  exportMarkdown(): void;
  importFromMarkdown(text: string): void;
  importDiagram(file: File): void;
}

export interface Renderer {
  inputHandler: any;
  render(): void;
  renderEdges(): void;
  updateSelection(): void;
  clearHoverState(): void;
  onHoverEnter(id: string): void;
  onHoverLeave(): void;
}

export interface InputHandler {
  history: HistoryManager;
  state: DiagramState;
  startResize(e: PointerEvent, id: string): void;
  startRotate(e: PointerEvent, id: string): void;
  onNodeDown(e: PointerEvent, id: string): void;
  clearActiveInteractions(): void;
}

export interface UIManager {
  updateHistoryButtons(): void;
  updateVhostFilter(): void;
  updateStats(): void;
  updatePanel(): void;
  addNode(type: string, x?: number, y?: number): void;
  toast(msg: string): void;
  openRouteModal(): void;
  closeRouteModal(): void;
  submitRoute(): void;
  toggleTheme(): void;
  ioManager: IOManager;
}

export type X_POS_TYPE = Record<
  "msg" | "pub" | "ex" | "bi" | "q" | "con",
  number
>;

// Separated to avoid duplicate union members and ensure accurate type checking
export type DC_KEY =
  | "iam"
  | "system"
  | "policy"
  | "org"
  | "catalog"
  | "inventory"
  | "warehouse"
  | "dispensing";
export type CC_KEY =
  | "audit"
  | "notification"
  | "reporting"
  | "inventory"
  | "warehouse"
  | "security"
  | "integration";

export type DC_TYPE = Record<DC_KEY, string>;
export type CC_TYPE = Record<CC_KEY, string>;

export type DEFAULTS_TYPE = Record<
  | "publisher"
  | "exchange"
  | "queue"
  | "consumer"
  | "message"
  | "binding"
  | "separator"
  | "dlq"
  | "vhost",
  { label: string; sub?: string; w: number; h: number; color: string }
>;
