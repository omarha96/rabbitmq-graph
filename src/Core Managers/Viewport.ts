import type { CommonNodeModel } from "../../types";

export class Viewport {
  public canvasEl: HTMLDivElement;
  public worldEl: HTMLDivElement;
  public svgEl: SVGSVGElement;
  public zoomLabelEl: HTMLDivElement;
  public scale: number = 1;
  public panX: number = 40;
  public panY: number = 40;

  constructor(
    canvasEl: HTMLDivElement,
    worldEl: HTMLDivElement,
    svgEl: SVGSVGElement,
    zoomLabelEl: HTMLDivElement,
  ) {
    this.canvasEl = canvasEl;
    this.worldEl = worldEl;
    this.svgEl = svgEl;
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