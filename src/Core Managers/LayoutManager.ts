import { DEFAULTS, X_POS } from "../../app";
import type { CommonNodeData, VHostManager } from "../../types";
import { BatchCmd, Command, UpdateNodeCmd, AddNodeCmd } from "../Core Domain Models";
import { DiagramState } from "./DiagramState";
import { HistoryManager } from "./HistoryManager";
import { Viewport } from "./Viewport";

interface ColumnBucket {
  items: any[];
  totalHeight: number;
  maxWidth: number;
}


export class LayoutManager {
  public state: DiagramState;
  public history: HistoryManager;
  public viewport: Viewport;
  public vhostManager: VHostManager;

  private readonly COL_MAP: Record<string, keyof typeof DEFAULTS> = {
    msg: "message",
    pub: "publisher",
    ex: "exchange",
    bi: "binding",
    q: "queue",
    con: "consumer",
  };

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

  /* ------------------------------------------------------------------ */
  /*  Helpers                                                           */
  /* ------------------------------------------------------------------ */

  private colPackedH(arr: CommonNodeData[], rowGap: number): number {
    if (!arr.length) return 0;
    return (
      arr.reduce((s, n) => s + (DEFAULTS[n.type as keyof typeof DEFAULTS]?.h ?? n.h), 0) +
      rowGap * (arr.length - 1)
    );
  }

  /* ------------------------------------------------------------------ */
  /*  Intrinsic vhost layout data                                       */
  /* ------------------------------------------------------------------ */

  private buildVhostLayouts(vhostPadding: number, rowGap: number) {
    const xKeys = Object.keys(X_POS) as (keyof typeof X_POS)[];
    const xValues = xKeys.map((k) => X_POS[k] as number);
    const xMin = Math.min(...xValues);

    const contentWidth = Math.max(
      ...xKeys.map((k) => {
        const normX = (X_POS[k] as number) - xMin;
        const blockW = DEFAULTS[this.COL_MAP[k]]?.w ?? 100;
        return normX + blockW;
      })
    );

    const allVhosts = this.state.getNodes().filter((n: any) => n.type === "vhost");

    let visibleVhosts: any[];
    if (this.vhostManager.currentFilter !== "all") {
      const filtered = allVhosts.filter((v: any) => v.id === this.vhostManager.currentFilter);
      visibleVhosts = filtered.length > 0 ? filtered : allVhosts;
    } else {
      visibleVhosts = allVhosts;
    }

    return {
      xKeys,
      xMin,
      contentWidth,
      visibleVhosts: visibleVhosts.map((v: any) => {
        const vhostNodes = this.state.getNodes().filter((n: any) => n.vhostId === v.id);

        const cols: Partial<Record<keyof typeof X_POS, CommonNodeData[]>> = {};
        xKeys.forEach((k) => {
          cols[k] = vhostNodes
            .filter((n: any) => n.type === this.COL_MAP[k as string] && n.type !== "separator")
            .sort((a, b) => a.y - b.y) as CommonNodeData[];
        });

        const maxColH = Math.max(
          ...Object.values(cols).filter(Boolean).map((arr) => this.colPackedH(arr!, rowGap)),
          100,
        );

        const hasContent = vhostNodes.some((n: any) => n.type !== "separator");
        const intrinsicW = hasContent ? contentWidth + vhostPadding * 2 : 300;
        const intrinsicH = maxColH + vhostPadding * 2;

        return { vhost: v, cols, maxColH, intrinsicW, intrinsicH };
      }),
    };
  }

  /* ------------------------------------------------------------------ */
  /*  Column Packing Algorithm (replaces Grid)                          */
  /* ------------------------------------------------------------------ */


  private findBestColumnArrangement(
    layouts: any[],
    availW: number,
    availH: number,
    vhostGap: number,
  ) {
    const N = layouts.length;
    if (N === 0) return { columns: [], scale: 1 };

    // Sort by height descending to pack tall items first
    const sortedLayouts = [...layouts].sort((a, b) => b.intrinsicH - a.intrinsicH);

    let bestScale = 0;
    let bestColumns: any[][] = [];

    // Try different numbers of columns (from 1 to N)
    for (let numCols = 1; numCols <= N; numCols++) {
      // Initialize buckets
      const buckets: ColumnBucket[] = Array.from({ length: numCols }, () => ({
        items: [],
        totalHeight: 0,
        maxWidth: 0,
      }));

      // Distribute items into the shortest column (Load Balancing)
      sortedLayouts.forEach((layout) => {
        // Find bucket with minimum height
        let minBucket = buckets[0];
        for (let i = 1; i < buckets.length; i++) {
          if (buckets[i].totalHeight < minBucket.totalHeight) {
            minBucket = buckets[i];
          }
        }

        minBucket.items.push(layout);
        minBucket.totalHeight += layout.intrinsicH + vhostGap;
        minBucket.maxWidth = Math.max(minBucket.maxWidth, layout.intrinsicW);
      });

      // Calculate total dimensions for this arrangement
      let totalWidth = 0;
      let totalHeight = 0;
      buckets.forEach((b) => {
        totalWidth += b.maxWidth;
        totalHeight = Math.max(totalHeight, b.totalHeight);
      });
      totalWidth += (numCols - 1) * vhostGap;
      totalHeight -= vhostGap; // Remove last gap

      // Check if it fits
      if (totalWidth <= availW && totalHeight <= availH) {
        const scale = Math.min(availW / totalWidth, availH / totalHeight);
        if (scale > bestScale) {
          bestScale = scale;
          bestColumns = buckets.map((b) => b.items);
        }
      } else if (totalWidth <= availW) {
        // Allow overflowing height if width fits, just to find a layout
        const scale = Math.min(availW / totalWidth, availH / totalHeight);
        if (scale > bestScale) {
          bestScale = scale;
          bestColumns = buckets.map((b) => b.items);
        }
      }
    }

    // Fallback if nothing fits well (e.g. 1 column)
    if (bestColumns.length === 0) {
      bestColumns = [sortedLayouts];
    }

    return { columns: bestColumns, scale: Math.max(bestScale, 0) };
  }

  /* ------------------------------------------------------------------ */
  /*  Main entry point                                                  */
  /* ------------------------------------------------------------------ */

  equalizeAndNormalize(newHistory: boolean = true) {
    const cmds: Command[] = [];

    const VHOST_PADDING = 80;
    const VHOST_GAP = 60;
    const ROW_GAP = 30;
    const CANVAS_PADDING = 40;

    const { xKeys, xMin, contentWidth, visibleVhosts } = this.buildVhostLayouts(
      VHOST_PADDING,
      ROW_GAP,
    );

    const N = visibleVhosts.length;
    if (N === 0) return;

    const canvasEl = document.getElementById("canvas") as HTMLDivElement;
    const canvasW = canvasEl?.clientWidth ?? 1200;
    const canvasH = canvasEl?.clientHeight ?? 800;
    const availW = canvasW - CANVAS_PADDING * 2;
    const availH = canvasH - CANVAS_PADDING * 2;

    // Use Column Packing instead of Grid
    const { columns } = this.findBestColumnArrangement(
      visibleVhosts,
      availW,
      availH,
      VHOST_GAP,
    );

    // Position vhosts column by column
    let currentX = CANVAS_PADDING;

    columns.forEach((colItems: any[]) => {
      let currentY = CANVAS_PADDING;
      // Determine column width based on the widest vhost in this column
      const colWidth = Math.max(...colItems.map((vl: any) => vl.intrinsicW));

      colItems.forEach((vl: any) => {
        const vhostX = currentX;
        const vhostY = currentY;

        // Update vhost position
        cmds.push(
          new UpdateNodeCmd(this.state, vl.vhost.id, {
            x: vhostX,
            y: vhostY,
            w: vl.intrinsicW,
            h: vl.intrinsicH,
          }),
        );

        // Position blocks inside vhost
        xKeys.forEach((k) => {
          const arr = vl.cols[k] || [];
          const c = arr.length;
          if (c === 0) return;

          const d = DEFAULTS[this.COL_MAP[k]];
          const blockW = d?.w ?? (arr[0] as any).w;
          const normalizedColX = (X_POS[k] as number) - xMin;

          arr.forEach((n, index) => {
            const targetH = DEFAULTS[n.type as keyof typeof DEFAULTS]?.h ?? n.h;
            const targetX = vhostX + VHOST_PADDING + normalizedColX;

            const contentAreaH = vl.intrinsicH - VHOST_PADDING * 2;
            let targetY: number;
            if (c === 1) {
              targetY = vhostY + VHOST_PADDING + (contentAreaH - targetH) / 2;
            } else {
              targetY = vhostY + VHOST_PADDING + index * (contentAreaH / (c - 1)) - targetH / 2;
            }

            cmds.push(
              new UpdateNodeCmd(this.state, n.id, {
                x: targetX,
                y: targetY,
                w: blockW,
                h: targetH,
              }),
            );
          });
        });

        // Separator logic
        const msgNormX = 0;
        const pubNormX = (X_POS['pub'] as number) - xMin;
        const msgW = DEFAULTS['message']?.w ?? 100;

        const sepX = vhostX + VHOST_PADDING + (msgNormX + msgW + pubNormX) / 2;
        const sepY = vhostY + VHOST_PADDING;
        const sepH = vl.intrinsicH - VHOST_PADDING * 2;

        let sepNode = this.state.getNodes().find((n: any) => n.type === "separator" && n.vhostId === vl.vhost.id);

        if (!sepNode && (vl.cols.msg?.length > 0 || vl.cols.pub?.length > 0)) {
          cmds.push(
            new AddNodeCmd(this.state, {
              id: `${vl.vhost.id}_sep`,
              type: "separator",
              vhostId: vl.vhost.id,
              x: sepX,
              y: sepY,
              w: 10,
              h: sepH,
            } as any)
          );
        } else if (sepNode) {
          cmds.push(
            new UpdateNodeCmd(this.state, sepNode.id, {
              x: sepX,
              y: sepY,
              h: sepH,
            }),
          );
        }

        // Move Y down for the next item in this column
        currentY += vl.intrinsicH + VHOST_GAP;
      });

      // Move X right for the next column
      currentX += colWidth + VHOST_GAP;
    });

    if (cmds.length > 0) {
      if (newHistory) {
        this.history.execute(new BatchCmd(cmds, this.state));
      } else {
        cmds.forEach((cmd) => cmd.execute(true));
        this.state.emit("change", { type: "equalizeAndNormalize" });
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Tidy                                                              */
  /* ------------------------------------------------------------------ */

  tidyDiagram() {
    (Object.keys(X_POS) as (keyof typeof X_POS)[]).forEach((k) => {
      X_POS[k] = {
        msg: -253,
        pub: 50,
        ex: 325,
        bi: 710,
        q: 995,
        con: 1500,
      }[k] ?? 0;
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
          const cw = canvasEl.clientWidth;
          const ch = canvasEl.clientHeight;
          const newScale = Math.min(1, Math.min(cw / (v.w + 100), ch / (v.h + 100)));
          this.viewport.scale = Math.max(0.15, Math.min(1, newScale));
          this.viewport.panX = (cw - v.w * this.viewport.scale) / 2 - v.x * this.viewport.scale;
          this.viewport.panY = (ch - v.h * this.viewport.scale) / 2 - v.y * this.viewport.scale;
          this.viewport.apply();
        }
      }
    } else {
      this.viewport.fitToNodes(this.state.getNodes());
    }
  }
}