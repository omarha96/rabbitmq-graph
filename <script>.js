<script>
      "use strict";

      const PALETTE = [
        "#1e293b",
        "#334155",
        "#4f46e5",
        "#7c3aed",
        "#a21caf",
        "#db2777",
        "#e11d48",
        "#dc2626",
        "#ea580c",
        "#d97706",
        "#ca8a04",
        "#65a30d",
        "#16a34a",
        "#0d9488",
        "#0891b2",
        "#0369a1",
        "#1d4ed8",
        "#4338ca",
        "#6366f1",
        "#64748b",
      ];
      const FILL_OP = "1a";
      const DEFAULTS = {
        publisher: {
          label: "Publisher",
          sub: "",
          w: 140,
          h: 58,
          color: "#4f46e5",
        },
        exchange: {
          label: "Exchange",
          sub: "",
          w: 180,
          h: 85,
          color: "#d97706",
        },
        queue: { label: "", sub: "", w: 350, h: 50, color: "#d97706" },
        consumer: {
          label: "Consumer",
          sub: "",
          w: 165,
          h: 58,
          color: "#15803d",
        },
        message: { label: "Message", sub: "", w: 150, h: 60, color: "#db2777" },
        binding: { label: "#", sub: "", w: 110, h: 36, color: "#475569" },
        separator: { label: "", sub: "", w: 12, h: 260, color: "#64748b" },
        dlq: { label: "", sub: "", w: 350, h: 50, color: "#dc2626" },
      };

      let nodes = [],
        edges = [],
        selId = null,
        uid = 0;
      let history = [],
        histIdx = -1;
      let scale = 1,
        panX = 40,
        panY = 40;
      let panning = false,
        panStart = { x: 0, y: 0 };
      let panTool = false;
      let spacePan = false;
      let dragId = null,
        dragOff = { x: 0, y: 0 },
        dragMoved = false;
      let resId = null,
        resStart = {};
      let rotId = null,
        rotStart = {};
      let connMode = false,
        connSrc = null;
      let cpDrag = null;
      let hoveredId = null;
      let groupSel = [];
      let selBox = null;
      let selStart = null;
      let arrowMoved = false;
      let arrowKeys = {
        ArrowUp: false,
        ArrowDown: false,
        ArrowLeft: false,
        ArrowRight: false,
      };
      let ctrlHeld = false;
      let lockedPathId = null; // node that anchors the Ctrl-locked path
      let navRepeatTimeout = null;
      let navRepeatInterval = null;
      let pathDragState = null;
      let keyboardNavId = null;

      const world = document.getElementById("world");
      const svgEl = document.getElementById("svg-layer");
      const canvas = document.getElementById("canvas");
      const sidebar = document.getElementById("sidebar");

      function snap() {
        const s = {
          nodes: nodes.map((n) => ({ ...n })),
          edges: edges.map((e) => ({
            ...e,
            cps: (e.cps || []).map((p) => ({ ...p })),
          })),
        };
        history = history.slice(0, histIdx + 1);
        history.push(s);
        if (history.length > 100) history.shift();
        histIdx = history.length - 1;
        syncUR();
        requestAnimationFrame(updateStats);
      }
      function syncUR() {
        document.getElementById("btn-undo").disabled = histIdx <= 0;
        document.getElementById("btn-redo").disabled =
          histIdx >= history.length - 1;
      }
      function restoreSnap(s) {
        world.querySelectorAll(".node-wrap").forEach((e) => e.remove());
        svgEl
          .querySelectorAll(".edge-path,.edge-hit,.edge-cp-group")
          .forEach((e) => e.remove());
        nodes = s.nodes.map((n) => ({ ...n }));
        edges = s.edges.map((e) => ({
          ...e,
          cps: (e.cps || []).map((p) => ({ ...p })),
        }));
        selId = null;
        document.getElementById("panel").classList.remove("visible");
        document.getElementById("stats-panel").style.display = "block";
        nodes.forEach((n) => createNodeEl(n));
        renderEdges();
      }
      function undo() {
        if (histIdx > 0) {
          histIdx--;
          restoreSnap(history[histIdx]);
          syncUR();
        }
      }
      function redo() {
        if (histIdx < history.length - 1) {
          histIdx++;
          restoreSnap(history[histIdx]);
          syncUR();
        }
      }

      function buildShape(type, w, h, color) {
        const ns = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("width", w);
        svg.setAttribute("height", h);
        svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
        svg.style.cssText = "display:block;overflow:visible";
        const mk = (t) => document.createElementNS(ns, t);
        const fill = color + FILL_OP,
          sw = 1.5;
        let shape;
        if (type === "publisher") {
          const t = Math.min(15, h * 0.26);
          const pts = [
            [0, 0],
            [w - t, 0],
            [w, h / 2],
            [w - t, h],
            [0, h],
          ];
          const r = Math.min(8, Math.max(2, h * 0.06));
          const off = (a, b, dv) => {
            const vx = b[0] - a[0],
              vy = b[1] - a[1];
            const L = Math.hypot(vx, vy) || 1;
            return [a[0] + (vx / L) * dv, a[1] + (vy / L) * dv];
          };
          const N = pts.length;
          let d = "";
          for (let i = 0; i < N; i++) {
            const cur = pts[i],
              prev = pts[(i - 1 + N) % N],
              next = pts[(i + 1) % N];
            const start = off(cur, prev, r);
            const end = off(cur, next, r);
            if (i === 0) d += `M ${start[0].toFixed(2)},${start[1].toFixed(2)}`;
            else d += ` L ${start[0].toFixed(2)},${start[1].toFixed(2)}`;
            d += ` Q ${cur[0].toFixed(2)},${cur[1].toFixed(2)} ${end[0].toFixed(2)},${end[1].toFixed(2)}`;
          }
          d += " Z";
          shape = mk("path");
          shape.setAttribute("d", d);
          shape.setAttribute("stroke-linejoin", "round");
          shape.setAttribute("stroke-linecap", "round");
        } else if (type === "consumer") {
          const t = Math.min(15, h * 0.26);
          const pts = [
            [t, 0],
            [w, 0],
            [w, h],
            [t, h],
            [0, h / 2],
          ];
          const r = Math.min(8, Math.max(2, h * 0.06));
          const off = (a, b, dv) => {
            const vx = b[0] - a[0],
              vy = b[1] - a[1];
            const L = Math.hypot(vx, vy) || 1;
            return [a[0] + (vx / L) * dv, a[1] + (vy / L) * dv];
          };
          const N = pts.length;
          let d = "";
          for (let i = 0; i < N; i++) {
            const cur = pts[i],
              prev = pts[(i - 1 + N) % N],
              next = pts[(i + 1) % N];
            const start = off(cur, prev, r);
            const end = off(cur, next, r);
            if (i === 0) d += `M ${start[0].toFixed(2)},${start[1].toFixed(2)}`;
            else d += ` L ${start[0].toFixed(2)},${start[1].toFixed(2)}`;
            d += ` Q ${cur[0].toFixed(2)},${cur[1].toFixed(2)} ${end[0].toFixed(2)},${end[1].toFixed(2)}`;
          }
          d += " Z";
          shape = mk("path");
          shape.setAttribute("d", d);
          shape.setAttribute("stroke-linejoin", "round");
          shape.setAttribute("stroke-linecap", "round");
        } else if (type === "exchange") {
          shape = mk("rect");
          shape.setAttribute("x", "1");
          shape.setAttribute("y", "1");
          shape.setAttribute("width", w - 2);
          shape.setAttribute("height", h - 2);
          shape.setAttribute("rx", h / 3);
        } else if (type === "queue") {
          shape = mk("rect");
          shape.setAttribute("x", "1");
          shape.setAttribute("y", "1");
          shape.setAttribute("width", w - 2);
          shape.setAttribute("height", h - 2);
          shape.setAttribute("rx", (h - 2) / 2);
        } else if (type === "message") {
          shape = mk("rect");
          shape.setAttribute("x", "1");
          shape.setAttribute("y", "1");
          shape.setAttribute("width", w - 2);
          shape.setAttribute("height", h - 2);
          shape.setAttribute("rx", "4");
        } else if (type === "separator") {
          shape = mk("line");
          shape.setAttribute("x1", w / 2);
          shape.setAttribute("x2", w / 2);
          shape.setAttribute("y1", "1");
          shape.setAttribute("y2", h - 1);
          shape.setAttribute("stroke-linecap", "round");
          shape.setAttribute("stroke-dasharray", "6 5");
        } else if (type === "binding") {
          shape = mk("rect");
          shape.setAttribute("x", "1");
          shape.setAttribute("y", "1");
          shape.setAttribute("width", w - 2);
          shape.setAttribute("height", h - 2);
          shape.setAttribute("rx", "3");
          shape.setAttribute("stroke-dasharray", "5 3");
        }
        shape.setAttribute("fill", type === "separator" ? "none" : fill);
        shape.setAttribute("stroke", color);
        shape.setAttribute("stroke-width", sw);
        shape.classList.add("node-svg-shape");
        const ring = shape.cloneNode();
        ring.setAttribute("fill", "none");
        ring.setAttribute("stroke", "#2563eb");
        ring.setAttribute("stroke-width", "2");
        ring.removeAttribute("stroke-dasharray");
        ring.classList.add("sel-ring");
        svg.appendChild(shape);
        svg.appendChild(ring);
        return svg;
      }

      function createNodeEl(n) {
        const wrap = document.createElement("div");
        wrap.className = "node-wrap";
        wrap.id = n.id;
        wrap.dataset.type = n.type;
        wrap.style.cssText = `left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px;position:absolute;transform:rotate(${n.rotate || 0}deg) scale(0.88);opacity:0;transition:opacity .14s,transform .14s`;
        requestAnimationFrame(() => {
          wrap.style.transform = `rotate(${n.rotate || 0}deg) scale(1)`;
          wrap.style.opacity = "1";
          // Remove inline opacity after animation so CSS class rules (hover-active dimming) take over
          setTimeout(() => {
            wrap.style.opacity = "";
            wrap.style.transition = "";
          }, 160);
        });
        if (n.type === "separator") wrap.style.cursor = "grab";
        const svgWrap = document.createElement("div");
        svgWrap.className = "node-svg";
        svgWrap.appendChild(buildShape(n.type, n.w, n.h, n.color));
        wrap.appendChild(svgWrap);
        const lw = document.createElement("div");
        lw.className = "node-lbl";
        lw.style.color = n.color;
        if (n.type !== "separator") {
          const lm = document.createElement("div");
          lm.className = "node-lbl-main";
          lm.textContent = n.label;
          lw.appendChild(lm);
          if (n.sub) {
            const ls = document.createElement("div");
            ls.className = "node-lbl-sub";
            ls.textContent = n.sub;
            lw.appendChild(ls);
          }
        }
        wrap.appendChild(lw);

        const handleContainer = document.createElement("div");
        handleContainer.style.position = "absolute";
        handleContainer.style.top = "0";
        handleContainer.style.left = "0";
        handleContainer.style.width = "100%";
        handleContainer.style.height = "100%";
        handleContainer.style.pointerEvents = "none";
        handleContainer.style.zIndex = "25";
        wrap.appendChild(handleContainer);

        if (n.type === "separator") {
          wrap.addEventListener("pointerdown", (e) => onNodeDown(e, n.id));
          wrap.addEventListener("pointerenter", () => onHoverEnter(n.id));
          wrap.addEventListener("pointerleave", () => onHoverLeave());

          const rh = document.createElement("div");
          rh.className = "resize-handle sep-resize";
          rh.style.pointerEvents = "all";
          rh.style.position = "absolute";
          rh.addEventListener("pointerdown", (e) => startResize(e, n.id));
          handleContainer.appendChild(rh);

          world.appendChild(wrap);
          if (selId === n.id) wrap.classList.add("selected");
          return wrap;
        }

        const del = document.createElement("div");
        del.className = "delete-btn";
        del.textContent = "✕";
        del.style.pointerEvents = "all";
        del.style.position = "absolute";
        del.style.top = "-8px";
        del.style.right = "-8px";
        del.addEventListener("pointerdown", (e) => {
          e.stopPropagation();
          doDelete(n.id);
        });
        handleContainer.appendChild(del);

        const rh = document.createElement("div");
        rh.className = "resize-handle";
        rh.style.bottom = "-5px";
        rh.style.right = "-5px";
        rh.style.pointerEvents = "all";
        rh.style.position = "absolute";
        rh.addEventListener("pointerdown", (e) => startResize(e, n.id));
        handleContainer.appendChild(rh);

        const rot = document.createElement("div");
        rot.className = "rotate-handle";
        rot.innerHTML = "↻";
        rot.title = "Drag to rotate";
        rot.style.pointerEvents = "all";
        rot.style.position = "absolute";
        rot.style.top = "-10px";
        rot.style.left = "50%";
        rot.style.transform = "translateX(-50%)";
        rot.addEventListener("pointerdown", (e) => startRotate(e, n.id));
        handleContainer.appendChild(rot);

        wrap.addEventListener("pointerdown", (e) => onNodeDown(e, n.id));
        wrap.addEventListener("pointerenter", () => onHoverEnter(n.id));
        wrap.addEventListener("pointerleave", () => onHoverLeave());
        world.appendChild(wrap);
        if (selId === n.id) wrap.classList.add("selected");
        return wrap;
      }
      function refreshNode(n) {
        const old = document.getElementById(n.id);
        if (old) old.remove();
        createNodeEl(n);
      }
      function posNode(n) {
        const el = document.getElementById(n.id);
        if (!el) return;
        el.style.left = n.x + "px";
        el.style.top = n.y + "px";
        el.style.width = n.w + "px";
        el.style.height = n.h + "px";
        el.style.transform = `rotate(${n.rotate || 0}deg)`;
      }

      function bfsUp(startIds) {
        const visited = new Set(startIds);
        const queue = [...startIds];
        while (queue.length) {
          const cur = queue.shift();
          edges.forEach((e) => {
            if (e.tgt === cur && !visited.has(e.src)) {
              visited.add(e.src);
              queue.push(e.src);
            }
          });
        }
        return visited;
      }
      function bfsDown(startIds) {
        const visited = new Set(startIds);
        const queue = [...startIds];
        while (queue.length) {
          const cur = queue.shift();
          edges.forEach((e) => {
            if (e.src === cur && !visited.has(e.tgt)) {
              visited.add(e.tgt);
              queue.push(e.tgt);
            }
          });
        }
        return visited;
      }
      function predecessors(id) {
        const ps = [];
        edges.forEach((e) => {
          if (e.tgt === id) ps.push(e.src);
        });
        return ps;
      }
      function successors(id) {
        const ss = [];
        edges.forEach((e) => {
          if (e.src === id) ss.push(e.tgt);
        });
        return ss;
      }
      function findExchangesUpstream(startId) {
        const n = nodes.find((x) => x.id === startId);
        if (!n) return [];
        if (n.type === "exchange") return [startId];
        const exIds = [];
        const visited = new Set([startId]);
        const queue = [startId];
        while (queue.length) {
          const cur = queue.shift();
          edges.forEach((e) => {
            if (e.tgt === cur && !visited.has(e.src)) {
              visited.add(e.src);
              const sn = nodes.find((x) => x.id === e.src);
              if (sn && sn.type === "exchange") exIds.push(e.src);
              else queue.push(e.src);
            }
          });
        }
        return exIds;
      }
      function bindingMatchesRoutingKey(routingKey, bindingPattern) {
        const rk = routingKey.toLowerCase().split(".");
        const bp = bindingPattern.toLowerCase().split(".");
        const R = rk.length,
          B = bp.length;
        const dp = Array.from({ length: R + 1 }, () => new Uint8Array(B + 1));
        dp[0][0] = 1;
        for (let j = 1; j <= B; j++)
          if (bp[j - 1] === "#") dp[0][j] = dp[0][j - 1];
        for (let i = 1; i <= R; i++) {
          for (let j = 1; j <= B; j++) {
            if (bp[j - 1] === "#") dp[i][j] = dp[i][j - 1] | dp[i - 1][j];
            else if (bp[j - 1] === "*") dp[i][j] = dp[i - 1][j - 1];
            else
              dp[i][j] = dp[i - 1][j - 1] & (rk[i - 1] === bp[j - 1] ? 1 : 0);
          }
        }
        return !!dp[R][B];
      }
      function matchingBindingsForExchange(exId, msgLabel) {
        return successors(exId).filter((id) => {
          const n = nodes.find((x) => x.id === id);
          return (
            n &&
            n.type === "binding" &&
            bindingMatchesRoutingKey(msgLabel, n.label)
          );
        });
      }
      function upstreamMsgsForExchange(exId) {
        const ex = nodes.find((x) => x.id === exId);
        if (!ex) return [];
        const pubIds = predecessors(exId);
        const allMsgIds = [];
        pubIds.forEach((pubId) => {
          predecessors(pubId).forEach((mid) => {
            const mn = nodes.find((x) => x.id === mid);
            if (mn && mn.type === "message") allMsgIds.push(mid);
          });
        });
        const bindings = successors(exId).filter((id) => {
          const n = nodes.find((x) => x.id === id);
          return n && n.type === "binding";
        });
        if (!bindings.length) return [];
        return allMsgIds.filter((mid) => {
          const mn = nodes.find((x) => x.id === mid);
          return (
            mn &&
            bindings.some((bid) => {
              const bn = nodes.find((x) => x.id === bid);
              return bn && bindingMatchesRoutingKey(mn.label, bn.label);
            })
          );
        });
      }
      function upstreamMsgsForBinding(bindingId) {
        const binding = nodes.find((x) => x.id === bindingId);
        if (!binding) return [];
        const exIds = predecessors(bindingId).filter((pid) => {
          const pn = nodes.find((x) => x.id === pid);
          return pn && pn.type === "exchange";
        });
        const ex = exIds.length ? nodes.find((x) => x.id === exIds[0]) : null;
        if (!ex) return [];
        const pubIds = predecessors(ex.id);
        const allMsgIds = [];
        pubIds.forEach((pubId) => {
          predecessors(pubId).forEach((mid) => {
            const mn = nodes.find((x) => x.id === mid);
            if (mn && mn.type === "message") allMsgIds.push(mid);
          });
        });
        return allMsgIds.filter((mid) => {
          const mn = nodes.find((x) => x.id === mid);
          return mn && bindingMatchesRoutingKey(mn.label, binding.label);
        });
      }
      function getSmartConnected(startId) {
        const n = nodes.find((x) => x.id === startId);
        if (!n) return new Set([startId]);
        const highlighted = new Set([startId]);
        nodes.forEach((node) => {
          if (node.type === "separator") {
            highlighted.add(node.id);
          }
        });
        if (n.type === "message") {
          const pubIds = successors(startId);
          pubIds.forEach((pid) => highlighted.add(pid));
          pubIds.forEach((pubId) => {
            successors(pubId).forEach((exId) => {
              const ex = nodes.find((x) => x.id === exId);
              if (!ex) return;
              const matchedBindings = matchingBindingsForExchange(
                exId,
                n.label,
              );
              if (matchedBindings.length) {
                highlighted.add(exId);
                matchedBindings.forEach((id) => highlighted.add(id));
                bfsDown(matchedBindings).forEach((id) => highlighted.add(id));
              }
            });
          });
          return highlighted;
        }
        if (n.type === "publisher") {
          predecessors(startId).forEach((id) => highlighted.add(id));
          bfsDown([startId]).forEach((id) => highlighted.add(id));
          return highlighted;
        }
        if (n.type === "binding") {
          const exIds = predecessors(startId).filter((pid) => {
            const pn = nodes.find((x) => x.id === pid);
            return pn && pn.type === "exchange";
          });
          exIds.forEach((exId) => {
            highlighted.add(exId);
            predecessors(exId).forEach((pid) => highlighted.add(pid));
            upstreamMsgsForBinding(startId).forEach((id) =>
              highlighted.add(id),
            );
          });
          bfsDown([startId]).forEach((id) => highlighted.add(id));
          return highlighted;
        }
        if (n.type === "exchange") {
          bfsDown([startId]).forEach((id) => highlighted.add(id));
          predecessors(startId).forEach((pid) => highlighted.add(pid));
          const ex = nodes.find((x) => x.id === startId);
          if (ex) {
            const connectedPublishers = predecessors(startId);
            connectedPublishers.forEach((pubId) => {
              predecessors(pubId).forEach((msgId) => {
                highlighted.add(msgId);
              });
              upstreamMsgsForExchange(startId).forEach((id) =>
                highlighted.add(id),
              );
            });
          }
          return highlighted;
        }
        if (n.type === "queue") {
          // Find bindings that feed this queue
          const bindingIds = predecessors(startId).filter((pid) => {
            const pn = nodes.find((x) => x.id === pid);
            return pn && pn.type === "binding";
          });
          bindingIds.forEach((bid) => highlighted.add(bid));
          bfsDown([startId]).forEach((id) => highlighted.add(id));
          // For each binding, walk up to exchange and highlight only matching messages
          bindingIds.forEach((bid) => {
            const exIds = predecessors(bid).filter((pid) => {
              const pn = nodes.find((x) => x.id === pid);
              return pn && pn.type === "exchange";
            });
            exIds.forEach((exId) => {
              highlighted.add(exId);
              predecessors(exId).forEach((pid) => highlighted.add(pid));
              upstreamMsgsForBinding(bid).forEach((id) => highlighted.add(id));
            });
          });
          return highlighted;
        }
        if (n.type === "consumer") {
          const queueIds = predecessors(startId).filter((pid) => {
            const pn = nodes.find((x) => x.id === pid);
            return pn && pn.type === "queue";
          });
          queueIds.forEach((qid) => highlighted.add(qid));
          queueIds.forEach((qid) => {
            const bindings = predecessors(qid).filter((pid) => {
              const pn = nodes.find((x) => x.id === pid);
              return pn && pn.type === "binding";
            });
            bindings.forEach((bid) => {
              highlighted.add(bid);
              const exIds = predecessors(bid).filter((pid) => {
                const pn = nodes.find((x) => x.id === pid);
                return pn && pn.type === "exchange";
              });
              exIds.forEach((exId) => highlighted.add(exId));
              exIds.forEach((exId) => {
                predecessors(exId).forEach((pid) => highlighted.add(pid));
              });
              upstreamMsgsForBinding(bid).forEach((id) => highlighted.add(id));
            });
          });
          return highlighted;
        }
        edges.forEach((e) => {
          if (e.src === startId) highlighted.add(e.tgt);
          if (e.tgt === startId) highlighted.add(e.src);
        });
        return highlighted;
      }
      let _hoverRaf = null;
      let _hoverPendingId = null;

      // Master hover/focus clear — call whenever interaction interrupts hover
      function clearHoverState() {
        // Cancel any pending rAF hover update
        if (_hoverRaf) {
          cancelAnimationFrame(_hoverRaf);
          _hoverRaf = null;
        }
        _hoverPendingId = null;
        hoveredId = null;
        world.classList.remove("hover-active");
        nodes.forEach((n) => {
          const el = document.getElementById(n.id);
          if (!el) return;
          el.classList.remove("dimmed", "highlighted");
        });
        svgEl.querySelectorAll(".edge-path").forEach((p) => {
          p.classList.remove("edge-dimmed", "edge-highlighted");
          p.style.opacity = "";
        });
      }
      function onHoverEnter(id) {
        if (connMode) return;
        // Throttle: buffer the pending id; only schedule one rAF at a time
        _hoverPendingId = id;
        if (_hoverRaf) return;
        _hoverRaf = requestAnimationFrame(() => {
          _hoverRaf = null;
          const targetId = _hoverPendingId;
          _hoverPendingId = null;
          // Abort if hover was cleared while we were waiting (drag/Ctrl/Escape)
          if (!targetId || !hoveredId) return;
          hoveredId = targetId;
          if (keyboardNavId && keyboardNavId !== targetId) {
            const prevEl = document.getElementById(keyboardNavId);
            if (prevEl) prevEl.classList.remove("focused");
            keyboardNavId = null;
          }
          const connected = getSmartConnected(targetId);
          world.classList.add("hover-active");
          nodes.forEach((n) => {
            const el = document.getElementById(n.id);
            if (!el) return;
            if (connected.has(n.id)) {
              el.classList.remove("dimmed");
              el.classList.add("highlighted");
            } else {
              el.classList.add("dimmed");
              el.classList.remove("highlighted");
            }
          });
          svgEl.querySelectorAll(".edge-path").forEach((p) => {
            const e = edges.find((x) => x.id === p.dataset.eid);
            if (!e) return;
            const rel = connected.has(e.src) && connected.has(e.tgt);
            p.classList.toggle("edge-dimmed", !rel);
            p.classList.toggle("edge-highlighted", rel);
          });
        }); // end rAF
      }
      function onHoverLeave() {
        if (connMode) return;
        hoveredId = null;
        if (keyboardNavId) {
          // Re-apply keyboard focus state using direct approach
          world.classList.add("hover-active");
          const connected = getSmartConnected(keyboardNavId);
          nodes.forEach((n) => {
            const el = document.getElementById(n.id);
            if (!el) return;
            if (connected.has(n.id)) {
              el.classList.remove("dimmed");
              el.classList.add("highlighted");
            } else {
              el.classList.add("dimmed");
              el.classList.remove("highlighted");
            }
          });
          svgEl.querySelectorAll(".edge-path").forEach((p) => {
            const e = edges.find((x) => x.id === p.dataset.eid);
            if (!e) return;
            const rel = connected.has(e.src) && connected.has(e.tgt);
            p.classList.toggle("edge-dimmed", !rel);
            p.classList.toggle("edge-highlighted", rel);
          });
          return;
        }
        world.classList.remove("hover-active");
        nodes.forEach((n) => {
          const el = document.getElementById(n.id);
          if (!el) return;
          el.classList.remove("dimmed", "highlighted");
        });
        svgEl.querySelectorAll(".edge-path").forEach((p) => {
          p.classList.remove("edge-dimmed", "edge-highlighted");
          p.style.opacity = "";
        });
      }

      function rndColor() {
        return PALETTE[Math.floor(Math.random() * PALETTE.length)];
      }
      function addNode(type) {
        if (connMode) exitConnect();
        const d = DEFAULTS[type];
        const cx = (canvas.clientWidth / 2 - panX) / scale;
        const cy = (canvas.clientHeight / 2 - panY) / scale;
        const n = {
          id: "n" + ++uid,
          type,
          x: cx - d.w / 2 + (Math.random() - 0.5) * 80,
          y: cy - d.h / 2 + (Math.random() - 0.5) * 80,
          w: d.w,
          h: d.h,
          label: d.label,
          sub: d.sub,
          color: rndColor(),
          rotate: 0,
        };
        nodes.push(n);
        createNodeEl(n);
        selectNode(n.id);
        snap();
      }

      function selectNode(id) {
        nodes.forEach((n) => {
          const el = document.getElementById(n.id);
          if (el) el.classList.remove("selected");
        });
        if (id) {
          const el = document.getElementById(id);
          if (el) el.classList.add("selected");
          selId = id;
          groupSel = [id];
          syncPanel(id);
          clearKeyboardFocus();
          document.getElementById("stats-panel").style.display = "none";
        } else {
          selId = null;
          groupSel = [];
          document.getElementById("panel").classList.remove("visible");
          document.getElementById("stats-panel").style.display = "block";
          requestAnimationFrame(updateStats);
          clearKeyboardFocus();
        }
      }
      function deselectAll() {
        nodes.forEach((n) => {
          const el = document.getElementById(n.id);
          if (el) el.classList.remove("selected");
        });
        selId = null;
        groupSel = [];
        document.getElementById("panel").classList.remove("visible");
        document.getElementById("stats-panel").style.display = "block";
        clearKeyboardFocus();
      }

      const PANEL_FIELDS = {
        message: { label: true, sub: false, rotate: true, resize: true },
        publisher: { label: true, sub: false, rotate: true, resize: true },
        exchange: { label: true, sub: false, rotate: true, resize: true },
        binding: { label: true, sub: false, rotate: false, resize: true },
        queue: { label: true, sub: false, rotate: false, resize: true },
        consumer: { label: true, sub: false, rotate: true, resize: true },
        separator: { label: false, sub: false, rotate: false, resize: true },
        dlq: { label: false, sub: false, rotate: false, resize: true },
      };
      function syncPanel(id) {
        const n = nodes.find((x) => x.id === id);
        if (!n) return;
        document.getElementById("panel").classList.add("visible");
        document.getElementById("panel-title").textContent =
          n.type.charAt(0).toUpperCase() + n.type.slice(1);
        const f = PANEL_FIELDS[n.type] || {
          label: true,
          sub: false,
          rotate: true,
          resize: true,
        };
        function rowVis(inputId, show) {
          const el = document.getElementById(inputId);
          if (!el) return;
          const row = el.closest(".pr");
          if (row) row.style.display = show ? "" : "none";
        }
        rowVis("pp-label", f.label);
        rowVis("pp-sub", f.sub);
        rowVis("pp-rot", f.rotate);
        rowVis("pp-w", f.resize);
        rowVis("pp-h", f.resize);
        if (f.label) document.getElementById("pp-label").value = n.label;
        if (f.sub) document.getElementById("pp-sub").value = n.sub || "";
        if (f.rotate) setSl("pp-rot", "vrot", n.rotate || 0, "°");
        if (f.resize) {
          setSl("pp-w", "vw", Math.round(n.w));
          setSl("pp-h", "vh", Math.round(n.h));
        }
        buildSwatches(n.color);
      }
      function setSl(ii, vi, val, suf = "") {
        document.getElementById(ii).value = val;
        document.getElementById(vi).textContent = val + suf;
      }
      function buildSwatches(active) {
        const c = document.getElementById("swatches");
        c.innerHTML = "";
        PALETTE.forEach((col) => {
          const s = document.createElement("div");
          s.className = "sw" + (col === active ? " active" : "");
          s.style.background = col;
          s.addEventListener("click", () => {
            upProp("color", col);
            c.querySelectorAll(".sw").forEach((x) =>
              x.classList.remove("active"),
            );
            s.classList.add("active");
          });
          c.appendChild(s);
        });
      }
      let _labelSnapTimer = null;
      function upProp(key, val) {
        if (!selId) return;
        const n = nodes.find((x) => x.id === selId);
        if (!n) return;
        n[key] = val;
        if (key === "rotate")
          document.getElementById("vrot").textContent = val + "°";
        if (key === "w")
          document.getElementById("vw").textContent = Math.round(val);
        if (key === "h")
          document.getElementById("vh").textContent = Math.round(val);
        if (key === "color" || key === "w" || key === "h") {
          refreshNode(n);
          renderEdges();
          snap();
        } else if (key === "label") {
          const el = document.getElementById(n.id);
          const lm = el && el.querySelector(".node-lbl-main");
          if (lm) lm.textContent = val;
          renderEdges();
          // Debounced snap so every keystroke doesn't flood history
          clearTimeout(_labelSnapTimer);
          _labelSnapTimer = setTimeout(() => snap(), 600);
        } else if (key === "sub") {
          const el = document.getElementById(n.id);
          const ls = el && el.querySelector(".node-lbl-sub");
          if (ls) ls.textContent = val;
          clearTimeout(_labelSnapTimer);
          _labelSnapTimer = setTimeout(() => snap(), 600);
        } else if (key === "rotate") {
          posNode(n);
          renderEdges();
          snap();
        }
      }

      function isPanActive() {
        return panTool || spacePan;
      }
      function togglePanTool() {
        panTool = !panTool;
        document.getElementById("btn-pan").classList.toggle("active", panTool);
        canvas.classList.toggle("pan-tool", panTool);
        if (panTool && connMode) exitConnect();
      }
      function applySpacePan(on) {
        spacePan = on;
        document.body.classList.toggle("space-pan", on);
      }

      function onNodeDown(e, id) {
        if (e.button !== 0) return;
        // On touch devices, node taps are single-finger — let the touch handler pan.
        // Only intercept if the user explicitly set pan-tool off or is doing connect.
        if (e.pointerType === "touch" && !connMode && !isPanActive()) {
          // Allow touch to fall through to canvas touch handlers for panning
          // but still handle single-tap select (no drag) via pointerup
          e.stopPropagation();
          dragMoved = false;
          // Mark that we came from a node touch so pointerup can select it
          dragId = id;
          return;
        }
        e.stopPropagation();
        dragMoved = false;
        clearActiveInteractions();

        if (e.shiftKey || e.ctrlKey) {
          const nodeEl = document.getElementById(id);
          if (nodeEl) {
            if (nodeEl.classList.contains("selected")) {
              nodeEl.classList.remove("selected");
              groupSel = groupSel.filter((sid) => sid !== id);
            } else {
              nodeEl.classList.add("selected");
              groupSel.push(id);
            }
          }
          // Fall through: set up drag so the newly toggled group can be dragged immediately
        }

        if (!groupSel.includes(id)) {
          selectNode(id);
        } else {
          if (groupSel.length === 1) syncPanel(id);
        }

        if (isPanActive()) {
          panning = true;
          panStart = { x: e.clientX - panX, y: e.clientY - panY };
          canvas.classList.add("panning");
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
        if (connMode) {
          dragId = id;
          return;
        }
        dragId = id;

        groupSel.forEach((selId) => {
          const n = nodes.find((x) => x.id === selId);
          if (n) {
            const offset = {
              x: (e.clientX - panX) / scale - n.x,
              y: (e.clientY - panY) / scale - n.y,
            };
            n.dragOffset = offset;
          }
        });

        e.currentTarget.setPointerCapture(e.pointerId);
      }

      function startResize(e, id) {
        e.stopPropagation();
        e.preventDefault();
        clearActiveInteractions();
        const n = nodes.find((x) => x.id === id);
        resId = id;
        resStart = { cx: e.clientX, cy: e.clientY, w: n.w, h: n.h };
        dragMoved = false;
        document.getElementById(id).classList.add("resizing");
        e.target.setPointerCapture(e.pointerId);
      }

      function startRotate(e, id) {
        e.stopPropagation();
        e.preventDefault();
        clearActiveInteractions();
        const n = nodes.find((x) => x.id === id);
        const el = document.getElementById(id);
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2,
          cy = rect.top + rect.height / 2;
        rotId = id;
        rotStart = {
          cx,
          cy,
          startAngle:
            Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI),
          startRot: n.rotate || 0,
        };
        el.classList.add("rotating");
        e.target.setPointerCapture(e.pointerId);
      }

      function startCpDrag(e, edgeId, cpIdx) {
        e.stopPropagation();
        e.preventDefault();
        clearActiveInteractions();
        const edge = edges.find((x) => x.id === edgeId);
        cpDrag = { edgeId, cpIdx, edge };
        dragMoved = false;
        e.target.setPointerCapture(e.pointerId);
      }

      document.addEventListener("pointermove", (e) => {
        if (selStart && !panning) {
          const rect = canvas.getBoundingClientRect();
          const curX = e.clientX - rect.left;
          const curY = e.clientY - rect.top;
          if (!selBox) {
            selBox = document.createElement("div");
            selBox.className = "selection-box";
            canvas.appendChild(selBox);
          }
          const left = Math.min(selStart.x, curX);
          const top = Math.min(selStart.y, curY);
          const width = Math.abs(curX - selStart.x);
          const height = Math.abs(curY - selStart.y);
          selBox.style.left = left + "px";
          selBox.style.top = top + "px";
          selBox.style.width = width + "px";
          selBox.style.height = height + "px";
          selBox.style.display = "block";
          const selWL = (left - panX) / scale;
          const selWT = (top - panY) / scale;
          const selWR = (left + width - panX) / scale;
          const selWB = (top + height - panY) / scale;
          groupSel = [];
          nodes.forEach((n) => {
            const el = document.getElementById(n.id);
            if (!el) return;
            const nL = n.x,
              nT = n.y,
              nR = n.x + n.w,
              nB = n.y + n.h;
            const intersects =
              nL < selWR && nR > selWL && nT < selWB && nB > selWT;
            el.classList.toggle("selected", intersects);
            if (intersects) groupSel.push(n.id);
          });
          return;
        }

        if (pathDragState) {
          e.preventDefault();
          const dist = Math.hypot(
            e.clientX - pathDragState.startX,
            e.clientY - pathDragState.startY,
          );
          if (dist > 4) {
            const r = canvas.getBoundingClientRect();
            const wx = (e.clientX - r.left - panX) / scale;
            const wy = (e.clientY - r.top - panY) / scale;
            const edgeObj = edges.find((x) => x.id === pathDragState.edgeId);
            if (!edgeObj) return;
            if (!pathDragState.spawned) {
              pathDragState.spawned = true;
              edgeObj.cps = edgeObj.cps || [];
              // Spawn at CURRENT pointer so CP sticks to finger/mouse from frame 1
              edgeObj.cps.splice(pathDragState.insertIdx, 0, { x: wx, y: wy });
              pathDragState.cpIdx = pathDragState.insertIdx;
            } else {
              if (edgeObj.cps[pathDragState.cpIdx] !== undefined) {
                edgeObj.cps[pathDragState.cpIdx] = { x: wx, y: wy };
              }
            }
            renderEdges();
          }
          return;
        }

        if (panning) {
          panX = e.clientX - panStart.x;
          panY = e.clientY - panStart.y;
          applyView();
          return;
        }
        if (rotId) {
          dragMoved = true;
          const n = nodes.find((x) => x.id === rotId);
          if (!n) return;
          const a =
            Math.atan2(e.clientY - rotStart.cy, e.clientX - rotStart.cx) *
            (180 / Math.PI);
          let r = rotStart.startRot + (a - rotStart.startAngle);
          if (e.shiftKey) r = Math.round(r / 15) * 15;
          n.rotate = Math.round(r);
          posNode(n);
          setSl("pp-rot", "vrot", n.rotate, "°");
          renderEdges();
          return;
        }
        if (resId) {
          dragMoved = true;
          const n = nodes.find((x) => x.id === resId);
          if (!n) return;
          const dx = (e.clientX - resStart.cx) / scale,
            dy = (e.clientY - resStart.cy) / scale;
          if (n.type === "separator") {
            n.h = Math.max(20, resStart.h + dy);
          } else {
            n.w = Math.max(60, resStart.w + dx);
            n.h = Math.max(30, resStart.h + dy);
          }
          setSl("pp-w", "vw", Math.round(n.w));
          setSl("pp-h", "vh", Math.round(n.h));
          refreshNode(n);
          renderEdges();
          return;
        }
        if (cpDrag) {
          dragMoved = true;
          const wx = (e.clientX - panX) / scale,
            wy = (e.clientY - panY) / scale;
          cpDrag.edge.cps[cpDrag.cpIdx] = { x: wx, y: wy };
          renderEdges();
          return;
        }
        if (dragId && !connMode) {
          dragMoved = true;
          groupSel.forEach((selId) => {
            const n = nodes.find((x) => x.id === selId);
            if (!n) return;
            if (!n.dragOffset) {
              n.dragOffset = {
                x: (e.clientX - panX) / scale - n.x,
                y: (e.clientY - panY) / scale - n.y,
              };
            }
            n.x = (e.clientX - panX) / scale - n.dragOffset.x;
            n.y = (e.clientY - panY) / scale - n.dragOffset.y;
            posNode(n);
          });
          renderEdges();
          return;
        }
        if (connMode && connSrc) {
          const r = canvas.getBoundingClientRect();
          updateTempLine(
            (e.clientX - r.left - panX) / scale,
            (e.clientY - r.top - panY) / scale,
          );
        }
      });

      document.addEventListener("pointerup", (e) => {
        // Clear stuck hover whenever any drag-type interaction ends
        if (dragId || resId || rotId || pathDragState) clearHoverState();

        if (pathDragState) {
          if (!pathDragState.spawned) {
            edges = edges.filter((x) => x.id !== pathDragState.edgeId);
            renderEdges();
            snap();
          } else {
            snap();
          }
          pathDragState = null;
          return;
        }

        if (selStart && e.button === 0) {
          if (selBox) {
            selBox.remove();
            selBox = null;
          }
          selStart = null;
          return;
        }
        if (e.button !== 0 && e.button !== 1) return;
        if (panning) {
          panning = false;
          canvas.classList.remove("panning");
          dragId = null;
          resId = null;
          return;
        }
        if (rotId) {
          const el = document.getElementById(rotId);
          if (el) el.classList.remove("rotating");
          if (dragMoved) snap();
          rotId = null;
          return;
        }
        if (resId) {
          const el = document.getElementById(resId);
          if (el) el.classList.remove("resizing");
          if (dragMoved) snap();
          resId = null;
          return;
        }
        if (cpDrag) {
          if (dragMoved) snap();
          cpDrag = null;
          return;
        }
        if (connMode && dragId) {
          if (!dragMoved) handleConnClick(dragId);
          dragId = null;
          return;
        }
        if (dragId) {
          if (dragMoved) {
            if (connMode) exitConnect();
            snap();
            groupSel.forEach((selId) => {
              const n = nodes.find((x) => x.id === selId);
              if (n) delete n.dragOffset;
            });
          } else {
            selectNode(dragId);
          }
          dragId = null;
        }
      });

      canvas.addEventListener("pointerdown", (e) => {
        clearActiveInteractions();
        if (e.button === 1 || (e.button === 0 && (e.altKey || isPanActive()))) {
          panning = true;
          panStart = { x: e.clientX - panX, y: e.clientY - panY };
          canvas.classList.add("panning");
          e.preventDefault();
          return;
        }
        if (e.button === 0) {
          const isEmpty =
            e.target === canvas ||
            e.target === world ||
            e.target === svgEl ||
            (e.target.closest &&
              e.target.closest("#svg-layer") &&
              !e.target.closest(".node-wrap"));
          if (isEmpty) {
            // Skip box-select on touch — touch handles pan/select itself
            if (
              !connMode &&
              !panTool &&
              !spacePan &&
              e.pointerType !== "touch"
            ) {
              const rect = canvas.getBoundingClientRect();
              selStart = { x: e.clientX - rect.left, y: e.clientY - rect.top };
              if (!e.ctrlKey && !e.shiftKey) deselectAll();
              e.preventDefault();
              return;
            }
            if (connMode && connSrc) cancelConnect();
            else deselectAll();
          }
        }
      });
      canvas.addEventListener(
        "wheel",
        (e) => {
          e.preventDefault();
          const r = canvas.getBoundingClientRect();
          doZoom(
            e.deltaY > 0 ? -0.08 : 0.08,
            e.clientX - r.left,
            e.clientY - r.top,
          );
        },
        { passive: false },
      );

      function toggleConnect() {
        if (connMode) exitConnect();
        else enterConnect();
      }
      function enterConnect() {
        clearKeyboardFocus();
        if (hoveredId) {
          hoveredId = null;
          nodes.forEach((n) => {
            const el = document.getElementById(n.id);
            if (!el) return;
            el.classList.remove("dimmed", "highlighted");
          });
          svgEl.querySelectorAll(".edge-path").forEach((p) => {
            p.classList.remove("edge-dimmed", "edge-highlighted");
            p.style.opacity = "";
          });
        }
        connMode = true;
        if (panTool) {
          panTool = false;
          canvas.classList.remove("pan-tool");
          document.getElementById("btn-pan").classList.remove("active");
        }
        document.getElementById("btn-conn").classList.add("active");
        canvas.classList.add("connecting");
        toast("Click source node → click target node. ESC to cancel.");
      }
      function exitConnect() {
        connMode = false;
        document.getElementById("btn-conn").classList.remove("active");
        canvas.classList.remove("connecting");
        cancelConnect();
      }
      function handleConnClick(id) {
        if (!connSrc) {
          connSrc = id;
          const el = document.getElementById(id);
          if (el) el.classList.add("connect-source");
          const n = nodes.find((x) => x.id === id);
          if (n) initTempLine(n.x + n.w / 2, n.y + n.h / 2);
          toast("Now click the target node");
        } else {
          const src = connSrc;
          cancelConnect();
          if (src !== id && !edges.find((e) => e.src === src && e.tgt === id)) {
            edges.push({ id: "e" + ++uid, src, tgt: id, cps: [] });
            renderEdges();
            snap();
          }
        }
      }
      function cancelConnect() {
        if (connSrc) {
          const el = document.getElementById(connSrc);
          if (el) el.classList.remove("connect-source");
        }
        connSrc = null;
        hideTempLine();
      }
      let tl = null;
      function ensureTL() {
        if (!tl) {
          tl = document.createElementNS("http://www.w3.org/2000/svg", "line");
          tl.setAttribute("stroke", "#2563eb");
          tl.setAttribute("stroke-width", "1.4");
          tl.setAttribute("stroke-dasharray", "5 3");
          tl.style.pointerEvents = "none";
          tl.style.display = "none";
          svgEl.appendChild(tl);
        }
      }
      function initTempLine(x, y) {
        ensureTL();
        tl.setAttribute("x1", x);
        tl.setAttribute("y1", y);
        tl.setAttribute("x2", x);
        tl.setAttribute("y2", y);
        tl.style.display = "";
      }
      function updateTempLine(wx, wy) {
        if (tl && tl.style.display !== "none") {
          tl.setAttribute("x2", wx);
          tl.setAttribute("y2", wy);
        }
      }
      function hideTempLine() {
        if (tl) tl.style.display = "none";
      }

      function center(n) {
        return { x: n.x + n.w / 2, y: n.y + n.h / 2 };
      }
      function rotatePoint(px, py, cx, cy, deg) {
        if (!deg) return { x: px, y: py };
        const a = (deg * Math.PI) / 180;
        const dx = px - cx,
          dy = py - cy;
        return {
          x: cx + dx * Math.cos(a) - dy * Math.sin(a),
          y: cy + dx * Math.sin(a) + dy * Math.cos(a),
        };
      }
      function anchors(n) {
        const cx = n.x + n.w / 2,
          cy = n.y + n.h / 2;
        const pts = [
          { name: "top", x: cx, y: n.y },
          { name: "bottom", x: cx, y: n.y + n.h },
          { name: "left", x: n.x, y: cy },
          { name: "right", x: n.x + n.w, y: cy },
        ];
        if (n.rotate) {
          return pts.map((p) => {
            const r = rotatePoint(p.x, p.y, cx, cy, n.rotate);
            return { name: p.name, x: r.x, y: r.y };
          });
        }
        return pts;
      }
      function bestAnchor(n, tx, ty, preferRight) {
        if (preferRight === true) {
          const cx = n.x + n.w / 2,
            cy = n.y + n.h / 2;
          const p = { x: n.x + n.w, y: cy };
          if (n.rotate) return rotatePoint(p.x, p.y, cx, cy, n.rotate);
          return p;
        }
        if (preferRight === false) {
          const cx = n.x + n.w / 2,
            cy = n.y + n.h / 2;
          const p = { x: n.x, y: cy };
          if (n.rotate) return rotatePoint(p.x, p.y, cx, cy, n.rotate);
          return p;
        }
        const pts = anchors(n);
        let best = pts[0],
          bestD = Infinity;
        pts.forEach((p) => {
          const d = Math.hypot(p.x - tx, p.y - ty);
          if (d < bestD) {
            bestD = d;
            best = p;
          }
        });
        return best;
      }
      function isHorizontalFlow(src, tgt) {
        return tgt.x > src.x + src.w * 0.5;
      }
      function buildPath(sp, ep, cps, forceHorizontal) {
        if (!cps || !cps.length) {
          const dx = ep.x - sp.x;
          const dy = ep.y - sp.y;
          const absDx = Math.abs(dx);
          const absDy = Math.abs(dy);
          const tx = Math.max(Math.abs(dx) * 0.5, 60);
          let c1x, c1y, c2x, c2y;
          if (forceHorizontal) {
            c1x = sp.x + tx;
            c1y = sp.y;
            c2x = ep.x - tx;
            c2y = ep.y;
          } else {
            const isMainlyHorizontal = absDx >= absDy * 0.6;
            if (isMainlyHorizontal) {
              c1x = sp.x + tx;
              c1y = sp.y;
              c2x = ep.x - tx;
              c2y = ep.y;
            } else {
              const ty = Math.max(absDy * 0.5, 40);
              const dirY = dy >= 0 ? 1 : -1;
              c1x = sp.x;
              c1y = sp.y + ty * dirY;
              c2x = ep.x;
              c2y = ep.y - ty * dirY;
            }
          }
          return `M${sp.x},${sp.y} C${c1x},${c1y} ${c2x},${c2y} ${ep.x},${ep.y}`;
        }
        const pts = [sp, ...cps, ep];
        let d = `M${pts[0].x},${pts[0].y}`;
        for (let i = 0; i < pts.length - 1; i++) {
          const p0 = pts[Math.max(0, i - 1)],
            p1 = pts[i],
            p2 = pts[i + 1],
            p3 = pts[Math.min(pts.length - 1, i + 2)];
          const tension = 0.33;
          const c1x = p1.x + ((p2.x - p0.x) * tension) / 3;
          const c1y = p1.y + ((p2.y - p0.y) * tension) / 3;
          const c2x = p2.x - ((p3.x - p1.x) * tension) / 3;
          const c2y = p2.y - ((p3.y - p1.y) * tension) / 3;
          d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2.x},${p2.y}`;
        }
        return d;
      }
      function renderEdges() {
        svgEl
          .querySelectorAll(".edge-path,.edge-hit,.edge-cp-group")
          .forEach((e) => e.remove());
        const ns = "http://www.w3.org/2000/svg";
        edges.forEach((edge) => {
          const src = nodes.find((x) => x.id === edge.src),
            tgt = nodes.find((x) => x.id === edge.tgt);
          if (!src || !tgt) return;
          const sc = center(src),
            tc = center(tgt);
          const horiz = isHorizontalFlow(src, tgt);
          const spPt = bestAnchor(src, tc.x, tc.y, horiz ? true : null);
          const epPt = bestAnchor(tgt, sc.x, sc.y, horiz ? false : null);
          const sp = { x: spPt.x, y: spPt.y },
            ep = { x: epPt.x, y: epPt.y };
          const cps = edge.cps || [];
          const d = buildPath(sp, ep, cps, horiz);
          const path = document.createElementNS(ns, "path");
          path.setAttribute("d", d);
          path.setAttribute("fill", "none");
          path.setAttribute("stroke", src.color);
          path.setAttribute("stroke-width", "1.5");
          path.setAttribute("stroke-opacity", "0.72");
          path.setAttribute("marker-end", "url(#arr)");
          path.classList.add("edge-path");
          path.dataset.eid = edge.id;
          const hit = document.createElementNS(ns, "path");
          hit.setAttribute("d", d);
          hit.setAttribute("fill", "none");
          hit.setAttribute("stroke", "transparent");
          hit.setAttribute("stroke-width", "14");
          hit.classList.add("edge-hit");
          hit.dataset.eid = edge.id;
          hit.style.cssText = "cursor:pointer;pointer-events:stroke";
          hit.addEventListener("mouseenter", () => {
            path.setAttribute("stroke-width", "2.5");
            path.setAttribute("stroke-opacity", "1");
            path.setAttribute("marker-end", "url(#arr-hi)");
          });
          hit.addEventListener("mouseleave", () => {
            path.setAttribute("stroke-width", "1.5");
            path.setAttribute("stroke-opacity", "0.72");
            path.setAttribute("marker-end", "url(#arr)");
          });
          hit.addEventListener("pointerdown", (e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            e.preventDefault();
            const r = canvas.getBoundingClientRect();
            const wx = (e.clientX - r.left - panX) / scale;
            const wy = (e.clientY - r.top - panY) / scale;
            const pts = [sp, ...cps, ep];
            let best = 0,
              bestD = Infinity;
            for (let i = 0; i < pts.length - 1; i++) {
              const mx = (pts[i].x + pts[i + 1].x) / 2;
              const my = (pts[i].y + pts[i + 1].y) / 2;
              const dd = Math.hypot(wx - mx, wy - my);
              if (dd < bestD) {
                bestD = dd;
                best = i;
              }
            }
            // Clear any box-selection in progress
            if (selStart) {
              selStart = null;
              if (selBox) {
                selBox.remove();
                selBox = null;
              }
            }
            pathDragState = {
              edgeId: edge.id,
              startX: e.clientX,
              startY: e.clientY,
              spawnWx: wx,
              spawnWy: wy,
              insertIdx: best,
              pointerId: e.pointerId,
              spawned: false,
              cpIdx: -1,
            };
            // Capture on canvas so pointer events survive SVG re-renders
            canvas.setPointerCapture(e.pointerId);
            e.stopPropagation();
          });
          const ref = tl || null;
          svgEl.insertBefore(path, ref);
          svgEl.insertBefore(hit, ref);
          if (cps.length > 0) {
            const g = document.createElementNS(ns, "g");
            g.classList.add("edge-cp-group");
            cps.forEach((cp, ci) => {
              const c = document.createElementNS(ns, "circle");
              c.setAttribute("cx", cp.x);
              c.setAttribute("cy", cp.y);
              c.setAttribute("r", "5");
              c.setAttribute("fill", "#fff");
              c.setAttribute("stroke", "#2563eb");
              c.setAttribute("stroke-width", "1.3");
              c.classList.add("edge-cp");
              c.style.pointerEvents = "all";
              c.addEventListener("pointerdown", (e) =>
                startCpDrag(e, edge.id, ci),
              );
              c.addEventListener("dblclick", (e) => {
                e.stopPropagation();
                edge.cps.splice(ci, 1);
                renderEdges();
                snap();
              });
              g.appendChild(c);
            });
            svgEl.insertBefore(g, ref);
          }
        });
      }

      function doDelete(id) {
        snap();
        // Fade edges immediately (they belong to data already removed)
        const fadePaths = [];
        svgEl.querySelectorAll(".edge-path,.edge-hit").forEach((el) => {
          const eid = el.dataset.eid;
          const edge = edges.find((e) => e.id === eid);
          if (edge && (edge.src === id || edge.tgt === id)) {
            el.style.transition = "opacity .12s";
            el.style.opacity = "0";
            fadePaths.push(el);
          }
        });
        nodes = nodes.filter((n) => n.id !== id);
        edges = edges.filter((e) => e.src !== id && e.tgt !== id);
        const el = document.getElementById(id);
        if (el) {
          el.style.transition = "opacity .14s,transform .14s";
          el.style.opacity = "0";
          el.style.transform += " scale(0.88)";
          setTimeout(() => {
            el.remove();
            fadePaths.forEach((p) => p.remove());
            renderEdges();
          }, 150);
        } else {
          renderEdges();
        }
        if (selId === id) deselectAll();
        if (connSrc === id) cancelConnect();
        snap();
      }
      function deleteSelected() {
        if (groupSel.length === 0) return;
        snap();
        const idsToDelete = new Set(groupSel);
        nodes = nodes.filter((n) => !idsToDelete.has(n.id));
        edges = edges.filter(
          (e) => !idsToDelete.has(e.src) && !idsToDelete.has(e.tgt),
        );
        idsToDelete.forEach((id) => {
          const el = document.getElementById(id);
          if (el) {
            el.style.transition = "opacity .12s,transform .12s";
            el.style.opacity = "0";
            el.style.transform += " scale(0.88)";
            setTimeout(() => el.remove(), 140);
          }
        });
        if (connSrc && idsToDelete.has(connSrc)) cancelConnect();
        deselectAll();
        renderEdges();
      }
      function clearAll() {
        if (nodes.length && !confirm("Clear all?")) return;
        world.querySelectorAll(".node-wrap").forEach((e) => e.remove());
        svgEl
          .querySelectorAll(".edge-path,.edge-hit,.edge-cp-group")
          .forEach((e) => e.remove());
        nodes = [];
        edges = [];
        deselectAll();
        snap();
      }

      function exportDiagram() {
        const blob = new Blob([JSON.stringify({ nodes, edges }, null, 2)], {
          type: "application/json",
        });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "rabbitmq-diagram.json";
        a.click();
        URL.revokeObjectURL(a.href);
        toast("JSON exported.");
      }
      function exportMarkdown() {
        const rows = [];
        const msgNodes = nodes.filter((n) => n.type === "message");
        msgNodes.forEach((msg) => {
          const pubs = successors(msg.id)
            .map((id) => nodes.find((n) => n.id === id))
            .filter((n) => n && n.type === "publisher");
          pubs.forEach((pub) => {
            const exs = successors(pub.id)
              .map((id) => nodes.find((n) => n.id === id))
              .filter((n) => n && n.type === "exchange");
            exs.forEach((ex) => {
              const bindings = successors(ex.id)
                .map((id) => nodes.find((n) => n.id === id))
                .filter((n) => n && n.type === "binding");
              bindings.forEach((bind) => {
                const queues = successors(bind.id)
                  .map((id) => nodes.find((n) => n.id === id))
                  .filter((n) => n && n.type === "queue");
                // Emit a row for every queue→consumer path under this binding
                queues.forEach((q) => {
                  const cons = successors(q.id)
                    .map((id) => nodes.find((n) => n.id === id))
                    .filter((n) => n && n.type === "consumer");
                  cons.forEach((con) => {
                    rows.push([
                      `\`${msg.label}\``,
                      pub.label,
                      `\`${ex.label}\``,
                      `\`${bind.label}\``,
                      `\`${q.label || q.id}\``,
                      con.label,
                    ]);
                  });
                });
                // If binding has no queues but connects directly to consumers, emit those rows
                if (queues.length === 0) {
                  const cons = successors(bind.id)
                    .map((id) => nodes.find((n) => n.id === id))
                    .filter((n) => n && n.type === "consumer");
                  cons.forEach((con) => {
                    rows.push([
                      `\`${msg.label}\``,
                      pub.label,
                      `\`${ex.label}\``,
                      `\`${bind.label}\``,
                      `\`-\``,
                      con.label,
                    ]);
                  });
                }
              });
              const directQueues = successors(ex.id)
                .map((id) => nodes.find((n) => n.id === id))
                .filter((n) => n && n.type === "queue");
              directQueues.forEach((q) => {
                const cons = successors(q.id)
                  .map((id) => nodes.find((n) => n.id === id))
                  .filter((n) => n && n.type === "consumer");
                cons.forEach((con) => {
                  rows.push([
                    `\`${msg.label}\``,
                    pub.label,
                    `\`${ex.label}\``,
                    `\`#\``,
                    `\`${q.label || q.id}\``,
                    con.label,
                  ]);
                });
              });
            });
          });
        });
        const header =
          "| Message (Routing Key) | Publisher | Exchange Name (Domain-Hub) | Binding (Routing Key Pattern) | Queue | Consumer |";
        const align = "| :--- | :--- | :--- | :--- | :--- | :--- |";
        const lines = [
          header,
          align,
          ...rows.map((r) => "| " + r.join(" | ") + " |"),
        ];
        const md = lines.join("\n");
        const blob = new Blob([md], { type: "text/markdown" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "rabbitmq-routing.md";
        a.click();
        URL.revokeObjectURL(a.href);
        toast("Markdown exported.");
      }
      function triggerImport() {
        document.getElementById("import-input").click();
      }
      function parseCell(s) {
        return s.trim().replace(/^`|`$/g, "").trim();
      }
      function importFromMarkdown(text) {
        const lines = text
          .split(/\n/)
          .map((l) => l.trim())
          .filter((l) => l.startsWith("|"));
        const dataLines = lines.filter((l) => !l.includes(":---"));
        const rows = dataLines
          .slice(1)
          .map((l) => l.split("|").slice(1, -1).map(parseCell))
          .filter((r) => r.length >= 6);
        if (!rows.length)
          throw new Error("No data rows found in markdown table");
        world.querySelectorAll(".node-wrap").forEach((e) => e.remove());
        svgEl
          .querySelectorAll(".edge-path,.edge-hit,.edge-cp-group")
          .forEach((e) => e.remove());
        nodes = [];
        edges = [];
        uid = 0;
        const domColors = [
          "#4f46e5",
          "#0891b2",
          "#dc2626",
          "#d97706",
          "#65a30d",
          "#ca8a04",
          "#0369a1",
          "#db2777",
          "#7c3aed",
          "#0d9488",
        ];
        const conColors = [
          "#15803d",
          "#7c3aed",
          "#0d9488",
          "#ca8a04",
          "#0369a1",
          "#64748b",
          "#94a3b8",
        ];
        const domainColorMap = {},
          conColorMap = {};
        let dci = 0,
          cci = 0;
        function getDomainColor(key) {
          if (!domainColorMap[key]) {
            domainColorMap[key] = domColors[dci % domColors.length];
            dci++;
          }
          return domainColorMap[key];
        }
        function getConColor(key) {
          if (!conColorMap[key]) {
            conColorMap[key] = conColors[cci % conColors.length];
            cci++;
          }
          return conColorMap[key];
        }
        const msgMap = {},
          pubMap = {},
          exMap = {},
          bindMap = {},
          qMap = {},
          conMap = {};
        function getOrCreate(map, label, type, color) {
          if (map[label]) return map[label];
          const d = DEFAULTS[type];
          const n = {
            id: "n" + ++uid,
            type,
            x: 0,
            y: 0,
            w: d.w,
            h: d.h,
            label,
            sub: d.sub,
            color,
            rotate: 0,
          };
          if (type === "publisher" || type === "consumer")
            n.label = formatServiceName(label);
          nodes.push(n);
          createNodeEl(n);
          map[label] = n;
          return n;
        }
        function getOrCreateEdge(s, t) {
          if (!edges.find((e) => e.src === s.id && e.tgt === t.id))
            edges.push({ id: "e" + ++uid, src: s.id, tgt: t.id, cps: [] });
        }
        rows.forEach(
          ([msgLabel, pubLabel, exLabel, bindLabel, qLabel, conLabel]) => {
            const domain = exLabel.split(".")[0];
            const dc = getDomainColor(domain);
            const cc = getConColor(conLabel);
            const msg = getOrCreate(msgMap, msgLabel, "message", dc);
            const pub = getOrCreate(pubMap, pubLabel, "publisher", dc);
            const ex = getOrCreate(exMap, exLabel, "exchange", dc);
            const bind = getOrCreate(
              bindMap,
              bindLabel + "__" + exLabel,
              "binding",
              cc,
            );
            if (bind.label !== bindLabel) bind.label = bindLabel;
            const q = getOrCreate(qMap, qLabel, "queue", cc);
            const con = getOrCreate(conMap, conLabel, "consumer", cc);
            getOrCreateEdge(msg, pub);
            getOrCreateEdge(pub, ex);
            getOrCreateEdge(ex, bind);
            getOrCreateEdge(bind, q);
            getOrCreateEdge(q, con);
          },
        );
        nodes
          .filter((n) => n.type === "binding")
          .forEach((n) => {
            if (n.label.includes("__")) n.label = n.label.split("__")[0];
            const el = document.getElementById(n.id);
            if (el) {
              const lm = el.querySelector(".node-lbl-main");
              if (lm) lm.textContent = n.label;
            }
          });
        equalizeAndNormalize();
        renderEdges();
        fitView();
        snap();
        toast("Markdown imported — " + rows.length + " routes");
      }
      function importDiagram(ev) {
        const file = ev.target.files[0];
        if (!file) return;
        const isMarkdown =
          file.name.endsWith(".md") || file.name.endsWith(".txt");
        const reader = new FileReader();
        reader.onload = (e) => {
          try {
            if (isMarkdown) {
              importFromMarkdown(e.target.result);
            } else {
              const data = JSON.parse(e.target.result);
              if (!data.nodes || !data.edges) throw new Error("Invalid format");
              world.querySelectorAll(".node-wrap").forEach((e) => e.remove());
              svgEl
                .querySelectorAll(".edge-path,.edge-hit,.edge-cp-group")
                .forEach((e) => e.remove());
              nodes = data.nodes.map((n) => ({ ...n }));
              edges = data.edges.map((e) => ({ ...e, cps: e.cps || [] }));
              const maxId = [
                ...nodes.map((n) => n.id),
                ...edges.map((e) => e.id),
              ].map((id) => parseInt(id.replace(/\D/g, "")) || 0);
              uid = Math.max(0, ...maxId) + 1;
              deselectAll();
              nodes.forEach((n) => createNodeEl(n));
              renderEdges();
              snap();
              toast("JSON imported.");
            }
          } catch (err) {
            toast("Import failed: " + err.message);
          }
          ev.target.value = "";
        };
        reader.readAsText(file);
      }

      function applyView() {
        world.style.transform = `translate(${panX}px,${panY}px) scale(${scale})`;
        document.getElementById("zlbl").textContent =
          Math.round(scale * 100) + "%";
      }
      function doZoom(delta, cx, cy) {
        const prev = scale;
        scale = Math.min(4, Math.max(0.15, scale + delta));
        cx = cx ?? canvas.clientWidth / 2;
        cy = cy ?? canvas.clientHeight / 2;
        panX = cx - (cx - panX) * (scale / prev);
        panY = cy - (cy - panY) * (scale / prev);
        applyView();
      }
      // function resetView(){scale=1;panX=40;panY=40;applyView();}

      function clearKeyboardFocus() {
        lockedPathId = null;
        if (keyboardNavId) {
          const prevEl = document.getElementById(keyboardNavId);
          if (prevEl) prevEl.classList.remove("focused");
          keyboardNavId = null;
          world.classList.remove("hover-active");
          nodes.forEach((n) => {
            const el = document.getElementById(n.id);
            if (!el) return;
            el.classList.remove("dimmed", "highlighted");
          });
          svgEl.querySelectorAll(".edge-path").forEach((p) => {
            p.classList.remove("edge-dimmed", "edge-highlighted");
            p.style.opacity = "";
          });
        }
      }

      let _focusThrottleTimer = null;
      let _focusThrottlePending = null;
      function focusNode(id) {
        // Throttle: if called rapidly, only execute the last call after 80ms
        _focusThrottlePending = id;
        if (_focusThrottleTimer) return;
        _focusThrottleTimer = setTimeout(() => {
          _focusThrottleTimer = null;
          const fid = _focusThrottlePending;
          _focusThrottlePending = null;
          _focusNodeImmediate(fid);
        }, 80);
      }
      function _focusNodeImmediate(id) {
        // Move the 'focused' ring to the new node
        if (keyboardNavId) {
          const prevEl = document.getElementById(keyboardNavId);
          if (prevEl) prevEl.classList.remove("focused");
        }

        keyboardNavId = id;
        hoveredId = null;

        const el = document.getElementById(id);
        if (!el) return;
        el.classList.add("focused");

        if (ctrlHeld && lockedPathId) {
          // Ctrl is held: path is LOCKED to lockedPathId.
          // Only move the focused ring; keep existing dimming intact.
          // Re-highlight using the locked anchor so dimming doesn't reset.
          const connected = getSmartConnected(lockedPathId);
          world.classList.add("hover-active");
          nodes.forEach((n) => {
            const nel = document.getElementById(n.id);
            if (!nel) return;
            if (connected.has(n.id)) {
              nel.classList.remove("dimmed");
              nel.classList.add("highlighted");
            } else {
              nel.classList.add("dimmed");
              nel.classList.remove("highlighted");
            }
          });
          svgEl.querySelectorAll(".edge-path").forEach((p) => {
            const e = edges.find((x) => x.id === p.dataset.eid);
            if (!e) return;
            const rel = connected.has(e.src) && connected.has(e.tgt);
            p.classList.toggle("edge-dimmed", !rel);
            p.classList.toggle("edge-highlighted", rel);
          });
        } else {
          // Normal (no Ctrl): clear old state and compute fresh highlight
          nodes.forEach((n) => {
            const nel = document.getElementById(n.id);
            if (nel) nel.classList.remove("dimmed", "highlighted");
          });
          svgEl.querySelectorAll(".edge-path").forEach((p) => {
            p.classList.remove("edge-dimmed", "edge-highlighted");
            p.style.opacity = "";
          });
          world.classList.add("hover-active");
          const connected = getSmartConnected(id);
          nodes.forEach((n) => {
            const nel = document.getElementById(n.id);
            if (!nel) return;
            if (connected.has(n.id)) {
              nel.classList.remove("dimmed");
              nel.classList.add("highlighted");
            } else {
              nel.classList.add("dimmed");
              nel.classList.remove("highlighted");
            }
          });
          svgEl.querySelectorAll(".edge-path").forEach((p) => {
            const e = edges.find((x) => x.id === p.dataset.eid);
            if (!e) return;
            const rel = connected.has(e.src) && connected.has(e.tgt);
            p.classList.toggle("edge-dimmed", !rel);
            p.classList.toggle("edge-highlighted", rel);
          });
        }
      }

      function findNearestNodeInDirection(currentId, direction) {
        const current = nodes.find((n) => n.id === currentId);
        if (!current) return null;

        const cx = current.x + current.w / 2;
        const cy = current.y + current.h / 2;

        let candidates = nodes.filter((n) => n.id !== currentId);
        const tolerance = 60;

        if (direction === "up" || direction === "down") {
          let verticalCandidates = candidates.filter(
            (n) => Math.abs(n.x + n.w / 2 - cx) < tolerance,
          );
          if (verticalCandidates.length === 0) verticalCandidates = candidates;

          if (direction === "up") {
            verticalCandidates = verticalCandidates.filter(
              (n) => n.y + n.h / 2 < cy,
            );
            verticalCandidates.sort((a, b) => b.y + b.h / 2 - (a.y + a.h / 2));
          } else {
            verticalCandidates = verticalCandidates.filter(
              (n) => n.y + n.h / 2 > cy,
            );
            verticalCandidates.sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
          }

          if (verticalCandidates.length > 0) return verticalCandidates[0];

          let loopCandidates = candidates.filter(
            (n) => Math.abs(n.x + n.w / 2 - cx) < tolerance,
          );
          if (loopCandidates.length === 0) loopCandidates = candidates;
          if (direction === "up") {
            loopCandidates.sort((a, b) => b.y + b.h / 2 - (a.y + a.h / 2));
          } else {
            loopCandidates.sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
          }
          return loopCandidates[0];
        } else {
          let horizontalCandidates = candidates.filter(
            (n) => Math.abs(n.y + n.h / 2 - cy) < tolerance,
          );
          if (horizontalCandidates.length === 0)
            horizontalCandidates = candidates;

          if (direction === "left") {
            horizontalCandidates = horizontalCandidates.filter(
              (n) => n.x + n.w / 2 < cx,
            );
            horizontalCandidates.sort(
              (a, b) => b.x + b.w / 2 - (a.x + a.w / 2),
            );
          } else {
            horizontalCandidates = horizontalCandidates.filter(
              (n) => n.x + n.w / 2 > cx,
            );
            horizontalCandidates.sort(
              (a, b) => a.x + a.w / 2 - (b.x + b.w / 2),
            );
          }

          if (horizontalCandidates.length > 0) return horizontalCandidates[0];

          let loopCandidates = candidates.filter(
            (n) => Math.abs(n.y + n.h / 2 - cy) < tolerance,
          );
          if (loopCandidates.length === 0) loopCandidates = candidates;
          if (direction === "left") {
            loopCandidates.sort((a, b) => b.x + b.w / 2 - (a.x + a.w / 2));
          } else {
            loopCandidates.sort((a, b) => a.x + a.w / 2 - (b.x + b.w / 2));
          }
          return loopCandidates[0];
        }
      }

      function clearNavTimers() {
        if (navRepeatTimeout) {
          clearTimeout(navRepeatTimeout);
          navRepeatTimeout = null;
        }
        if (navRepeatInterval) {
          clearInterval(navRepeatInterval);
          navRepeatInterval = null;
        }
      }

      function startMovement() {
        performMovementStep();
        if (groupSel.length > 0) {
          if (!moveRafId) {
            moveRafId = requestAnimationFrame(animateMovement);
          }
        } else {
          clearNavTimers();
          navRepeatTimeout = setTimeout(() => {
            navRepeatInterval = setInterval(performMovementStep, 150);
          }, 400);
        }
      }

      let moveRafId = null;
      let moveDx = 0,
        moveDy = 0;

      function animateMovement() {
        performMovementStep();
        if (
          arrowKeys.ArrowUp ||
          arrowKeys.ArrowDown ||
          arrowKeys.ArrowLeft ||
          arrowKeys.ArrowRight
        ) {
          moveRafId = requestAnimationFrame(animateMovement);
        }
      }

      function stopMovement() {
        clearNavTimers();
        if (moveRafId) {
          cancelAnimationFrame(moveRafId);
          moveRafId = null;
        }
        if (arrowMoved) {
          snap();
          arrowMoved = false;
        }
      }

      function performMovementStep() {
        let dx = 0,
          dy = 0;
        const step = 2;

        if (arrowKeys.ArrowLeft) dx -= step;
        if (arrowKeys.ArrowRight) dx += step;
        if (arrowKeys.ArrowUp) dy -= step;
        if (arrowKeys.ArrowDown) dy += step;

        if (dx === 0 && dy === 0) return;

        if (groupSel.length > 0) {
          arrowMoved = true;
          groupSel.forEach((id) => {
            const n = nodes.find((x) => x.id === id);
            if (n) {
              n.x += dx;
              n.y += dy;
              posNode(n);
            }
          });
          renderEdges();
        } else {
          let dir = null;
          if (dx !== 0 && dy !== 0) {
            dir =
              Math.abs(dx) >= Math.abs(dy)
                ? dx < 0
                  ? "left"
                  : "right"
                : dy < 0
                  ? "up"
                  : "down";
          } else if (dx !== 0) {
            dir = dx < 0 ? "left" : "right";
          } else {
            dir = dy < 0 ? "up" : "down";
          }

          if (!keyboardNavId && nodes.length > 0) {
            let best = nodes[0];
            for (const n of nodes) {
              if (n.x + n.w / 2 > best.x + best.w / 2) {
                best = n;
              } else if (Math.abs(n.x + n.w / 2 - (best.x + best.w / 2)) < 10) {
                if (n.y < best.y) best = n;
              }
            }
            keyboardNavId = best.id;
            focusNode(keyboardNavId);
          }

          if (keyboardNavId) {
            if (ctrlHeld) {
              // Ctrl+arrow: navigate within the LOCKED path (anchored to lockedPathId)
              // lockedPathId never changes while Ctrl is held, so the path stays fixed
              const anchor = lockedPathId || keyboardNavId;
              const connected = getSmartConnected(anchor);
              const connectedNodes = nodes.filter(
                (n) =>
                  connected.has(n.id) &&
                  n.id !== keyboardNavId &&
                  n.type !== "separator",
              );
              const cur = nodes.find((n) => n.id === keyboardNavId);
              if (!cur) return;
              let best = null,
                bestScore = Infinity;
              connectedNodes.forEach((n) => {
                const nx = n.x + n.w / 2,
                  ny = n.y + n.h / 2;
                const cx = cur.x + cur.w / 2,
                  cy = cur.y + cur.h / 2;
                const ddx = nx - cx,
                  ddy = ny - cy;
                let score = Infinity;

                // Require the node to be within a 45-degree cone in the pressed direction
                // and calculate the true Euclidean distance to find the absolute closest node.
                if (dir === "right" && ddx > 0 && ddx >= Math.abs(ddy)) {
                  score = Math.hypot(ddx, ddy);
                } else if (dir === "left" && ddx < 0 && -ddx >= Math.abs(ddy)) {
                  score = Math.hypot(ddx, ddy);
                } else if (dir === "down" && ddy > 0 && ddy >= Math.abs(ddx)) {
                  score = Math.hypot(ddx, ddy);
                } else if (dir === "up" && ddy < 0 && -ddy >= Math.abs(ddx)) {
                  score = Math.hypot(ddx, ddy);
                }

                if (score < bestScore) {
                  bestScore = score;
                  best = n;
                }
              });
              if (best) {
                // Move focus to the new node but keep lockedPathId unchanged
                focusNode(best.id);
              }
            } else {
              const newNode = findNearestNodeInDirection(keyboardNavId, dir);
              if (newNode && newNode.id !== keyboardNavId) {
                focusNode(newNode.id);
              }
            }
          }
        }
      }

      function clearActiveInteractions() {
        panning = false;
        canvas.classList.remove("panning");
        dragId = null;
        resId = null;
        rotId = null;
        cpDrag = null;
        pathDragState = null;
        selStart = null;
        if (selBox) {
          selBox.remove();
          selBox = null;
        }
        // Clear any stuck hover state whenever an interaction resets
        clearHoverState();
      }

      document.addEventListener("keydown", (e) => {
        if (e.repeat) return;
        const typing =
          document.activeElement.tagName === "INPUT" ||
          document.activeElement.tagName === "TEXTAREA";
        if (e.key === "Escape") {
          clearHoverState();
          if (connMode) exitConnect();
          else {
            deselectAll();
            clearKeyboardFocus();
          }
        }
        if (!typing && e.key === " " && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          applySpacePan(true);
        }
        if (!typing && e.key.toLowerCase() === "h" && !e.ctrlKey && !e.metaKey)
          togglePanTool();
        if (!typing && e.key.toLowerCase() === "c" && !e.ctrlKey && !e.metaKey)
          toggleConnect();
        if (!typing && e.key.toLowerCase() === "t" && !e.ctrlKey && !e.metaKey)
          tidyDiagram();
        if (!typing && e.key === "0" && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          fitView();
        }
        if (
          !typing &&
          e.key.toLowerCase() === "e" &&
          !e.ctrlKey &&
          !e.metaKey
        ) {
          e.preventDefault();
          exportDiagram();
        }
        if (
          !typing &&
          e.key.toLowerCase() === "m" &&
          !e.ctrlKey &&
          !e.metaKey
        ) {
          e.preventDefault();
          exportMarkdown();
        }
        if (
          !typing &&
          e.key.toLowerCase() === "a" &&
          !e.ctrlKey &&
          !e.metaKey
        ) {
          e.preventDefault();
          openRouteModal();
        }
        if (
          !typing &&
          e.key.toLowerCase() === "i" &&
          !e.ctrlKey &&
          !e.metaKey
        ) {
          e.preventDefault();
          triggerImport();
        }
        if (
          !typing &&
          e.key.toLowerCase() === "s" &&
          !e.ctrlKey &&
          !e.metaKey
        ) {
          e.preventDefault();
          toggleTheme();
        }
        if (!typing && (e.key === "+" || e.key === "=")) {
          e.preventDefault();
          doZoom(0.1);
        }
        if (!typing && e.key === "-") {
          e.preventDefault();
          doZoom(-0.1);
        }
        if (e.key === "Tab" && !typing) {
          e.preventDefault();
          toggleSidebar();
        }
        if (
          !typing &&
          (e.key === "Delete" || e.key === "Backspace") &&
          groupSel.length > 0
        ) {
          e.preventDefault();
          deleteSelected();
          return;
        }
        // Ctrl/Meta action: lock the focused path and cancel pending hover rAF
        if (e.ctrlKey || e.metaKey) {
          if (!ctrlHeld) {
            // First Ctrl press: anchor the path to whatever is currently focused
            ctrlHeld = true;
            if (keyboardNavId && !lockedPathId) {
              lockedPathId = keyboardNavId;
            }
          }
          if (_hoverRaf) {
            cancelAnimationFrame(_hoverRaf);
            _hoverRaf = null;
            _hoverPendingId = null;
          }
        }
        if (
          (e.ctrlKey || e.metaKey) &&
          !e.shiftKey &&
          e.key.toLowerCase() === "z"
        ) {
          e.preventDefault();
          undo();
        }
        if (
          (e.ctrlKey || e.metaKey) &&
          (e.key.toLowerCase() === "y" ||
            (e.key.toLowerCase() === "z" && e.shiftKey))
        ) {
          e.preventDefault();
          redo();
        }

        if (
          !typing &&
          ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)
        ) {
          e.preventDefault();
          if (!arrowKeys[e.key]) {
            arrowKeys[e.key] = true;
            startMovement();
          }
        }
      });
      document.addEventListener("keyup", (e) => {
        if (!e.ctrlKey && !e.metaKey) {
          ctrlHeld = false;
          lockedPathId = null;
        }
        if (e.key === " ") {
          applySpacePan(false);
          if (panning && !panTool) {
            panning = false;
            canvas.classList.remove("panning");
          }
        }
        if (
          ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)
        ) {
          arrowKeys[e.key] = false;
          if (
            !arrowKeys.ArrowUp &&
            !arrowKeys.ArrowDown &&
            !arrowKeys.ArrowLeft &&
            !arrowKeys.ArrowRight
          ) {
            stopMovement();
          }
        }
      });

      document.addEventListener("pointercancel", () => {
        if (pathDragState) {
          pathDragState = null;
          renderEdges();
        }
      });

      document.addEventListener("lostpointercapture", () => {
        if (pathDragState) {
          pathDragState = null;
          renderEdges();
        }
      });

      // Tab: toggle sidebar visibility
      function toggleSidebar() {
        const sb = document.getElementById("sidebar");
        const rs = document.getElementById("sidebar-resizer");
        const collapsed =
          sb.style.width === "0px" || parseInt(sb.style.width || "92") < 10;
        sb.style.width = collapsed ? "92px" : "0px";
        sb.style.overflow = collapsed ? "" : "hidden";
        if (rs) rs.title = collapsed ? "" : "Drag right to expand";
      }

      let isDark = true;
      function toggleTheme() {
        isDark = !isDark;
        document.body.classList.toggle("dark", isDark);
        const btn = document.getElementById("btn-theme");
        btn.innerHTML = isDark
          ? '<svg width="12" height="12" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="2.5" stroke="currentColor" stroke-width="1.3"/><path d="M6 1v1M6 10v1M1 6h1M10 6h1M2.5 2.5l.7.7M8.8 8.8l.7.7M2.5 9.5l.7-.7M8.8 3.2l.7-.7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg> Light'
          : '<svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M10 6.5A4.5 4.5 0 015.5 2c0-.28.03-.55.07-.82A4.5 4.5 0 1010 6.5z" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg> Dark';
      }

      let toastT;
      function toast(msg) {
        const t = document.getElementById("toast");
        t.textContent = msg;
        t.classList.add("show");
        clearTimeout(toastT);
        toastT = setTimeout(() => t.classList.remove("show"), 2800);
      }

      applyView();
      const X = { msg: -253, pub: 50, ex: 325, bi: 710, q: 995, con: 1500 };
      function formatServiceName(s) {
        return s
          .split(/[-_\s]+/)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ");
      }
      function mkN(type, x, y, label, sub, color) {
        if (type === "publisher" || type === "consumer")
          label = formatServiceName(label);
        const d = DEFAULTS[type];
        const n = {
          id: "n" + ++uid,
          type,
          x,
          y,
          w: d.w,
          h: d.h,
          label,
          sub,
          color,
          rotate: 0,
        };
        nodes.push(n);
        createNodeEl(n);
        return n;
      }
      function mkE(s, t) {
        edges.push({ id: "e" + ++uid, src: s.id, tgt: t.id, cps: [] });
      }
      const DC = {
        iam: "#4f46e5",
        system: "#0891b2",
        policy: "#dc2626",
        org: "#d97706",
        catalog: "#65a30d",
        inventory: "#ca8a04",
        warehouse: "#0369a1",
        dispensing: "#db2777",
      };
      const CC = {
        audit: "#15803d",
        notification: "#7c3aed",
        reporting: "#0d9488",
        inventory: "#ca8a04",
        warehouse: "#0369a1",
        security: "#64748b",
        integration: "#94a3b8",
      };
      const m1 = mkN("message", X.msg, 0, "iam.user.created", "", DC.iam);
      const m2 = mkN("message", X.msg, 0, "iam.user.role.changed", "", DC.iam);
      const m3 = mkN(
        "message",
        X.msg,
        0,
        "system.client.registered",
        "",
        DC.system,
      );
      const m4 = mkN(
        "message",
        X.msg,
        0,
        "policy.access.denied",
        "",
        DC.policy,
      );
      const m5 = mkN("message", X.msg, 0, "org.facility.created", "", DC.org);
      const m6 = mkN(
        "message",
        X.msg,
        0,
        "catalog.drug.created",
        "",
        DC.catalog,
      );
      const m7 = mkN(
        "message",
        X.msg,
        0,
        "inventory.stock.changed",
        "",
        DC.inventory,
      );
      const m8 = mkN(
        "message",
        X.msg,
        0,
        "inventory.low-stock.detected",
        "",
        DC.inventory,
      );
      const m9 = mkN(
        "message",
        X.msg,
        0,
        "warehouse.transfer.approved",
        "",
        DC.warehouse,
      );
      const m10 = mkN(
        "message",
        X.msg,
        0,
        "dispensing.medication.dispensed",
        "",
        DC.dispensing,
      );
      const pub1 = mkN("publisher", X.pub, 0, "iam-service", "", DC.iam);
      const pub2 = mkN("publisher", X.pub, 0, "system-registry", "", DC.system);
      const pub3 = mkN("publisher", X.pub, 0, "policy-service", "", DC.policy);
      const pub4 = mkN("publisher", X.pub, 0, "org-service", "", DC.org);
      const pub5 = mkN(
        "publisher",
        X.pub,
        0,
        "drug-catalog-service",
        "",
        DC.catalog,
      );
      const pub6 = mkN(
        "publisher",
        X.pub,
        0,
        "inventory-service",
        "",
        DC.inventory,
      );
      const pub7 = mkN(
        "publisher",
        X.pub,
        0,
        "warehouse-service",
        "",
        DC.warehouse,
      );
      const pub8 = mkN(
        "publisher",
        X.pub,
        0,
        "dispensing-service",
        "",
        DC.dispensing,
      );
      const sep1 = mkN("separator", X.msg + 220, 0, "", "", "#64748b88");
      const ex_iam = mkN("exchange", X.ex, 0, "iam.exchange", "", DC.iam);
      const ex_sys = mkN("exchange", X.ex, 0, "system.exchange", "", DC.system);
      const ex_pol = mkN("exchange", X.ex, 0, "policy.exchange", "", DC.policy);
      const ex_org = mkN("exchange", X.ex, 0, "org.exchange", "", DC.org);
      const ex_cat = mkN(
        "exchange",
        X.ex,
        0,
        "catalog.exchange",
        "",
        DC.catalog,
      );
      const ex_inv = mkN(
        "exchange",
        X.ex,
        0,
        "inventory.exchange",
        "",
        DC.inventory,
      );
      const ex_wh = mkN(
        "exchange",
        X.ex,
        0,
        "warehouse.exchange",
        "",
        DC.warehouse,
      );
      const ex_disp = mkN(
        "exchange",
        X.ex,
        0,
        "dispensing.exchange",
        "",
        DC.dispensing,
      );
      const b1_1 = mkN("binding", X.bi, 0, "#", "", CC.audit);
      const b1_2 = mkN(
        "binding",
        X.bi,
        0,
        "iam.user.created",
        "",
        CC.notification,
      );
      const b3 = mkN("binding", X.bi, 0, "#", "", CC.audit);
      const b4_1 = mkN("binding", X.bi, 0, "#", "", CC.audit);
      const b4_2 = mkN(
        "binding",
        X.bi,
        0,
        "policy.access.denied",
        "",
        CC.security,
      );
      const b5_1 = mkN("binding", X.bi, 0, "#", "", CC.audit);
      const b5_2 = mkN(
        "binding",
        X.bi,
        0,
        "org.facility.created",
        "",
        CC.reporting,
      );
      const b6_1 = mkN("binding", X.bi, 0, "#", "", CC.audit);
      const b6_2 = mkN(
        "binding",
        X.bi,
        0,
        "catalog.drug.created",
        "",
        CC.reporting,
      );
      const b6_3 = mkN(
        "binding",
        X.bi,
        0,
        "catalog.drug.created",
        "",
        CC.inventory,
      );
      const b7_1 = mkN("binding", X.bi, 0, "#", "", CC.audit);
      const b7_2 = mkN("binding", X.bi, 0, "inventory.#", "", CC.reporting);
      const b7_3 = mkN("binding", X.bi, 0, "inventory.#", "", CC.notification);
      const b8_3 = mkN(
        "binding",
        X.bi,
        0,
        "inventory.low-stock.detected",
        "",
        CC.warehouse,
      );
      const b9_1 = mkN(
        "binding",
        X.bi,
        0,
        "warehouse.transfer.approved",
        "",
        CC.inventory,
      );
      const b9_2 = mkN("binding", X.bi, 0, "#", "", CC.audit);
      const b9_3 = mkN(
        "binding",
        X.bi,
        0,
        "warehouse.transfer.approved",
        "",
        CC.notification,
      );
      const b10_1 = mkN("binding", X.bi, 0, "#", "", CC.audit);
      const b10_2 = mkN(
        "binding",
        X.bi,
        0,
        "dispensing.medication.dispensed",
        "",
        CC.reporting,
      );
      const b10_3 = mkN(
        "binding",
        X.bi,
        0,
        "dispensing.medication.dispensed",
        "",
        CC.integration,
      );
      const q_aud = mkN("queue", X.q, 0, "audit-service.queue", "", CC.audit);
      const q_not = mkN(
        "queue",
        X.q,
        0,
        "notification-service.queue",
        "",
        CC.notification,
      );
      const q_rep = mkN(
        "queue",
        X.q,
        0,
        "reporting-service.queue",
        "",
        CC.reporting,
      );
      const q_inv = mkN(
        "queue",
        X.q,
        0,
        "inventory-service.queue",
        "",
        CC.inventory,
      );
      const q_wh = mkN(
        "queue",
        X.q,
        0,
        "warehouse-service.queue",
        "",
        CC.warehouse,
      );
      const q_sec = mkN(
        "queue",
        X.q,
        0,
        "security-service.queue",
        "",
        CC.security,
      );
      const q_int = mkN(
        "queue",
        X.q,
        0,
        "integration-service.queue",
        "",
        CC.integration,
      );
      const c_aud = mkN("consumer", X.con, 0, "audit-service", "", CC.audit);
      const c_not = mkN(
        "consumer",
        X.con,
        0,
        "notification-service",
        "",
        CC.notification,
      );
      const c_rep = mkN("consumer", X.con, 0, "Reporting", "", CC.reporting);
      const c_inv = mkN(
        "consumer",
        X.con,
        0,
        "inventory-service",
        "",
        CC.inventory,
      );
      const c_wh = mkN(
        "consumer",
        X.con,
        0,
        "warehouse-service",
        "",
        CC.warehouse,
      );
      const c_sec = mkN(
        "consumer",
        X.con,
        0,
        "Security Monitoring",
        "",
        CC.security,
      );
      const c_int = mkN(
        "consumer",
        X.con,
        0,
        "Integration Adapters",
        "",
        CC.integration,
      );
      mkE(m1, pub1);
      mkE(m2, pub1);
      mkE(m3, pub2);
      mkE(m4, pub3);
      mkE(m5, pub4);
      mkE(m6, pub5);
      mkE(m7, pub6);
      mkE(m8, pub6);
      mkE(m9, pub7);
      mkE(m10, pub8);
      mkE(pub1, ex_iam);
      mkE(pub2, ex_sys);
      mkE(pub3, ex_pol);
      mkE(pub4, ex_org);
      mkE(pub5, ex_cat);
      mkE(pub6, ex_inv);
      mkE(pub7, ex_wh);
      mkE(pub8, ex_disp);
      mkE(ex_iam, b1_1);
      mkE(ex_iam, b1_2);
      mkE(ex_sys, b3);
      mkE(ex_pol, b4_1);
      mkE(ex_pol, b4_2);
      mkE(ex_org, b5_1);
      mkE(ex_org, b5_2);
      mkE(ex_cat, b6_1);
      mkE(ex_cat, b6_2);
      mkE(ex_cat, b6_3);
      mkE(ex_inv, b7_1);
      mkE(ex_inv, b7_2);
      mkE(ex_inv, b7_3);
      mkE(ex_inv, b8_3);
      mkE(ex_wh, b9_1);
      mkE(ex_wh, b9_2);
      mkE(ex_wh, b9_3);
      mkE(ex_disp, b10_1);
      mkE(ex_disp, b10_2);
      mkE(ex_disp, b10_3);
      mkE(b1_1, q_aud);
      mkE(b1_2, q_not);
      mkE(b3, q_aud);
      mkE(b4_1, q_aud);
      mkE(b4_2, q_sec);
      mkE(b5_1, q_aud);
      mkE(b5_2, q_rep);
      mkE(b6_1, q_aud);
      mkE(b6_2, q_rep);
      mkE(b6_3, q_inv);
      mkE(b7_1, q_aud);
      mkE(b7_2, q_rep);
      mkE(b7_3, q_not);
      mkE(b8_3, q_wh);
      mkE(b9_1, q_inv);
      mkE(b9_2, q_aud);
      mkE(b9_3, q_not);
      mkE(b10_1, q_aud);
      mkE(b10_2, q_rep);
      mkE(b10_3, q_int);
      mkE(q_aud, c_aud);
      mkE(q_not, c_not);
      mkE(q_rep, c_rep);
      mkE(q_inv, c_inv);
      mkE(q_wh, c_wh);
      mkE(q_sec, c_sec);
      mkE(q_int, c_int);

      function equalizeAndNormalize() {
        const colMap = {
          msg: "message",
          pub: "publisher",
          ex: "exchange",
          bi: "binding",
          q: "queue",
          con: "consumer",
        };
        const ROW_GAP = 30;
        const TOP_PAD = 40;

        const cols = {};
        Object.keys(X).forEach((k) => {
          cols[k] = nodes
            .filter((n) => n.type === colMap[k] && n.type !== "separator")
            .sort((a, b) => a.y - b.y);
          cols[k].forEach((n) => {
            const d = DEFAULTS[n.type];
            n.w = d.w;
            n.h = d.h;
            n.x = X[k];
          });
        });

        function colPackedH(arr) {
          if (!arr.length) return 0;
          return arr.reduce((s, n) => s + n.h, 0) + ROW_GAP * (arr.length - 1);
        }

        const maxH = Math.max(...Object.values(cols).map(colPackedH), 100);

        Object.keys(cols).forEach((k) => {
          const arr = cols[k];
          const c = arr.length;
          if (c === 0) return;
          if (c === 1) {
            // Single node: centre it in the maxH span
            arr[0].y = TOP_PAD + (maxH - arr[0].h) / 2;
          } else {
            arr.forEach((n, index) => {
              const centerPos = TOP_PAD + index * (maxH / (c - 1));
              n.y = centerPos - n.h / 2;
            });
          }
          arr.forEach((n) => {
            const el = document.getElementById(n.id);
            if (el) refreshNode(n);
          });
        });

        const separators = nodes.filter((n) => n.type === "separator");
        separators.forEach((sep) => {
          sep.h = maxH + 80;
          sep.y = TOP_PAD - 40;
          const el = document.getElementById(sep.id);
          if (el) refreshNode(sep);
        });
      }

      function tidyDiagram() {
        clearActiveInteractions();
        const originalX = {
          msg: -253,
          pub: 50,
          ex: 325,
          bi: 710,
          q: 995,
          con: 1500,
        };
        Object.keys(originalX).forEach((k) => {
          X[k] = originalX[k];
        });
        equalizeAndNormalize();
        edges.forEach((e) => {
          e.cps = [];
        });
        renderEdges();
        fitView();
        snap();
        toast("Layout tidied");
      }

      (function () {
        let dragType = null;
        let dragGhost = null;
        let didMove = false;
        function createGhost(type, x, y) {
          const g = document.createElement("div");
          g.id = "sb-drag-ghost";
          const d = DEFAULTS[type];
          const svgStr =
            {
              message: (() => {
                const c = rndColor();
                return (
                  '<svg width="50" height="28" viewBox="0 0 50 28"><rect x="1" y="1" width="48" height="26" rx="4" fill="' +
                  c +
                  '30" stroke="' +
                  c +
                  '" stroke-width="1.5"/></svg>'
                );
              })(),
              publisher:
                '<svg width="54" height="30" viewBox="0 0 54 30"><polygon points="0,0 41,0 54,15 41,30 0,30" fill="#4f46e530" stroke="#4f46e5" stroke-width="1.5"/></svg>',
              exchange:
                '<svg width="46" height="46" viewBox="0 0 46 46"><polygon points="23,1 45,23 23,45 1,23" fill="#d9770630" stroke="#d97706" stroke-width="1.5"/></svg>',
              queue:
                '<svg width="60" height="24" viewBox="0 0 60 24"><rect x="1" y="1" width="58" height="22" rx="11" fill="#16a34a30" stroke="#16a34a" stroke-width="1.5"/></svg>',
              consumer:
                '<svg width="54" height="30" viewBox="0 0 54 30"><polygon points="13,0 54,0 54,30 13,30 0,15" fill="#15803d30" stroke="#15803d" stroke-width="1.5"/></svg>',
              binding:
                '<svg width="54" height="22" viewBox="0 0 54 22"><rect x="1" y="1" width="52" height="20" rx="3" fill="#47556930" stroke="#475569" stroke-width="1.3" stroke-dasharray="5 3"/></svg>',
              dlq: '<svg width="60" height="24" viewBox="0 0 60 24"><rect x="1" y="1" width="58" height="22" rx="11" fill="#dc262630" stroke="#dc2626" stroke-width="1.5"/></svg>',
              separator:
                '<svg width="6" height="40" viewBox="0 0 6 40"><rect x="2" y="0" width="2" height="40" rx="1" fill="#64748b" fill-opacity=".5"/></svg>',
            }[type] ||
            '<svg width="40" height="40" viewBox="0 0 40 40"><rect x="1" y="1" width="38" height="38" rx="4" fill="#64748b30" stroke="#64748b" stroke-width="1.5"/></svg>';
          g.style.cssText = `position:fixed;pointer-events:none;z-index:9999;opacity:0.82;transform:translate(-50%,-50%);left:${x}px;top:${y}px;transition:none;`;
          g.innerHTML = svgStr;
          document.body.appendChild(g);
          return g;
        }
        document.querySelectorAll(".block-btn").forEach((btn) => {
          const type = btn.dataset.blockType;
          if (!type) return;
          btn.addEventListener("pointerdown", (e) => {
            if (e.button !== 0 && e.pointerType === "mouse") return;
            didMove = false;
            dragType = type;
            btn.classList.add("dragging");
            dragGhost = createGhost(type, e.clientX, e.clientY);
            btn.setPointerCapture(e.pointerId);
            e.preventDefault();
          });
          btn.addEventListener("pointermove", (e) => {
            if (!dragType || dragType !== type) return;
            didMove = true;
            if (dragGhost) {
              dragGhost.style.left = e.clientX + "px";
              dragGhost.style.top = e.clientY + "px";
            }
          });
          btn.addEventListener("pointerup", (e) => {
            if (!dragType || dragType !== type) return;
            btn.classList.remove("dragging");
            if (dragGhost) {
              dragGhost.remove();
              dragGhost = null;
            }
            if (!didMove) {
              dragType = null;
              requestAnimationFrame(() => addNode(type));
              return;
            }
            const canvasRect = canvas.getBoundingClientRect();
            if (
              e.clientX >= canvasRect.left &&
              e.clientX <= canvasRect.right &&
              e.clientY >= canvasRect.top &&
              e.clientY <= canvasRect.bottom
            ) {
              const wx = (e.clientX - canvasRect.left - panX) / scale;
              const wy = (e.clientY - canvasRect.top - panY) / scale;
              const d = DEFAULTS[type];
              const n = {
                id: "n" + ++uid,
                type,
                x: wx - d.w / 2,
                y: wy - d.h / 2,
                w: d.w,
                h: d.h,
                label: d.label,
                sub: d.sub,
                color: rndColor(),
                rotate: 0,
              };
              if (type === "publisher" || type === "consumer")
                n.label = formatServiceName(n.label);
              nodes.push(n);
              createNodeEl(n);
              selectNode(n.id);
              snap();
            }
            dragType = null;
          });
          btn.addEventListener("pointercancel", () => {
            btn.classList.remove("dragging");
            if (dragGhost) {
              dragGhost.remove();
              dragGhost = null;
            }
            dragType = null;
          });
        });
      })();

      (function () {
        const resizer = document.getElementById("sidebar-resizer");
        const sidebar = document.getElementById("sidebar");
        let resizerActive = false,
          resizerStartX = 0,
          resizerStartW = 0;
        resizer.addEventListener("pointerdown", (e) => {
          clearActiveInteractions();
          resizerActive = true;
          resizerStartX = e.clientX;
          resizerStartW = sidebar.offsetWidth;
          resizer.classList.add("dragging");
          resizer.setPointerCapture(e.pointerId);
          e.preventDefault();
        });
        resizer.addEventListener("pointermove", (e) => {
          if (!resizerActive) return;
          const dx = resizerStartX - e.clientX;
          const raw = resizerStartW + dx;
          // Snap to collapsed (0) if dragged past threshold
          const newW = raw < 36 ? 0 : Math.min(280, Math.max(72, raw));
          sidebar.style.width = newW + "px";
          sidebar.style.overflow = newW === 0 ? "hidden" : "";
          resizer.title = newW === 0 ? "Drag right to expand blocks panel" : "";
        });
        resizer.addEventListener("pointerup", () => {
          resizerActive = false;
          resizer.classList.remove("dragging");
        });
      })();

      function fitView() {
        if (nodes.length === 0) return;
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
        const cw = canvas.clientWidth || 1200,
          ch = canvas.clientHeight || 700;
        const contentW = maxX - minX + pad * 2,
          contentH = maxY - minY + pad * 2;
        const newScale = Math.min(1, Math.min(cw / contentW, ch / contentH));
        scale = Math.max(0.15, Math.min(1, newScale));
        panX = (cw - (maxX - minX) * scale) / 2 - minX * scale;
        panY = (ch - (maxY - minY) * scale) / 2 - minY * scale;
        applyView();
      }

      equalizeAndNormalize();
      renderEdges();
      fitView();
      snap();

      // ══════════════════════════════════════
      // STATS PANEL
      // ══════════════════════════════════════
      function updateStats() {
        const panel = document.getElementById("stats-panel");
        const propPanel = document.getElementById("panel");
        // Show stats only when properties panel is hidden
        if (propPanel && propPanel.classList.contains("visible")) {
          panel.style.display = "none";
          return;
        }
        panel.style.display = "block";

        const counts = {
          message: 0,
          publisher: 0,
          exchange: 0,
          binding: 0,
          queue: 0,
          consumer: 0,
          separator: 0,
        };
        nodes.forEach((n) => {
          if (counts[n.type] !== undefined) counts[n.type]++;
        });

        // Count unique paths: message→publisher→exchange→binding→queue→consumer chains
        let paths = 0;
        nodes
          .filter((n) => n.type === "message")
          .forEach((msg) => {
            const pubs = successors(msg.id).filter((id) =>
              nodes.find((n) => n.id === id && n.type === "publisher"),
            );
            pubs.forEach((pubId) => {
              const exs = successors(pubId).filter((id) =>
                nodes.find((n) => n.id === id && n.type === "exchange"),
              );
              exs.forEach((exId) => {
                const binds = successors(exId).filter((id) =>
                  nodes.find((n) => n.id === id && n.type === "binding"),
                );
                binds.forEach((bId) => {
                  const qs = successors(bId).filter((id) =>
                    nodes.find((n) => n.id === id && n.type === "queue"),
                  );
                  qs.forEach((qId) => {
                    const cons = successors(qId).filter((id) =>
                      nodes.find((n) => n.id === id && n.type === "consumer"),
                    );
                    paths += cons.length;
                  });
                });
              });
            });
          });

        const typeColors = {
          message: "#db2877",
          publisher: "#4f46e5",
          exchange: "#d97706",
          binding: "#475569",
          queue: "#d97706",
          consumer: "#15803d",
        };
        const typeLabels = {
          message: "Messages",
          publisher: "Publishers",
          exchange: "Exchanges",
          binding: "Bindings",
          queue: "Queues",
          consumer: "Consumers",
        };
        let html = "";
        [
          "message",
          "publisher",
          "exchange",
          "binding",
          "queue",
          "consumer",
        ].forEach((t) => {
          if (counts[t] === 0) return;
          html += `<div class="stat-row"><span class="stat-label"><span class="stat-dot" style="background:${typeColors[t]}"></span>${typeLabels[t]}</span><span class="stat-val">${counts[t]}</span></div>`;
        });
        if (paths > 0)
          html += `<div class="stat-section">Routing</div><div class="stat-row"><span class="stat-label">Complete paths</span><span class="stat-val">${paths}</span></div>`;
        html += `<div class="stat-section">Canvas</div>`;
        html += `<div class="stat-row"><span class="stat-label">Total blocks</span><span class="stat-val">${nodes.filter((n) => n.type !== "separator").length}</span></div>`;
        html += `<div class="stat-row"><span class="stat-label">Connections</span><span class="stat-val">${edges.length}</span></div>`;
        document.getElementById("stats-content").innerHTML = html;
      }

      // Mobile drawer
      function openMobDrawer() {
        document.getElementById("mob-drawer").style.display = "block";
      }
      function closeMobDrawer() {
        document.getElementById("mob-drawer").style.display = "none";
      }

      function openRouteModal() {
        const overlay = document.getElementById("route-modal-overlay");
        overlay.style.display = "flex";
        [
          "rm-paste",
          "rm-msg",
          "rm-pub",
          "rm-ex",
          "rm-bind",
          "rm-q",
          "rm-con",
        ].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.value = "";
        });
        [
          "rm-msg-err",
          "rm-pub-err",
          "rm-ex-err",
          "rm-bind-err",
          "rm-q-err",
          "rm-con-err",
        ].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.textContent = "";
        });
        ["rm-msg", "rm-pub", "rm-ex", "rm-bind", "rm-q", "rm-con"].forEach(
          (id) => {
            const el = document.getElementById(id);
            if (el) el.style.borderColor = "var(--border)";
          },
        );
        setTimeout(() => document.getElementById("rm-paste").focus(), 80);
      }
      function closeRouteModal() {
        document.getElementById("route-modal-overlay").style.display = "none";
      }
      // Attach overlay click-to-close — deferred so modal HTML is guaranteed to exist
      function attachRouteModalListeners() {
        const overlay = document.getElementById("route-modal-overlay");
        if (!overlay) {
          setTimeout(attachRouteModalListeners, 50);
          return;
        }
        overlay.addEventListener("click", (e) => {
          if (e.target === overlay) closeRouteModal();
        });
        // Prevent clicks inside the modal from bubbling to overlay
        const modal = document.getElementById("route-modal");
        if (modal) modal.addEventListener("click", (e) => e.stopPropagation());
      }
      attachRouteModalListeners();
      const RM_RULES = {
        message: {
          pattern: /^[a-z0-9][a-z0-9._-]*$/i,
          hint: "lowercase.dot.separated, e.g. iam.user.created",
        },
        publisher: {
          pattern: /^[A-Za-z][A-Za-z0-9 _-]*$/,
          hint: "Service name, e.g. Iam Service",
        },
        exchange: {
          pattern: /^[a-z0-9][a-z0-9._-]*exchange$/i,
          hint: "e.g. iam.exchange",
        },
        binding: {
          pattern: /^(?:[a-z0-9_-]+|[*#])(?:\.(?:[a-z0-9_-]+|[*#]))*$/i,
          hint: "RabbitMQ key pattern: #  *  iam.user.created  iam.*  inventory.#  *.user.created",
        },
        queue: {
          pattern: /^[a-z0-9][a-z0-9._-]*queue$/i,
          hint: "e.g. audit-service.queue",
        },
        consumer: {
          pattern: /^[A-Za-z][A-Za-z0-9 _-]*$/,
          hint: "Service name, e.g. Audit Service",
        },
      };
      function rmValidate(inputId, type) {
        const el = document.getElementById(inputId);
        const err = document.getElementById(inputId + "-err");
        if (!el) return true;
        const val = el.value.trim();
        if (!val) {
          if (err) err.textContent = "";
          el.style.borderColor = "var(--border)";
          return false;
        }
        const rule = RM_RULES[type];
        const ok = rule ? rule.pattern.test(val) : true;
        el.style.borderColor = ok ? "var(--accent)" : "var(--danger)";
        if (err) err.textContent = ok ? "" : rule.hint;
        return ok && val.length > 0;
      }
      function rmAutoFill() {
        const msg = document.getElementById("rm-msg").value.trim();
        const exEl = document.getElementById("rm-ex");
        if (msg && !exEl.value) {
          const domain = msg.split(".")[0];
          exEl.value = domain + ".exchange";
          rmValidate("rm-ex", "exchange");
        }
        const bind = document.getElementById("rm-bind").value.trim();
        const con = document.getElementById("rm-con").value.trim();
        const qEl = document.getElementById("rm-q");
        if (con && !qEl.value) {
          const slug = con
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/-+$/, "");
          qEl.value = slug + ".queue";
          rmValidate("rm-q", "queue");
        }
      }
      function rmParsePaste() {
        const raw = document.getElementById("rm-paste").value.trim();
        if (!raw) return;
        let msg = "",
          pub = "",
          ex = "",
          bind = "",
          q = "",
          con = "";
        if (raw.startsWith("|")) {
          const cells = raw
            .split("|")
            .map((s) => s.trim().replace(/^`|`$/g, ""))
            .filter(Boolean);
          if (cells.length >= 6) {
            [msg, pub, ex, bind, q, con] = cells;
          }
        } else if (raw.startsWith("{") || raw.startsWith("[")) {
          try {
            const data = JSON.parse(raw);
            const nodeList = data.nodes || (Array.isArray(data) ? data : []);
            nodeList.forEach((n) => {
              if (n.type === "message") msg = n.label;
              if (n.type === "publisher") pub = n.label;
              if (n.type === "exchange") ex = n.label;
              if (n.type === "binding") bind = n.label;
              if (n.type === "queue") q = n.label;
              if (n.type === "consumer") con = n.label;
            });
          } catch (e) {
            /* ignore parse errors while typing */
          }
        }
        if (msg) document.getElementById("rm-msg").value = msg;
        if (pub) document.getElementById("rm-pub").value = pub;
        if (ex) document.getElementById("rm-ex").value = ex;
        if (bind) document.getElementById("rm-bind").value = bind;
        if (q) document.getElementById("rm-q").value = q;
        if (con) document.getElementById("rm-con").value = con;
        rmValidate("rm-msg", "message");
        rmValidate("rm-pub", "publisher");
        rmValidate("rm-ex", "exchange");
        rmValidate("rm-bind", "binding");
        rmValidate("rm-q", "queue");
        rmValidate("rm-con", "consumer");
      }
      function rmDomainColor(exLabel) {
        const domain = exLabel.split(".")[0].toLowerCase();
        const map = {
          iam: "#4f46e5",
          system: "#0891b2",
          policy: "#dc2626",
          org: "#d97706",
          catalog: "#65a30d",
          inventory: "#ca8a04",
          warehouse: "#0369a1",
          dispensing: "#db2777",
        };
        return map[domain] || rndColor();
      }
      function submitRoute() {
        const vals = {
          msg: document.getElementById("rm-msg").value.trim(),
          pub: document.getElementById("rm-pub").value.trim(),
          ex: document.getElementById("rm-ex").value.trim(),
          bind: document.getElementById("rm-bind").value.trim(),
          q: document.getElementById("rm-q").value.trim(),
          con: document.getElementById("rm-con").value.trim(),
        };
        const types = {
          msg: "message",
          pub: "publisher",
          ex: "exchange",
          bind: "binding",
          q: "queue",
          con: "consumer",
        };
        let allOk = true;
        Object.entries(types).forEach(([k, t]) => {
          const inputId = "rm-" + k;
          if (!vals[k]) {
            const err = document.getElementById(inputId + "-err");
            if (err) err.textContent = "Required";
            document.getElementById(inputId).style.borderColor =
              "var(--danger)";
            allOk = false;
          } else {
            if (!rmValidate(inputId, t)) allOk = false;
          }
        });
        if (!allOk) {
          toast("Please fix validation errors");
          return;
        }
        const domColor = rmDomainColor(vals.ex);
        const conColor = (() => {
          const cc = {
            audit: "#15803d",
            notification: "#7c3aed",
            reporting: "#0d9488",
            inventory: "#ca8a04",
            warehouse: "#0369a1",
            security: "#64748b",
            integration: "#94a3b8",
          };
          const key = Object.keys(cc).find((k) =>
            vals.con.toLowerCase().includes(k),
          );
          return key ? cc[key] : rndColor();
        })();
        function getOrMake(type, label, color) {
          const existing = nodes.find(
            (n) =>
              n.type === type && n.label.toLowerCase() === label.toLowerCase(),
          );
          if (existing) return existing;
          const d = DEFAULTS[type];
          const n = {
            id: "n" + ++uid,
            type,
            x:
              X[
                {
                  message: "msg",
                  publisher: "pub",
                  exchange: "ex",
                  binding: "bi",
                  queue: "q",
                  consumer: "con",
                }[type]
              ] || 0,
            y: 0,
            w: d.w,
            h: d.h,
            label,
            sub: "",
            color,
            rotate: 0,
          };
          nodes.push(n);
          createNodeEl(n);
          return n;
        }
        const nMsg = getOrMake("message", vals.msg, domColor);
        const nPub = getOrMake("publisher", vals.pub, domColor);
        const nEx = getOrMake("exchange", vals.ex, domColor);
        const nBind = getOrMake("binding", vals.bind, conColor);
        const nQ = getOrMake("queue", vals.q, conColor);
        const nCon = getOrMake("consumer", vals.con, conColor);
        function linkIfNew(s, t) {
          if (!edges.find((e) => e.src === s.id && e.tgt === t.id))
            edges.push({ id: "e" + ++uid, src: s.id, tgt: t.id, cps: [] });
        }
        linkIfNew(nMsg, nPub);
        linkIfNew(nPub, nEx);
        linkIfNew(nEx, nBind);
        linkIfNew(nBind, nQ);
        linkIfNew(nQ, nCon);
        equalizeAndNormalize();
        renderEdges();
        fitView();
        snap();
        closeRouteModal();
        toast("Route added");
      }
      document.addEventListener("keydown", (e) => {
        if (
          document.getElementById("route-modal-overlay").style.display ===
          "flex"
        ) {
          if (e.key === "Escape") {
            e.preventDefault();
            closeRouteModal();
          }
          if (
            e.key === "Enter" &&
            !e.shiftKey &&
            document.activeElement.tagName !== "TEXTAREA"
          ) {
            e.preventDefault();
            submitRoute();
          }
        }
      });

      // ══════════════════════════════════════════════════════════════
      // MOBILE / TOUCH SUPPORT
      // ══════════════════════════════════════════════════════════════
      (function () {
        const isMobile = () =>
          window.matchMedia("(max-width:700px)").matches ||
          ("ontouchstart" in window && navigator.maxTouchPoints > 1);

        // ── Gamepad helper (works for both touch and mouse on button)
        window.gpKey = function (key, down) {
          arrowKeys[key] = down;
          if (down) startMovement();
          else if (
            !arrowKeys.ArrowUp &&
            !arrowKeys.ArrowDown &&
            !arrowKeys.ArrowLeft &&
            !arrowKeys.ArrowRight
          )
            stopMovement();
        };

        // ── Pinch-to-zoom on canvas
        let lastPinchDist = 0;
        let pinchActive = false;
        let longPressTimer = null;
        let touchPanActive = false;
        let touchPanStart = { x: 0, y: 0 };
        let touchPanStartPX = { x: 0, y: 0 };

        canvas.addEventListener(
          "touchstart",
          (e) => {
            if (e.touches.length === 2) {
              // Pinch start
              pinchActive = true;
              touchPanActive = false;
              if (longPressTimer) {
                clearTimeout(longPressTimer);
                longPressTimer = null;
              }
              const dx = e.touches[0].clientX - e.touches[1].clientX;
              const dy = e.touches[0].clientY - e.touches[1].clientY;
              lastPinchDist = Math.hypot(dx, dy);
              e.preventDefault();
              return;
            }
            if (e.touches.length === 1) {
              // Single touch: pan by default; long-press for box select
              const t = e.touches[0];
              touchPanStart = { x: t.clientX, y: t.clientY };
              touchPanStartPX = { x: panX, y: panY };
              touchPanActive = true;
              pinchActive = false;
              // Long press (600ms) activates box selection
              longPressTimer = setTimeout(() => {
                touchPanActive = false;
                // Start box select at current touch pos
                const rect = canvas.getBoundingClientRect();
                selStart = {
                  x: t.clientX - rect.left,
                  y: t.clientY - rect.top,
                };
                deselectAll();
                longPressTimer = null;
                // Vibrate briefly if supported
                if (navigator.vibrate) navigator.vibrate(40);
              }, 600);
            }
          },
          { passive: false },
        );

        canvas.addEventListener(
          "touchmove",
          (e) => {
            if (e.touches.length === 2 && pinchActive) {
              const dx = e.touches[0].clientX - e.touches[1].clientX;
              const dy = e.touches[0].clientY - e.touches[1].clientY;
              const dist = Math.hypot(dx, dy);
              const ratio = dist / (lastPinchDist || dist);
              const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
              const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
              const rect = canvas.getBoundingClientRect();
              doZoom((ratio - 1) * 0.8, midX - rect.left, midY - rect.top);
              lastPinchDist = dist;
              e.preventDefault();
              return;
            }
            if (e.touches.length === 1) {
              const t = e.touches[0];
              if (longPressTimer) {
                // If moved significantly, cancel long press and stay in pan mode
                const moved = Math.hypot(
                  t.clientX - touchPanStart.x,
                  t.clientY - touchPanStart.y,
                );
                if (moved > 8) {
                  clearTimeout(longPressTimer);
                  longPressTimer = null;
                }
              }
              if (touchPanActive) {
                panX = touchPanStartPX.x + (t.clientX - touchPanStart.x);
                panY = touchPanStartPX.y + (t.clientY - touchPanStart.y);
                applyView();
                e.preventDefault();
                return;
              }
              if (selStart) {
                // Box select in progress via long press
                const rect = canvas.getBoundingClientRect();
                const fakeEv = {
                  clientX: t.clientX,
                  clientY: t.clientY,
                  pointerId: e.touches[0].identifier,
                  shiftKey: false,
                  ctrlKey: false,
                };
                // Manually run the select logic
                const curX = t.clientX - rect.left;
                const curY = t.clientY - rect.top;
                if (!selBox) {
                  selBox = document.createElement("div");
                  selBox.className = "selection-box";
                  canvas.appendChild(selBox);
                }
                const left = Math.min(selStart.x, curX),
                  top = Math.min(selStart.y, curY);
                const width = Math.abs(curX - selStart.x),
                  height = Math.abs(curY - selStart.y);
                selBox.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px;display:block`;
                const selWL = (left - panX) / scale,
                  selWT = (top - panY) / scale;
                const selWR = (left + width - panX) / scale,
                  selWB = (top + height - panY) / scale;
                groupSel = [];
                nodes.forEach((n) => {
                  const el = document.getElementById(n.id);
                  if (!el) return;
                  const intersects =
                    n.x < selWR &&
                    n.x + n.w > selWL &&
                    n.y < selWB &&
                    n.y + n.h > selWT;
                  el.classList.toggle("selected", intersects);
                  if (intersects) groupSel.push(n.id);
                });
                e.preventDefault();
              }
            }
          },
          { passive: false },
        );

        canvas.addEventListener(
          "touchend",
          (e) => {
            if (longPressTimer) {
              clearTimeout(longPressTimer);
              longPressTimer = null;
            }
            pinchActive = false;
            touchPanActive = false;
            if (selStart && selBox) {
              selBox.remove();
              selBox = null;
              selStart = null;
            }
          },
          { passive: true },
        );
      })();

      // ── Panel positioning: sit just below the topbar
      function updatePanelTop() {
        const tb = document.getElementById("topbar");
        if (!tb) return;
        const h = tb.getBoundingClientRect().height;
        document.documentElement.style.setProperty("--panel-top", h + 8 + "px");
      }
      updatePanelTop();
      // Re-measure on resize (topbar may wrap to more lines)
      const _topbarRO = new ResizeObserver(updatePanelTop);
      _topbarRO.observe(document.getElementById("topbar"));
    </script>