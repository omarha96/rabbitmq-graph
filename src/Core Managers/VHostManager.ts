import type { CommonNodeModel } from "../../types";
import {
  EventEmitter,
  BatchCmd,
  NodeModel,
  UpdateNodeCmd,
  RemoveEdgeCmd,
  Command
} from "../Core Domain Models";
import { DiagramState } from "./DiagramState";
import { HistoryManager } from "./HistoryManager";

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
          vhostId: newVhostId as string,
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
