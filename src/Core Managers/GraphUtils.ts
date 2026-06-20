import { DiagramState } from "../Core Managers";

export class GraphUtils {
  static bfsUp(state: DiagramState, startIds: string[]) {
    const visited = new Set(startIds);
    const queue = [...startIds];
    while (queue.length) {
      const cur = queue.shift();
      state.getEdges().forEach((e) => {
        if (e.tgt === cur && !visited.has(e.src)) {
          visited.add(e.src);
          queue.push(e.src);
        }
      });
    }
    return visited;
  }

  static bfsDown(state: DiagramState, startIds: string[]) {
    const visited = new Set(startIds),
      queue = [...startIds];
    while (queue.length) {
      const cur = queue.shift();
      state.getEdges().forEach((e: any) => {
        if (e.src === cur && !visited.has(e.tgt)) {
          visited.add(e.tgt);
          queue.push(e.tgt);
        }
      });
    }
    return visited;
  }
  static predecessors(state: DiagramState, id: string) {
    return state
      .getEdges()
      .filter((e: any) => e.tgt === id)
      .map((e: any) => e.src);
  }
  static successors(state: DiagramState, id: string) {
    return state
      .getEdges()
      .filter((e: any) => e.src === id)
      .map((e: any) => e.tgt);
  }
  static bindingMatchesRoutingKey(rkStr: string, bpStr: string) {
    const rk = rkStr.toLowerCase().split("."),
      bp = bpStr.toLowerCase().split(".");
    const dp = Array.from(
      { length: rk.length + 1 },
      () => new Uint8Array(bp.length + 1),
    );
    dp[0][0] = 1;
    for (let j = 1; j <= bp.length; j++)
      if (bp[j - 1] === "#") dp[0][j] = dp[0][j - 1];
    for (let i = 1; i <= rk.length; i++) {
      for (let j = 1; j <= bp.length; j++) {
        if (bp[j - 1] === "#") dp[i][j] = dp[i][j - 1] | dp[i - 1][j];
        else if (bp[j - 1] === "*") dp[i][j] = dp[i - 1][j - 1];
        else dp[i][j] = dp[i - 1][j - 1] & (rk[i - 1] === bp[j - 1] ? 1 : 0);
      }
    }
    return !!dp[rk.length][bp.length];
  }
  static getSmartConnected(state: DiagramState, startId: string) {
    const n = state.getNode(startId);
    if (!n) return new Set([startId]);
    const highlighted = new Set([startId]);
    state.getNodes().forEach((node: any) => {
      if (node.type === "separator") highlighted.add(node.id);
    });
    if (n.type === "message") {
      const pubIds = this.successors(state, startId);
      pubIds.forEach((pid) => highlighted.add(pid));
      pubIds.forEach((pubId) => {
        this.successors(state, pubId).forEach((exId) => {
          const matched = state
            .getEdges()
            .filter((e: any) => e.src === exId)
            .map((e: any) => e.tgt)
            .filter((id: string) => {
              const bn = state.getNode(id);
              return (
                bn &&
                bn.type === "binding" &&
                n.label &&
                bn.label &&
                this.bindingMatchesRoutingKey(n.label, bn.label)
              );
            });
          if (matched.length) {
            highlighted.add(exId);
            matched.forEach((id: string) => {
              highlighted.add(id);
              this.bfsDown(state, [id]).forEach((x) => highlighted.add(x));
            });
          }
        });
      });
      return highlighted;
    }
    if (n.type === "publisher") {
      this.predecessors(state, startId).forEach((id) => highlighted.add(id));
      this.bfsDown(state, [startId]).forEach((id) => highlighted.add(id));
      return highlighted;
    }
    if (n.type === "binding") {
      this.predecessors(state, startId)
        .filter((pid) => {
          const pn = state.getNode(pid);
          return pn && pn.type === "exchange";
        })
        .forEach((exId) => {
          highlighted.add(exId);
          this.predecessors(state, exId).forEach((pid) => highlighted.add(pid));
        });
      this.bfsDown(state, [startId]).forEach((id) => highlighted.add(id));
      return highlighted;
    }
    if (n.type === "exchange") {
      this.bfsDown(state, [startId]).forEach((id) => highlighted.add(id));
      this.predecessors(state, startId).forEach((pid) => highlighted.add(pid));
      return highlighted;
    }
    if (n.type === "queue") {
      const bindingIds = this.predecessors(state, startId).filter((pid) => {
        const pn = state.getNode(pid);
        return pn && pn.type === "binding";
      });
      bindingIds.forEach((bid) => highlighted.add(bid));
      this.bfsDown(state, [startId]).forEach((id) => highlighted.add(id));
      bindingIds.forEach((bid) => {
        this.predecessors(state, bid)
          .filter((pid) => {
            const pn = state.getNode(pid);
            return pn && pn.type === "exchange";
          })
          .forEach((exId) => {
            highlighted.add(exId);
            this.predecessors(state, exId).forEach((pid) =>
              highlighted.add(pid),
            );
          });
      });
      return highlighted;
    }
    if (n.type === "consumer") {
      const queueIds = this.predecessors(state, startId).filter((pid) => {
        const pn = state.getNode(pid);
        return pn && pn.type === "queue";
      });
      queueIds.forEach((qid) => highlighted.add(qid));
      queueIds.forEach((qid) => {
        this.predecessors(state, qid)
          .filter((pid) => {
            const pn = state.getNode(pid);
            return pn && pn.type === "binding";
          })
          .forEach((bid) => {
            highlighted.add(bid);
            this.predecessors(state, bid)
              .filter((pid) => {
                const pn = state.getNode(pid);
                return pn && pn.type === "exchange";
              })
              .forEach((exId) => {
                highlighted.add(exId);
                this.predecessors(state, exId).forEach((pid) =>
                  highlighted.add(pid),
                );
              });
          });
      });
      return highlighted;
    }
    state.getEdges().forEach((e: any) => {
      if (e.src === startId) highlighted.add(e.tgt);
      if (e.tgt === startId) highlighted.add(e.src);
    });
    return highlighted;
  }
}