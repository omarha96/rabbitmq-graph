import { EdgeModel, EventEmitter } from "../Core Domain Models";
import { VHostManager } from "./VHostManager";
import { DiagramState } from "./DiagramState";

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
