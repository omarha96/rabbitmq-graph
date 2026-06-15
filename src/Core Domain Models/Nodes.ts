import type { CommonNodeData, EdgeData, NodeData, Point, CommonNodeModel, VHostNodeData, KnownNodeType, Bounds } from "../../types";

// ── 1. Core Domain Models ──
export class NodeModel<T extends KnownNodeType | "vhost" = KnownNodeType> {
  public type: T;
  public id: string;
  public x: number;
  public y: number;
  public w: number;
  public h: number;
  public label?: string;
  public subLabel?: string;
  public color?: string;
  public rotation: number;
  public vhostId: string | null;
  public dragOffset?: { x: number; y: number };

  constructor(data: NodeData<T>) {
    this.id = data.id;
    this.type = data.type as T;
    this.x = data.x;
    this.y = data.y;
    this.w = data.w || 0;
    this.h = data.h || 0;
    this.label = data.label;
    this.subLabel = data.sub || data.subLabel;
    this.color = data.color;
    this.rotation = data.rotate || data.rotation || 0;
    this.vhostId = data.vhostId !== undefined ? data.vhostId : null;
  }
  public getCenter(): Point {
    return { x: this.x + this.w / 2, y: this.y + this.h / 2 };
  }

  public getBounds(): Bounds {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  public containsPoint(px: number, py: number): boolean {
    return (
      px >= this.x &&
      px <= this.x + this.w &&
      py >= this.y &&
      py <= this.y + this.h
    );
  }

  public serialize(): CommonNodeData {
    return {
      id: this.id,
      type: this.type,
      x: this.x,
      y: this.y,
      w: this.w,
      h: this.h,
      label: this.label,
      sub: this.subLabel,
      color: this.color,
      rotate: this.rotation,
      vhostId: this.vhostId,
    };
  }
}

export class VHostNodeModel extends NodeModel<"vhost"> {
  constructor(data: CommonNodeData<"vhost">) {
    super(data);
  }
}

export class EdgeModel {
  public id: string;
  public src: string;
  public tgt: string;
  public controlPoints: Point[];

  constructor(data: EdgeData) {
    this.id = data.id;
    this.src = data.src;
    this.tgt = data.tgt;
    this.controlPoints = data.controlPoints || [];
  }
  serialize() {
    return {
      id: this.id,
      src: this.src,
      tgt: this.tgt,
      cps: this.controlPoints,
    };
  }
}

export class NodeFactory {
  static create(data: CommonNodeData): CommonNodeModel {
    return data.type === "vhost"
      ? new VHostNodeModel(data as VHostNodeData)
      : new NodeModel(data);
  }
}
