import type { CommonNodeData, CommonNodeModel, EdgeData } from "../../types";
import { DiagramState, HistoryManager } from "../Core Managers";
import { EdgeModel } from "./Nodes";

// ── Command Pattern ──
export class Command {
  execute(_?: boolean) {}
  undo(_?: boolean) {}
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
      // .map((e: any) => e.serialize());
  }

  execute(batch: boolean = false) {
    this.edges.forEach((e) => this.state.removeEdge(e.id, batch));

    if (this.node && this.node.type === "vhost")
      this.state
        .getNodes()
        .filter((n) => n.vhostId === this.nodeId)
        .map((n) => this.state.updateNode(n.id, n.serialize(), batch))
      
      this.state.removeNode(this.nodeId, batch);
  }

  undo(batch: boolean = false) {
    this.state.addNode(this.node, batch);
    this.edges.map((e: any) => this.state.addEdge(new EdgeModel(e.serialize()), batch));
    if (this.node && this.node.type === "vhost")
      this.state
        .getNodes()
        .filter((n) => n.vhostId === this.nodeId)
        .map((n) => this.state.updateNode(n.id, n.serialize(), batch));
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
    this.oldData = { ...state.getNode(nodeId) }; // capture pre-mutation
  }
  execute(batch: boolean = false) {
    this.state.updateNode(this.nodeId, this.newData, batch);
  }
  undo(batch: boolean = false) {
    this.state.updateNode(this.nodeId, this.oldData, batch);
  }
}


export class UpdateEdgeCmd extends Command {
  public state: DiagramState;
  public edgeId: string;
  public oldData: Partial<EdgeData> = {};
  public newData: Partial<EdgeData>;

  constructor(
    state: DiagramState,
    edgeId: string,
    newData: Partial<EdgeData>,
  ) {
    super();
    this.state = state;
    this.edgeId = edgeId;
    this.newData = newData;
    this.oldData = { ...state.getEdge(edgeId) }; // capture pre-mutation
  }
  execute(batch: boolean = false) {
    this.state.updateEdge(this.edgeId, this.newData, batch);
  }
  undo(batch: boolean = false) {
    this.state.updateEdge(this.edgeId, this.oldData, batch);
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
