import { DEFAULTS, X_POS } from "../../app";
import type { CommonNodeData, VHostManager } from "../../types";
import { BatchCmd, Command, UpdateNodeCmd } from "../Core Domain Models";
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

    // Compute target positions WITHOUT mutating nodes first
    const colTargets: {
      node: CommonNodeData;
      x: number;
      y: number;
      w: number;
      h: number;
    }[] = [];

    const cols: Partial<Record<keyof typeof X_POS, CommonNodeData[]>> = {};
    (Object.keys(X_POS) as (keyof typeof X_POS)[]).forEach((k) => {
      cols[k] = this.state
        .getNodes()
        .filter((n) => n.type === colMap[k as string] && n.type !== "separator")
        .sort((a, b) => a.y - b.y) as CommonNodeData[];
    });

    const colPackedH = (arr: CommonNodeData[]) =>
      arr.length
        ? arr.reduce((s, n) => s + (DEFAULTS[n.type]?.h ?? n.h), 0) +
          ROW_GAP * (arr.length - 1)
        : 0;

    const maxH = Math.max(
      ...Object.values(cols)
        .filter(Boolean)
        .map((arr) => colPackedH(arr!)),
      100,
    );

    (Object.keys(X_POS) as (keyof typeof X_POS)[]).forEach((k) => {
      const arr = cols[k] || [];
      const c = arr.length;
      arr.forEach((n, index) => {
        const d = DEFAULTS[n.type];
        const targetX = X_POS[k];
        const targetW = d?.w ?? n.w;
        const targetH = d?.h ?? n.h;
        let targetY: number;
        if (c === 1) targetY = TOP_PAD + (maxH - targetH) / 2;
        else targetY = TOP_PAD + index * (maxH / (c - 1)) - targetH / 2;
        // Construct cmd BEFORE mutating — oldData captures current values correctly
        cmds.push(
          new UpdateNodeCmd(this.state, n.id, {
            x: targetX,
            y: targetY,
            w: targetW,
            h: targetH,
          }),
        );
      });
    });

    this.state
      .getNodes()
      .filter((n: any) => n.type === "separator")
      .forEach((sep: any) => {
        const targetH = maxH + 80;
        const targetY = TOP_PAD - 40;
        cmds.push(
          new UpdateNodeCmd(this.state, sep.id, { h: targetH, y: targetY }),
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
      // Use current node positions for bounds (before layout moves them — they'll be updated by cmds)
      // For initial layout, use the target positions we computed:
      const blockTargets = cmds
        .filter((cmd) => {
          const n = this.state.getNode((cmd as any).nodeId);
          return (
            n &&
            (n as any).vhostId === v.id &&
            n.type !== "vhost" &&
            n.type !== "separator"
          );
        })
        .map(
          (cmd) =>
            (cmd as any).newData as {
              x: number;
              y: number;
              w: number;
              h: number;
            },
        );

      if (blockTargets.length > 0) {
        let minX = Infinity,
          minY = Infinity,
          maxX = -Infinity,
          maxY = -Infinity;
        blockTargets.forEach((b) => {
          if (b.x != null) {
            minX = Math.min(minX, b.x);
            maxX = Math.max(maxX, b.x + (b.w ?? 0));
          }
          if (b.y != null) {
            minY = Math.min(minY, b.y);
            maxY = Math.max(maxY, b.y + (b.h ?? 0));
          }
        });
        if (isFinite(minX))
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

    if (vhosts.length === 1) {
      const v = vhosts[0];
      // Override the vhost cmd we just added with a min-size version
      const lastVhostCmd = cmds[cmds.length - 1] as any;
      const nd = lastVhostCmd.newData;
      lastVhostCmd.newData = {
        w: Math.max(nd.w ?? v.w, 1200),
        h: Math.max(nd.h ?? v.h, 800),
        x: Math.min(nd.x ?? v.x, -100),
        y: Math.min(nd.y ?? v.y, -100),
      };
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
      e.cps = [];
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
