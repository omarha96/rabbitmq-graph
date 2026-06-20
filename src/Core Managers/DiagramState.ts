import { EventEmitter } from "../Core Domain Models/Observer Pattern";
import type { CommonNodeModel, DiagramData, EdgeData, NodeData } from "../../types";
import { EdgeModel, NodeFactory } from "../Core Domain Models/Nodes";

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
  updateEdge(id: string, data: Partial<EdgeData>, bulk: boolean = false) {
    const edge = this.edges.get(id)!;
    if (edge) {
      const oldData = { ...edge };
      Object.assign(edge, data);
      if (!bulk) {
        this.emit("change", { type: "updateEdge", edge, oldData });
      }
    }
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
