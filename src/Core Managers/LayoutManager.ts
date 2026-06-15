import { DEFAULTS, X_POS } from "../../app";
import type { CommonNodeData, VHostManager } from "../../types";
import {
  BatchCmd,
  Command,
  UpdateNodeCmd,
} from "../Core Domain Models";
import { DiagramState } from "./DiagramState";
import { HistoryManager } from "./HistoryManager";
import { Viewport } from "./Viewport";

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
        cmds.forEach((cmd) => cmd.execute(true));
        this.state.emit("change", { type: "equalizeAndNormalize" });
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
