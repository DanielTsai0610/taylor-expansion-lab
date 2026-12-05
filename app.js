/**
 * app.js — 单一全屏无边界 60fps 数学交互舞台引擎（纯离线无依赖）
 */
(function () {
  'use strict';

  var M = window.TaylorMath;

  function $(id) {
    return document.getElementById(id);
  }

  function fmtVal(v, digits) {
    if (!Number.isFinite(v)) return 'NaN';
    var abs = Math.abs(v);
    if (abs > 0 && (abs < 1e-3 || abs >= 1e5)) return v.toExponential(3);
    return v.toFixed(digits === undefined ? 5 : digits);
  }

  function syncSliderTrack(el) {
    if (!el) return;
    var min = Number(el.min);
    var max = Number(el.max);
    var val = Number(el.value);
    var pct = (max > min) ? ((val - min) / (max - min)) * 100 : 0;
    el.style.setProperty('--pct', Math.max(0, Math.min(100, pct)).toFixed(2) + '%');
  }

  // ==================== 60fps 临界阻尼弹簧 ====================
  function Spring(initial, stiffness, damping) {
    this.val = initial;
    this.target = initial;
    this.vel = 0;
    this.k = stiffness || 180;
    this.d = damping || 22;
  }

  Spring.prototype.snap = function (v) {
    this.val = v;
    this.target = v;
    this.vel = 0;
  };

  Spring.prototype.step = function (dt) {
    var diff = this.target - this.val;
    if (Math.abs(diff) < 1e-4 && Math.abs(this.vel) < 1e-4) {
      this.val = this.target;
      this.vel = 0;
      return false;
    }
    var acc = this.k * diff - this.d * this.vel;
    this.vel += acc * dt;
    this.val += this.vel * dt;
    return true;
  };

  // ==================== 原理注记（按舞台动态载入右侧抽屉） ====================
  var NOTES_BY_VIEW = {
    0: '<h3>泰勒公式 · 四层结构</h3><p>围绕单一核心知识点，按“是什么 → 有多准 → 何时失效 → 有啥用”切分 4 人主讲章节。</p><ul><li>按键 0–4 直接切换无边界全屏舞台</li><li>画布任意空白处可拖拽平移、滚轮缩放、双击复原</li><li>第 1、2 舞台可直接拖拽绿点 x₀ 与白点 x</li></ul>',
    1: '<h3>01 核心定理</h3><p class="math">Pₙ(x) = ∑<sub>k=0..n</sub> f<sup>(k)</sup>(x₀)/k! · (x - x₀)<sup>k</sup></p><h3>答辩要点</h3><ul><li>在 x₀ 处共享 0 到 n 阶导数，令贴合区间随 x₀ 同步移动</li><li>直接拖拽绿点 x₀ 或红点 x 观察右下角各项贡献 cₖ(x-x₀)ᵏ 消长</li></ul><h3>AI 纠错记录</h3><p>AI 画 1/(1-x) 在 x=1 奇点处易跨渐近线连线，本引擎遇到无穷跳变自动断笔。</p>',
    2: '<h3>02 两种余项分工</h3><p>皮亚诺余项 Rₙ(x)=o((x-x₀)ⁿ) 刻画 x→x₀ 局部高阶无穷小；拉格朗日余项锁定有限区间最大误差帽。</p><h3>答辩要点</h3><ul><li>拖拽白点 x 逼近 x₀，右上皮亚诺比值条平滑归零</li><li>三角函数按实际区间求 sup|f⁽ⁿ⁺¹⁾|，比教材 M=1 保守界更紧</li></ul><h3>AI 纠错记录</h3><p>当 |Rₙ| &lt; 10⁻¹³ 时反解 ξ* 会因双精度下溢算出 NaN，已加下溢保护。</p>',
    3: '<h3>03 圆盘边界定理</h3><p>实轴幂级数的收敛半径等于中心 z₀ 到最近复平面奇点的欧氏距离。</p><h3>答辩要点</h3><ul><li>柯西平坦函数 e^(-1/x²) 在 0 点全导为 0 却非解析（R=0，泰勒多项式恒为 0）；移至 x₀=0.8 按 Leibniz 递推在 (0,1.6) 收敛</li><li>右上方悬浮复平面圆盘直接连线展示奇点如何压扁实轴收敛区</li></ul><h3>AI 纠错记录</h3><p>AI 常误称 C^∞ 无穷可微必收敛，用 1/(1+ax²) 与 e^(-1/x²) 当场证伪。</p>',
    4: '<h3>04 工程与极限本质</h3><p>求极限需“上下同阶不归零”，芯片算三角靠“π/2 折叠到 [-π/4, π/4] 再套低阶多项式”。</p><h3>答辩要点</h3><ul><li>切到双单摆拉高 θ₀=70°，右方开放双摆直观出现相位漂移 Δθ</li><li>sin(100) 硬套麦克劳林时中间项可达 10³⁰ 量级（35 阶时 8.6×10²⁹），远超结果量级，灾难相消；先做 π/2 折叠，15 阶就到双精度</li></ul><h3>AI 纠错记录</h3><p>AI 解加减法极限常乱用等价无穷小消成 0，且写代码易漏角度区间归约。</p>'
  };

  // 调试钩子：便于课堂现场用控制台核对视图与状态（也方便自动化回归）
  window.__labState = null;

  // ==================== 单一全屏无边界画布状态 ====================
  var canvas = $('stage-canvas');
  var ctx = canvas.getContext('2d');
  // canvas 内文字也跟随 state.uiScale 放大（F 大屏模式）
  (function () {
    var proto = Object.getPrototypeOf(ctx);
    var desc = Object.getOwnPropertyDescriptor(proto, 'font');
    if (!desc || !desc.set) return;
    Object.defineProperty(ctx, 'font', {
      configurable: true,
      get: function () { return desc.get.call(ctx); },
      set: function (v) {
        var k = state.uiScale || 1;
        if (k !== 1 && typeof v === 'string' && v.indexOf('px') >= 0) {
          v = v.replace(/([0-9]*\.?[0-9]+)px/g, function (m, p) { return (parseFloat(p) * k).toFixed(2) + 'px'; });
        }
        desc.set.call(ctx, v);
      }
    });
  })();
  var dim = { width: window.innerWidth, height: window.innerHeight, dpr: 1 };

  var DEFAULT_VIEWS = {
    0: { xMin: -6.5, xMax: 6.5, yMin: -2.6, yMax: 2.6 },
    1: Object.assign({}, M.FUNCTIONS.sin.defaultView),
    2: Object.assign({}, M.FUNCTIONS.sin.defaultView),
    3: { xMin: -2.2, xMax: 4.4, yMin: -1.6, yMax: 2.2 },
    4: { xMin: -0.55, xMax: 0.95, yMin: -0.45, yMax: 1.25 }
  };

  var state = {
    activeView: 0,
    mouseNorm: { x: 0, y: 0 },
    l0: { spX0: new Spring(0, 120, 18) },
    hoverWorld: null,
    draggingView: false,
    draggingHandle: null,
    hoveredHandle: null,
    dragStart: null,
    notesOpen: false,
    uiScale: 1,
    views: {
      0: Object.assign({}, DEFAULT_VIEWS[0]),
      1: Object.assign({}, DEFAULT_VIEWS[1]),
      2: Object.assign({}, DEFAULT_VIEWS[2]),
      3: Object.assign({}, DEFAULT_VIEWS[3]),
      4: Object.assign({}, DEFAULT_VIEWS[4])
    },
    l1: {
      fn: 'sin', n: 3, x0: 0, x: 1.2, playing: false, showGhosts: true, showParticles: true, timer: null,
      spN: new Spring(3, 170, 21), spX0: new Spring(0, 220, 24), spX: new Spring(1.2, 220, 24)
    },
    l2: {
      fn: 'sin', n: 3, x0: 0, x: 1.0, r: 1.0, tol: 1e-4,
      spN: new Spring(3, 170, 21), spX0: new Spring(0, 220, 24), spX: new Spring(1.0, 220, 24)
    },
    l3: {
      caseId: 'cauchy', n: 10, param: 1.0, cauchyShifted: false,
      spN: new Spring(10, 170, 21), spParam: new Spring(1.0, 200, 23)
    },
    l4: {
      mode: 'pendulum', limitCase: 'sinx_x3', limN: 2, limX: 0.08,
      theta: 25, tolPct: 1.0, cpuX: 20, cpuN: 15,
      pend: { t: 0, thExact: 25 * Math.PI / 180, wExact: 0, thLin: 25 * Math.PI / 180, wLin: 0, trailExact: [], trailLin: [] }
    }
  };

  function curView() { return state.views[state.activeView]; }
  function sx(wx) {
    var v = curView();
    return ((wx - v.xMin) / (v.xMax - v.xMin)) * dim.width;
  }
  function sy(wy) {
    var v = curView();
    return ((v.yMax - wy) / (v.yMax - v.yMin)) * dim.height;
  }
  function wx(px) {
    var v = curView();
    return v.xMin + (px / Math.max(1, dim.width)) * (v.xMax - v.xMin);
  }
  function wy(py) {
    var v = curView();
    return v.yMax - (py / Math.max(1, dim.height)) * (v.yMax - v.yMin);
  }

  function syncCanvasSize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(320, window.innerWidth);
    var h = Math.max(240, window.innerHeight);
    var pw = Math.round(w * dpr);
    var ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    dim = { width: w, height: h, dpr: dpr };
  }

  function activeHandles() {
    if (state.activeView === 1) {
      return [
        {
          id: 'x0',
          getWorldPos: function () {
            var x0 = state.l1.spX0.val;
            return { x: x0, y: M.FUNCTIONS[state.l1.fn].eval(x0) };
          },
          onDrag: function (nx) {
            var fn = M.FUNCTIONS[state.l1.fn];
            var c = Math.max(fn.x0Min, Math.min(fn.x0Max, nx));
            state.l1.x0 = c; state.l1.spX0.snap(c);
            var el = $('l1-x0'); el.value = c.toFixed(2); syncSliderTrack(el);
            updateView1DOM();
          }
        },
        {
          id: 'x',
          getWorldPos: function () {
            var x = state.l1.spX.val;
            return { x: x, y: M.evalTaylorContinuous(state.l1.fn, state.l1.spX0.val, state.l1.spN.val, x) };
          },
          onDrag: function (nx) {
            var c = Math.max(-5, Math.min(5, nx));
            state.l1.x = c; state.l1.spX.snap(c);
            var el = $('l1-x'); el.value = c.toFixed(2); syncSliderTrack(el);
            updateView1DOM();
          }
        }
      ];
    }
    if (state.activeView === 2) {
      return [
        {
          id: 'x0-2',
          getWorldPos: function () {
            var x0 = state.l2.spX0.val;
            return { x: x0, y: M.FUNCTIONS[state.l2.fn].eval(x0) };
          },
          onDrag: function (nx) {
            var fn = M.FUNCTIONS[state.l2.fn];
            var c = Math.max(fn.x0Min, Math.min(fn.x0Max, nx));
            state.l2.x0 = c; state.l2.spX0.snap(c);
            var el = $('l2-x0'); if (el) { el.value = c.toFixed(2); syncSliderTrack(el); }
            clampView2Radius(fn, c);
            updateView2DOM();
          }
        },
        {
          id: 'x2',
          getWorldPos: function () {
            var x = state.l2.spX.val;
            return { x: x, y: M.FUNCTIONS[state.l2.fn].eval(x) };
          },
          onDrag: function (nx) {
            var c = Math.max(-3, Math.min(3, nx));
            state.l2.x = c; state.l2.spX.snap(c);
            var el = $('l2-x'); el.value = c.toFixed(2); syncSliderTrack(el);
            updateView2DOM();
          }
        }
      ];
    }
    return [];
  }

  function findHandleAt(px, py) {
    var hs = activeHandles();
    for (var i = 0; i < hs.length; i++) {
      var pos = hs[i].getWorldPos();
      if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) continue;
      if (Math.hypot(px - sx(pos.x), py - sy(pos.y)) <= 18) return hs[i];
    }
    return null;
  }

  // 画布鼠标交互（全局透传，无遮挡）
  function bindPointer(el, handlers) {
    if (window.PointerEvent) {
      el.addEventListener('pointerdown', handlers.down);
      window.addEventListener('pointermove', handlers.move);
      window.addEventListener('pointerup', handlers.up);
      el.addEventListener('pointercancel', handlers.up);
      el.addEventListener('pointerleave', handlers.leave);
    } else {
      el.addEventListener('mousedown', handlers.down);
      window.addEventListener('mousemove', handlers.move);
      window.addEventListener('mouseup', handlers.up);
      el.addEventListener('mouseleave', handlers.leave);
    }
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (state.activeView === 0) return;
    var hit = findHandleAt(e.clientX, e.clientY);
    if (hit) {
      state.draggingHandle = hit;
      canvas.style.cursor = 'grabbing';
      return;
    }
    state.draggingView = true;
    state.dragStart = { x: e.clientX, y: e.clientY, view: Object.assign({}, curView()) };
  });

  window.addEventListener('pointermove', function (e) {
    if (state.activeView === 0 && !coverEntry) {
      state.mouseNorm.x = 2 * e.clientX / dim.width - 1;
      state.mouseNorm.y = 2 * e.clientY / dim.height - 1;
      state.l0.spX0.target = state.mouseNorm.x * 2.4;
      if (reducedMotion.matches) state.l0.spX0.snap(state.l0.spX0.target);
      return;
    }
    if (state.draggingHandle) {
      state.draggingHandle.onDrag(wx(e.clientX), wy(e.clientY));
      return;
    }
    if (state.draggingView && state.dragStart) {
      var v = state.dragStart.view;
      var dxW = ((e.clientX - state.dragStart.x) / Math.max(1, dim.width)) * (v.xMax - v.xMin);
      var dyW = ((e.clientY - state.dragStart.y) / Math.max(1, dim.height)) * (v.yMax - v.yMin);
      var target = curView();
      target.xMin = v.xMin - dxW; target.xMax = v.xMax - dxW;
      target.yMin = v.yMin + dyW; target.yMax = v.yMax + dyW;
      return;
    }

    if (e.target === canvas && state.activeView > 0) {
      var hit = findHandleAt(e.clientX, e.clientY);
      state.hoveredHandle = hit;
      canvas.style.cursor = hit ? 'grab' : 'crosshair';
      state.hoverWorld = { x: wx(e.clientX), y: wy(e.clientY) };
      if (state.activeView === 1) {
        var s1 = state.l1;
        var f = M.FUNCTIONS[s1.fn].eval(state.hoverWorld.x);
        var p = M.evalTaylor(s1.fn, s1.x0, s1.n, state.hoverWorld.x);
        $('hover-readout').textContent = 'x ' + state.hoverWorld.x.toFixed(2) + ' · f ' + fmtVal(f, 3) + ' · P ' + fmtVal(p, 3);
      }
    }
  });

  window.addEventListener('pointerup', function () {
    state.draggingView = false;
    if (state.draggingHandle) {
      state.draggingHandle = null;
      canvas.style.cursor = state.hoveredHandle ? 'grab' : 'crosshair';
    }
  });

  canvas.addEventListener('pointerleave', function () {
    state.hoverWorld = null;
    if (state.activeView === 1) $('hover-readout').textContent = '';
  });

  canvas.addEventListener('wheel', function (e) {
    if (state.activeView === 0) return;
    e.preventDefault();
    var mwx = wx(e.clientX);
    var mwy = wy(e.clientY);
    var factor = e.deltaY > 0 ? 1.14 : 0.88;
    var v = curView();
    v.xMin = mwx + (v.xMin - mwx) * factor;
    v.xMax = mwx + (v.xMax - mwx) * factor;
    v.yMin = mwy + (v.yMin - mwy) * factor;
    v.yMax = mwy + (v.yMax - mwy) * factor;
  }, { passive: false });

  canvas.addEventListener('dblclick', function () {
    if (state.activeView > 0) resetActiveView();
  });

  // ==================== 开放空间通用绘图原语 ====================
  function niceStep(span) {
    var raw = span / 9;
    var mag = Math.pow(10, Math.floor(Math.log10(Math.max(1e-12, raw))));
    var norm = raw / mag;
    if (norm < 1.5) return 1 * mag;
    if (norm < 3.5) return 2 * mag;
    if (norm < 7.5) return 5 * mag;
    return 10 * mag;
  }

  function drawOpenGrid() {
    var v = curView();
    var w = dim.width;
    var h = dim.height;
    var stepX = niceStep(v.xMax - v.xMin);
    var stepY = niceStep(v.yMax - v.yMin);

    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
    ctx.fillStyle = 'rgba(243, 242, 238, 0.36)';
    ctx.font = '12px Consolas, monospace';

    var startX = Math.ceil(v.xMin / stepX) * stepX;
    for (var x = startX; x <= v.xMax + stepX * 0.01; x += stepX) {
      var px = sx(x);
      ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
      if (Math.abs(x) > stepX * 0.05) {
        var ly = Math.min(h - 76, Math.max(92, sy(0) + 16));
        ctx.fillText(M.formatNum(x, 2), px + 3, ly);
      }
    }

    var startY = Math.ceil(v.yMin / stepY) * stepY;
    for (var y = startY; y <= v.yMax + stepY * 0.01; y += stepY) {
      var py = sy(y);
      ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(w, py); ctx.stroke();
      if (Math.abs(y) > stepY * 0.05) {
        var lx = Math.min(w - 58, Math.max(24, sx(0) + 6));
        ctx.fillText(M.formatNum(y, 2), lx, py - 4);
      }
    }

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    var ay = sy(0);
    if (ay >= 0 && ay <= h) { ctx.beginPath(); ctx.moveTo(0, ay); ctx.lineTo(w, ay); ctx.stroke(); }
    var ax = sx(0);
    if (ax >= 0 && ax <= w) { ctx.beginPath(); ctx.moveTo(ax, 0); ctx.lineTo(ax, h); ctx.stroke(); }
  }

  function drawCurve(fn, color, width, dashed) {
    var v = curView();
    var samples = Math.max(360, Math.round(dim.width * 1.1));
    var spanY = v.yMax - v.yMin;
    var yLo = v.yMin - spanY * 1.8;
    var yHi = v.yMax + spanY * 1.8;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width || 2.1;
    if (dashed) ctx.setLineDash([6, 4]);

    var drawing = false;
    var prevY = NaN;
    ctx.beginPath();
    for (var i = 0; i <= samples; i++) {
      var x = v.xMin + (i / samples) * (v.xMax - v.xMin);
      var y = fn(x);
      var ok = Number.isFinite(y) && y >= yLo && y <= yHi;
      if (ok && drawing && Math.abs(y - prevY) > spanY * 0.95) ok = false;
      if (!ok) { drawing = false; prevY = NaN; continue; }
      var px = sx(x);
      var py = sy(y);
      if (!drawing) { ctx.moveTo(px, py); drawing = true; }
      else ctx.lineTo(px, py);
      prevY = y;
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawCurveParticles(fn, color, t, count) {
    var v = curView();
    var spanX = v.xMax - v.xMin;
    ctx.save();
    ctx.fillStyle = color;
    for (var i = 0; i < count; i++) {
      var u = ((i / count) + t * 0.065) % 1;
      var x = v.xMin + u * spanX;
      var y = fn(x);
      if (!Number.isFinite(y) || y < v.yMin || y > v.yMax) continue;
      ctx.globalAlpha = 0.22 + 0.65 * Math.sin(u * Math.PI);
      ctx.beginPath();
      ctx.arc(sx(x), sy(y), (i % 3 === 0) ? 2.2 : 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawConvergenceBand(x0, radius) {
    if (!Number.isFinite(radius) || radius <= 0) return;
    var pL = Math.max(0, Math.min(sx(x0 - radius), sx(x0 + radius)));
    var pR = Math.min(dim.width, Math.max(sx(x0 - radius), sx(x0 + radius)));
    if (pR <= pL) return;
    ctx.fillStyle = 'rgba(92, 214, 168, 0.045)';
    ctx.fillRect(pL, 0, pR - pL, dim.height);
    ctx.save();
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = 'rgba(92, 214, 168, 0.35)';
    ctx.lineWidth = 1;
    [x0 - radius, x0 + radius].forEach(function (bx) {
      var px = sx(bx);
      if (px >= 0 && px <= dim.width) {
        ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, dim.height); ctx.stroke();
      }
    });
    ctx.restore();
  }

  function drawAsymptote(xPole, label) {
    var px = sx(xPole);
    if (px < 0 || px > dim.width) return;
    ctx.save();
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = 'rgba(157, 140, 245, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, dim.height); ctx.stroke();
    if (label) {
      ctx.fillStyle = '#9d8cf5';
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.fillText(label, px + 6, 104);
    }
    ctx.restore();
  }

  function drawMarker(x, y, color, radius, pulseT) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    var px = sx(x);
    var py = sy(y);
    if (px < -24 || px > dim.width + 24 || py < -24 || py > dim.height + 24) return;
    var r = radius || 5;
    ctx.save();
    if (pulseT !== undefined) {
      var ringR = r + 4 + 4 * (0.5 + 0.5 * Math.sin(pulseT * 4));
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(px, py, ringR, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#050507';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function drawPin(x, y, dxPx, dyPx, text, color) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    var px = sx(x);
    var py = sy(y);
    if (px < 0 || px > dim.width || py < 0 || py > dim.height) return;
    ctx.save();
    ctx.font = 'bold 14px Consolas, monospace';
    var tw = ctx.measureText(text).width;
    var ex = Math.max(24, Math.min(dim.width - tw - 24, px + dxPx));
    var ey = Math.max(96, Math.min(dim.height - 76, py + dyPx));
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ex + (dxPx < 0 ? tw : 0), ey - 3); ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(text, ex, ey);
    ctx.restore();
  }

  function drawEnvelopeBand(upperFn, lowerFn, fillStyle) {
    var v = curView();
    var samples = 220;
    var spanY = v.yMax - v.yMin;
    var yLo = v.yMin - spanY;
    var yHi = v.yMax + spanY;
    var ptsTop = [];
    var ptsBot = [];

    function flush() {
      if (ptsTop.length < 2) return;
      ctx.save();
      ctx.fillStyle = fillStyle;
      ctx.beginPath();
      ctx.moveTo(ptsTop[0][0], ptsTop[0][1]);
      for (var i = 1; i < ptsTop.length; i++) ctx.lineTo(ptsTop[i][0], ptsTop[i][1]);
      for (var j = ptsBot.length - 1; j >= 0; j--) ctx.lineTo(ptsBot[j][0], ptsBot[j][1]);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    for (var i = 0; i <= samples; i++) {
      var x = v.xMin + (i / samples) * (v.xMax - v.xMin);
      var u = upperFn(x);
      var l = lowerFn(x);
      if (Number.isFinite(u) && Number.isFinite(l)) {
        ptsTop.push([sx(x), sy(Math.max(yLo, Math.min(yHi, u)))]);
        ptsBot.push([sx(x), sy(Math.max(yLo, Math.min(yHi, l)))]);
      } else {
        flush(); ptsTop = []; ptsBot = [];
      }
    }
    flush();
  }

  // ==================== 五大无边界舞台渲染 ====================
  // The cover and chapter 01 share real curve coordinates so the camera
  // can approach the expansion point and hand off the exact same viewport.
  var coverEntry = null;
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function coverFrame(progress) {
    var s = state.l1;
    var fn = M.FUNCTIONS[s.fn];
    var y0 = fn.eval(s.x0);
    if (!Number.isFinite(y0)) y0 = 0;
    var base = fn.defaultView;
    var narrow = dim.width <= 760;
    var scale = 1 - 0.55 * progress;
    var xFraction = (narrow ? 0.66 : 0.73) * (1 - progress) + 0.5 * progress;
    var yFraction = (narrow ? 0.59 : 0.47) * (1 - progress) + 0.5 * progress;
    var width = (base.xMax - base.xMin) * scale;
    var height = (base.yMax - base.yMin) * scale;
    return {
      xMin: s.x0 - width * xFraction,
      xMax: s.x0 + width * (1 - xFraction),
      yMin: y0 - height * (1 - yFraction),
      yMax: y0 + height * yFraction
    };
  }

  var MATRIX_GLYPHS = ['0', '1', '∑', '∂', 'π', 'ε', 'δ', '∞', 'e', '∫', 'θ', 'ξ'];

  function renderOriginalCover(t) {
    var opacity = ctx.globalAlpha;
    var w = dim.width;
    var h = dim.height;
    var cellW = 34;
    var cellH = 28;
    var lightCx = w * 0.5 + state.mouseNorm.x * 120;
    var lightCy = h * 0.26 + state.mouseNorm.y * 50;

    ctx.font = '13px Consolas, monospace';
    ctx.textAlign = 'center';
    for (var gy = 24; gy < h * 0.68; gy += cellH) {
      for (var gx = 18; gx < w; gx += cellW) {
        var d = Math.hypot((gx - lightCx) * 0.82, (gy - lightCy) * 1.28);
        var fade = Math.max(0, 1 - d / (w * 0.54));
        if (fade <= 0.02) continue;
        var pulse = 0.68 + 0.32 * Math.sin(t * 1.15 + gx * 0.035 + gy * 0.055);
        var idx = Math.abs(Math.floor((gx * 7 + gy * 13 + Math.floor(t * 2)) % MATRIX_GLYPHS.length));
        ctx.fillStyle = 'rgba(243, 242, 238, ' + (fade * fade * 0.30 * pulse).toFixed(3) + ')';
        ctx.fillText(MATRIX_GLYPHS[idx], gx, gy);
      }
    }
    ctx.textAlign = 'left';

    var glowCx = w * 0.5 + state.l0.spX0.val * 18;
    var glowCy = h * 0.53;
    var rGlow = ctx.createRadialGradient(glowCx, glowCy, 20, w * 0.5, glowCy, w * 0.44);
    rGlow.addColorStop(0, 'rgba(175, 24, 30, 0.24)');
    rGlow.addColorStop(0.52, 'rgba(90, 12, 18, 0.08)');
    rGlow.addColorStop(1, 'rgba(5, 5, 7, 0)');
    ctx.fillStyle = rGlow;
    ctx.fillRect(0, h * 0.14, w, h * 0.62);

    function heroWaveY(px) {
      var drift = Math.sin(t * 0.42) * 0.14 + state.l0.spX0.val * 0.18;
      var nx = px / Math.max(1, w);
      var base = h * 0.60;
      var amp = Math.min(92, h * 0.098);
      return base - amp * (
        0.78 * Math.cos((nx - 0.58) * 3.65 * Math.PI + drift) +
        0.24 * Math.sin((nx - 0.42) * 1.8 * Math.PI - drift * 0.45)
      );
    }

    var waveSamples = Math.max(240, Math.round(w / 4));
    ctx.beginPath();
    for (var i = 0; i <= waveSamples; i++) {
      var px = (i / waveSamples) * w;
      var py = heroWaveY(px);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();

    var bodyGrad = ctx.createLinearGradient(0, h * 0.48, 0, h * 0.80);
    bodyGrad.addColorStop(0, 'rgba(176, 30, 34, 0.58)');
    bodyGrad.addColorStop(0.36, 'rgba(108, 16, 24, 0.34)');
    bodyGrad.addColorStop(0.78, 'rgba(26, 6, 10, 0.14)');
    bodyGrad.addColorStop(1, '#050507');
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    [
      { stroke: 'rgba(230, 51, 41, 0.28)', width: 8 },
      { stroke: 'rgba(245, 78, 62, 0.62)', width: 3 },
      { stroke: 'rgba(255, 134, 114, 0.96)', width: 1.4 }
    ].forEach(function (pass) {
      ctx.beginPath();
      for (var j = 0; j <= waveSamples; j++) {
        var wxp = (j / waveSamples) * w;
        var wyp = heroWaveY(wxp);
        if (j === 0) ctx.moveTo(wxp, wyp);
        else ctx.lineTo(wxp, wyp);
      }
      ctx.strokeStyle = pass.stroke;
      ctx.lineWidth = pass.width;
      ctx.stroke();
    });

    for (var pIdx = 0; pIdx < 28; pIdx++) {
      var u = ((pIdx / 28) + t * 0.025) % 1;
      var sxp = u * w;
      var syp = heroWaveY(sxp) + Math.sin(t * 2 + pIdx) * 3;
      ctx.fillStyle = (pIdx % 3 === 0) ? '#d9b650' : '#ff8c78';
      ctx.globalAlpha = opacity * (0.25 + 0.6 * Math.sin(u * Math.PI));
      ctx.beginPath();
      ctx.arc(sxp, syp, (pIdx % 4 === 0) ? 2.0 : 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function renderView0(t, progress, fade) {
    state.views[0] = coverFrame(progress);
    var s = state.l1;
    var fn = M.FUNCTIONS[s.fn];
    var y0 = fn.eval(s.x0);
    var x = sx(s.x0), y = sy(Number.isFinite(y0) ? y0 : 0);

    ctx.save();
    ctx.globalAlpha = 0.12 + 0.88 * fade;
    drawOpenGrid();
    ctx.restore();

    drawCurve(fn.eval, 'rgba(249, 243, 231, 0.84)', 2.2, false);
    var approximate = function (x) { return M.evalTaylor(s.fn, s.x0, s.n, x); };
    if (fade < 1) drawCurve(approximate, 'rgba(234, 70, 49, ' + (0.36 * (1 - fade)).toFixed(3) + ')', 7, false);
    drawCurve(approximate, '#e63329', 2.5, false);
    drawMarker(s.x0, y0, '#5cd6a8', 5 + 2 * (1 - fade));
  }

  function startCoverEntry() {
    if (state.activeView !== 0 || coverEntry) return;
    if (reducedMotion.matches) {
      enterApproximation();
      return;
    }
    coverEntry = { start: null };
    var overlay = $('cover-overlay');
    overlay.classList.add('entering');
    overlay.inert = true;
  }

  function enterApproximation() {
    var s = state.l1;
    s.spX0.snap(s.x0);
    s.spN.snap(s.n);
    state.views[1] = coverFrame(1);
    switchView(1);
    document.querySelector('.nav-tab[data-view="1"]').focus();
  }

  function renderView1(t) {
    drawOpenGrid();
    var s = state.l1;
    var fn = M.FUNCTIONS[s.fn];
    var nFloat = s.spN.val;
    var x0 = s.spX0.val;
    var xTest = s.spX.val;
    var radiusV = fn.radius ? fn.radius(x0) : NaN;
    var polyRaw = function (x) { return M.evalTaylorContinuous(s.fn, x0, nFloat, x); };
    var polyFn = Number.isFinite(radiusV)
      ? function (x) { return Math.abs(x - x0) <= radiusV ? polyRaw(x) : NaN; }
      : polyRaw;

    drawConvergenceBand(x0, radiusV);
    if (fn.asymptotes) fn.asymptotes.forEach(function (a) { drawAsymptote(a, 'x=' + a); });

    if (s.showGhosts) {
      var maxG = Math.min(s.n - 1, 6);
      for (var k = Math.max(0, s.n - maxG); k < s.n; k++) {
        var alpha = 0.08 + 0.14 * ((k - Math.max(0, s.n - maxG) + 1) / Math.max(1, maxG));
        drawCurve((function (ord) {
          return function (x) { return M.evalTaylor(s.fn, x0, ord, x); };
        })(k), 'rgba(217, 182, 80, ' + alpha.toFixed(2) + ')', 1.1, false);
      }
    }

    drawCurve(fn.eval, '#f3f2ee', 2.2, false);
    drawCurve(polyFn, '#e63329', 2.5, false);
    if (s.showParticles) drawCurveParticles(polyFn, '#d9b650', t, 26);

    var fxT = fn.eval(xTest);
    var pnT = polyFn(xTest);
    if (Number.isFinite(fxT) && Number.isFinite(pnT)) {
      ctx.save();
      ctx.strokeStyle = '#e63329';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(sx(xTest), sy(fxT)); ctx.lineTo(sx(xTest), sy(pnT)); ctx.stroke();
      ctx.restore();
    }

    drawMarker(x0, fn.eval(x0), '#5cd6a8', 6, t);
    drawMarker(xTest, fxT, '#f3f2ee', 4);
    drawMarker(xTest, pnT, '#e63329', 5.5);
    drawPin(x0, fn.eval(x0), -74, -22, 'x₀ ' + x0.toFixed(2), '#5cd6a8');
    drawPin(xTest, pnT, 14, -18, 'P' + s.n + ' ' + fmtVal(pnT, 3), '#d9b650');

    // 收敛半径边界标注：|x-x₀| = R
    if (Number.isFinite(radiusV) && radiusV > 0) {
      ctx.save();
      ctx.font = '12px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(92, 214, 168, 0.78)';
      [x0 - radiusV, x0 + radiusV].forEach(function (bx) {
        var px = sx(bx);
        if (px > 46 && px < dim.width - 46) ctx.fillText('|x-x₀| = R', px, 30);
      });
      ctx.restore();
    }
    // 越界时直接标出“此处不收敛”，免得学生把竖直段当成渐近线
    if (Number.isFinite(radiusV) && Math.abs(xTest - x0) > radiusV) {
      drawPin(xTest, fn.eval(xTest), -96, -26, '|x-x₀| > R 级数发散', '#e63329');
    }

    // 右下角无边框 cₖ(x-x₀)ᵏ 柱状谱
    var terms = M.evalTerms(s.fn, s.x0, s.n, s.x);
    var bwArea = Math.min(280, dim.width * 0.26);
    var bx0 = dim.width - bwArea - 28;
    var by0 = dim.height - 165;
    var bh = 74;
    var maxAbs = 1e-6;
    terms.forEach(function (tr) { if (Number.isFinite(tr.value) && Math.abs(tr.value) > maxAbs) maxAbs = Math.abs(tr.value); });

    var zeroY = by0 + bh * 0.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath(); ctx.moveTo(bx0, zeroY); ctx.lineTo(bx0 + bwArea, zeroY); ctx.stroke();
    ctx.fillStyle = 'rgba(243, 242, 238, 0.52)';
    ctx.font = 'bold 13px Consolas, monospace';
    ctx.fillText('cₖ(x-x₀)ᵏ', bx0, by0 - 8);

    var slot = bwArea / Math.max(1, terms.length);
    var barW = Math.max(4, Math.min(18, slot * 0.58));
    terms.forEach(function (tr, idx) {
      if (!Number.isFinite(tr.value)) return;
      var cx = bx0 + (idx + 0.5) * slot;
      var hBar = (tr.value / maxAbs) * (bh * 0.45);
      ctx.fillStyle = tr.value >= 0 ? '#5cd6a8' : '#e63329';
      if (hBar >= 0) ctx.fillRect(cx - barW / 2, zeroY - hBar, barW, hBar);
      else ctx.fillRect(cx - barW / 2, zeroY, barW, -hBar);
    });
  }

  function renderView2(t) {
    drawOpenGrid();
    var s = state.l2;
    var fn = M.FUNCTIONS[s.fn];
    var x0 = s.spX0.val;
    var xTest = s.spX.val;
    var nFloat = s.spN.val;
    var res = M.analyzeRemainder(s.fn, s.x0, s.n, s.x);
    var custom = s.fn === 'custom';

    if (fn.asymptotes) fn.asymptotes.forEach(function (a) { drawAsymptote(a, 'x=' + a); });

    var boundFn = function (x) {
      if (custom) {
        if (!Number.isFinite(res.lagrangeBound) || x < Math.min(x0, xTest) || x > Math.max(x0, xTest)) return NaN;
        return M.scaleCustomBound(res.boundCoefficient, Math.abs(x - x0), s.n + 1);
      }
      var sup = M.lagrangeSupDeriv(s.fn, s.n + 1, x0, x);
      if (!Number.isFinite(sup)) return NaN;
      return sup * Math.pow(Math.abs(x - x0), s.n + 1) / M.factorial(s.n + 1);
    };
    var breathe = 0.11 + 0.035 * Math.sin(t * 2.2);
    drawEnvelopeBand(
      function (x) { return M.evalTaylorContinuous(s.fn, x0, nFloat, x) + boundFn(x); },
      function (x) { return M.evalTaylorContinuous(s.fn, x0, nFloat, x) - boundFn(x); },
      'rgba(217, 182, 80, ' + breathe.toFixed(3) + ')'
    );
    drawCurve(fn.eval, '#f3f2ee', 2.2, false);
    drawCurve(function (x) { return M.evalTaylorContinuous(s.fn, x0, nFloat, x); }, '#e63329', 2.4, false);

    if (res.valid) {
      var fxT = fn.eval(xTest);
      var pnT = M.evalTaylorContinuous(s.fn, x0, nFloat, xTest);
      ctx.strokeStyle = '#e63329'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx(xTest), sy(fxT)); ctx.lineTo(sx(xTest), sy(pnT)); ctx.stroke();
      drawMarker(x0, fn.eval(x0), '#ffffff', 4.5);
      drawMarker(xTest, fxT, '#f3f2ee', 5.5);
      drawPin(xTest, fxT, 14, -18, 'x ' + xTest.toFixed(2), '#e63329');
      if (res.xiStatus === 'ok') {
        drawMarker(res.xi, fn.eval(res.xi), '#5cd6a8', 6, t);
        drawPin(res.xi, fn.eval(res.xi), -82, 22, 'ξ* ' + res.xi.toFixed(3), '#5cd6a8');
      }
    }

    // 右下角无边框 log10|Rk| 衰减柱状谱
    var orders = 13;
    var bx0 = dim.width - Math.min(260, dim.width * 0.26) - 28;
    var bwArea = Math.min(260, dim.width * 0.26);
    var by0 = dim.height - 170;
    var bh = 80;
    var mapY = function (val) {
      var c = Math.max(-16, Math.min(2, val));
      return by0 + ((2 - c) / 18) * bh;
    };

    ctx.fillStyle = 'rgba(243, 242, 238, 0.52)';
    ctx.font = 'bold 13px Consolas, monospace';
    ctx.fillText(custom && !Number.isFinite(res.lagrangeBound) ? 'log₁₀|Rₖ|' : 'log₁₀|Rₖ|  vs  Lagrange', bx0, by0 - 8);

    var slot = bwArea / orders;
    var barW = Math.max(6, slot * 0.48);
    var baseY = mapY(-16);
    var boundPts = [];

    for (var k = 0; k < orders; k++) {
      var r = M.analyzeRemainder(s.fn, s.x0, k, s.x);
      var aLog = (r.valid && r.actualError !== 0) ? Math.log10(Math.max(1e-16, Math.abs(r.actualError))) : -16;
      var bLog = (r.valid && r.lagrangeBound > 0) ? Math.log10(Math.max(1e-16, r.lagrangeBound)) : -16;
      var cx = bx0 + (k + 0.5) * slot;
      var syA = mapY(aLog);
      ctx.fillStyle = k === s.n ? '#d9b650' : 'rgba(230, 51, 41, 0.72)';
      ctx.fillRect(cx - barW / 2, syA, barW, baseY - syA);
      boundPts.push([cx, r.valid && Number.isFinite(r.lagrangeBound) ? mapY(bLog) : NaN]);
    }

    ctx.strokeStyle = '#d9b650';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    boundPts.forEach(function (pt, idx) {
      if (!Number.isFinite(pt[1])) return;
      if (idx === 0 || !Number.isFinite(boundPts[idx - 1][1])) ctx.moveTo(pt[0], pt[1]);
      else ctx.lineTo(pt[0], pt[1]);
    });
    ctx.stroke();
  }

  function renderView3(t) {
    drawOpenGrid();
    var s = state.l3;
    var nInt = Math.round(s.spN.val);
    var pVal = s.spParam.val;
    var radius = Infinity;
    var xCenter = 0;
    var poles = [];
    var fEval, pEval;

    if (s.caseId === 'cauchy') {
      xCenter = s.cauchyShifted ? 0.8 : 0;
      radius = s.cauchyShifted ? 0.8 : 0;
      poles = [{ re: 0, im: 0, label: 'z=0' }];
      fEval = M.cauchyEval;
      pEval = function (x) { return s.cauchyShifted ? M.evalCauchyShifted(0.8, nInt, x) : 0; };
    } else if (s.caseId === 'runge') {
      radius = 1 / Math.sqrt(pVal);
      poles = [{ re: 0, im: radius, label: '+i/√a' }, { re: 0, im: -radius, label: '-i/√a' }];
      fEval = function (x) { return M.rungeEval(x, pVal); };
      pEval = function (x) { return M.rungeTaylor(x, pVal, nInt); };
    } else if (s.caseId === 'boundary_ln') {
      radius = 1;
      poles = [{ re: -1, im: 0, label: 'z=-1' }];
      fEval = M.FUNCTIONS.ln1px.eval;
      pEval = function (x) { return M.lnBoundarySum(x, nInt); };
    } else {
      radius = pVal;
      poles = [{ re: 0, im: pVal, label: '+iε' }, { re: 0, im: -pVal, label: '-iε' }];
      fEval = function (x) { return M.smoothAbsEval(x, pVal); };
      pEval = function (x) { return M.smoothAbsTaylor(x, pVal, nInt); };
    }

    drawConvergenceBand(xCenter, radius);
    if (s.caseId === 'boundary_ln') drawAsymptote(-1, 'x=-1');
    drawCurve(fEval, '#f3f2ee', 2.2, false);
    drawCurve(pEval, '#e63329', 2.5, false);

    // 右侧开放虚空浮现复平面收敛圆盘（无分割线框）
    var orbCx = dim.width * 0.75;
    var orbCy = dim.height * 0.52;
    var orbScale = Math.min(dim.width, dim.height) * 0.14;
    var rPx = Math.max(0, radius * orbScale);

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(orbCx - orbScale * 2.1, orbCy); ctx.lineTo(orbCx + orbScale * 2.1, orbCy);
    ctx.moveTo(orbCx, orbCy - orbScale * 2.1); ctx.lineTo(orbCx, orbCy + orbScale * 2.1);
    ctx.stroke();

    ctx.fillStyle = 'rgba(243, 242, 238, 0.56)';
    ctx.font = 'bold 13px Consolas, monospace';
    ctx.fillText('ℂ  |z - z₀| < R', orbCx - orbScale * 1.9, orbCy - orbScale * 1.95);

    var centerPxX = orbCx + xCenter * orbScale;
    if (radius > 0 && Number.isFinite(radius)) {
      var waveFrac = (t * 0.45) % 1;
      ctx.strokeStyle = 'rgba(157, 140, 245, ' + (0.45 * (1 - waveFrac)).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(centerPxX, orbCy, rPx * waveFrac, 0, Math.PI * 2); ctx.stroke();

      ctx.fillStyle = 'rgba(92, 214, 168, 0.08)';
      ctx.strokeStyle = '#5cd6a8';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(centerPxX, orbCy, rPx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#d9b650';
      for (var i = 0; i < 18; i++) {
        var ang = (i / 18) * Math.PI * 2 + t * 0.42;
        ctx.beginPath();
        ctx.arc(centerPxX + rPx * Math.cos(ang), orbCy + rPx * Math.sin(ang), (i % 3 === 0) ? 2 : 1.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 投影连线：从实轴收敛边界连向复圆盘直径
      ctx.setLineDash([2, 6]);
      ctx.strokeStyle = 'rgba(92, 214, 168, 0.24)';
      ctx.beginPath();
      ctx.moveTo(sx(xCenter - radius), sy(0)); ctx.lineTo(centerPxX - rPx, orbCy);
      ctx.moveTo(sx(xCenter + radius), sy(0)); ctx.lineTo(centerPxX + rPx, orbCy);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    poles.forEach(function (pt, idx) {
      var px = orbCx + pt.re * orbScale;
      var py = orbCy - pt.im * orbScale;
      var d = 5 + Math.sin(t * 4);
      ctx.strokeStyle = '#9d8cf5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px - d, py - d); ctx.lineTo(px + d, py + d);
      ctx.moveTo(px + d, py - d); ctx.lineTo(px - d, py + d);
      ctx.stroke();
      ctx.fillStyle = '#9d8cf5';
      ctx.fillText(pt.label, px + 10, py + (idx === 0 ? -4 : 10));
    });
    ctx.restore();
  }

  function drawInstrumentCard(x, y, w, h, title, accent) {
    ctx.save();
    ctx.fillStyle = 'rgba(6, 6, 9, 0.88)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.stroke();
    ctx.font = 'bold 12px Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = accent || 'rgba(243, 242, 238, 0.5)';
    ctx.fillText(title, x + 12, y + 20);
    ctx.restore();
  }

  function clampView2Radius(fn, x0) {
    var rad = fn.radius ? fn.radius(x0) : Infinity;
    if (!Number.isFinite(rad)) return;
    var cap = Math.max(0.1, Math.min(2.5, rad * 0.85));
    if (state.l2.r <= cap) return;
    state.l2.r = Number(cap.toFixed(2));
    var el = $('l2-r');
    if (el) { el.value = state.l2.r; syncSliderTrack(el); $('l2-r-val').textContent = state.l2.r.toFixed(2); }
  }

  function renderView4(t, dt) {
    var s = state.l4;
    if (s.mode === 'limit') {
      drawOpenGrid();
      var ev = M.evalLimitCase(s.limitCase, s.limN, s.limX);
      drawCurve(ev.caseInfo.evalExact, '#f3f2ee', 2.2, false);
      drawCurve(function (x) {
        if (Math.abs(x) < 1e-4) return NaN;
        return ev.caseInfo.evalTruncated(x, s.limN).ratio;
      }, '#e63329', 2.3, true);
      drawMarker(0, ev.exactLimit, '#5cd6a8', 6, t);
      drawPin(0, ev.exactLimit, 14, -18, 'lim=' + M.formatNum(ev.exactLimit, 4), '#5cd6a8');
      drawMarker(s.limX, ev.exactAtX, '#d9b650', 5);

      // 真极限水平渐近虚线，填满空屏并给出参照
      var v4 = curView();
      ctx.save();
      ctx.setLineDash([7, 6]);
      ctx.strokeStyle = 'rgba(92, 214, 168, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sx(v4.xMin), sy(ev.exactLimit));
      ctx.lineTo(sx(v4.xMax), sy(ev.exactLimit));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = 'bold 13px Consolas, monospace';
      ctx.fillStyle = 'rgba(92, 214, 168, 0.85)';
      ctx.fillText('y = ' + M.formatNum(ev.exactLimit, 4) + '（真极限）', sx(v4.xMin) + 14, sy(ev.exactLimit) - 12);
      ctx.restore();

      // 右侧独立仪表卡：阶数阶梯柱
      var crit = ev.caseInfo.criticalOrder;
      var cardX = dim.width * 0.56, cardY = dim.height * 0.155;
      var cardW = dim.width * 0.40, cardH = dim.height * 0.44;
      drawInstrumentCard(cardX, cardY, cardW, cardH, 'k 阶多项式离极限还差多少（越高越近）· 要 ' + crit + ' 阶才够', '#d9b650');
      var ox = cardX + 26;
      var oy = cardY + cardH - 34;
      var slot = Math.min(46, (cardW - 52) / 6);
      var maxBarH = Math.max(60, cardH * 0.74 - 34);
      ctx.font = 'bold 13px Consolas, monospace';
      for (var k = 1; k <= 6; k++) {
        var bx = ox + (k - 1) * slot;
        // 该阶截断比值 g_k(x) 与真极限 L 的距离：越接近极限柱子越高
        var tr = ev.caseInfo.evalTruncated(ev.testX, k);
        var dist = Math.abs(tr.ratio - ev.exactAtX);
        var score = 1;
        if (isFinite(dist) && dist > 0) {
          score = 1 - (Math.log10(dist) + 6) / 9;
        } else if (!isFinite(dist)) {
          score = 0;
        }
        score = Math.max(0, Math.min(1, score));
        var bh = 16 + score * maxBarH;
        var by = oy - bh;
        var active = k <= s.limN;
        var isCrit = k === crit;
        ctx.fillStyle = active ? (s.limN >= crit ? 'rgba(92,214,168,0.28)' : 'rgba(230,51,41,0.32)') : 'rgba(255,255,255,0.05)';
        ctx.strokeStyle = isCrit ? '#d9b650' : (active ? (s.limN >= crit ? '#5cd6a8' : '#e63329') : 'rgba(255,255,255,0.16)');
        ctx.lineWidth = isCrit ? 2 : 1;
        ctx.fillRect(bx, by, slot - 8, bh);
        ctx.strokeRect(bx, by, slot - 8, bh);
        ctx.fillStyle = isCrit ? '#d9b650' : 'rgba(243,242,238,0.75)';
        ctx.fillText('x^' + k, bx + 2, oy + 20);
      }
    } else if (s.mode === 'pendulum') {
      drawOpenGrid();
      var pCardX = dim.width * 0.50, pCardY = dim.height * 0.105;
      var pCardW = dim.width * 0.46, pCardH = dim.height * 0.615;
      var cmp = M.pendulumCompare(s.theta);
      drawCurve(function () { return s.tolPct; }, 'rgba(217,182,80,0.48)', 1.2, true);
      drawCurve(function (deg) { return deg < 0.2 ? 0 : M.pendulumCompare(deg).sinRelErr1 * 100; }, '#e63329', 2.3, false);
      drawCurve(function (deg) { return deg < 0.2 ? 0 : M.pendulumCompare(deg).periodRelErr0 * 100; }, '#d9b650', 2.0, false);
      drawCurve(function (deg) { return deg < 0.2 ? 0 : M.pendulumCompare(deg).sinRelErr3 * 100; }, '#5cd6a8', 2.0, false);
      drawInstrumentCard(pCardX, pCardY, pCardW, pCardH, 'RK4 双摆：EXACT vs LIN', 'rgba(243,242,238,0.55)');
      drawMarker(s.theta, cmp.sinRelErr1 * 100, '#e63329', 5.5);
      drawPin(s.theta, cmp.sinRelErr1 * 100, 12, -16, (cmp.sinRelErr1 * 100).toFixed(2) + '%', '#e63329');

      // 开放式全屏悬垂 RK4 双摆
      var pend = s.pend;
      var subSteps = 3;
      var subDt = Math.min(0.03, dt) / subSteps;
      for (var step = 0; step < subSteps; step++) {
        var nextE = M.rk4PendulumStep(pend.thExact, pend.wExact, subDt, 9.8, false);
        var nextL = M.rk4PendulumStep(pend.thLin, pend.wLin, subDt, 9.8, true);
        pend.thExact = nextE.theta; pend.wExact = nextE.omega;
        pend.thLin = nextL.theta; pend.wLin = nextL.omega;
        pend.t += subDt;
      }

      var exactDeg = pend.thExact * 180 / Math.PI;
      var linDeg = pend.thLin * 180 / Math.PI;
      var driftDeg = Math.abs(exactDeg - linDeg);
      $('l4-f1-exact').textContent = 'EXACT ' + exactDeg.toFixed(1) + '°';
      $('l4-f1-lin').textContent = 'LIN ' + linDeg.toFixed(1) + '°';
      $('l4-f1-drift').textContent = 'Δ ' + driftDeg.toFixed(1) + '°';

      var pivX = pCardX + pCardW * 0.5;
      var pivY = pCardY + pCardH * 0.18;
      var rodLen = Math.min(pCardW * 0.40, pCardH * 0.72);
      var exX = pivX + rodLen * Math.sin(pend.thExact);
      var exY = pivY + rodLen * Math.cos(pend.thExact);
      var liX = pivX + rodLen * Math.sin(pend.thLin);
      var liY = pivY + rodLen * Math.cos(pend.thLin);

      pend.trailExact.push([exX, exY]);
      pend.trailLin.push([liX, liY]);
      if (pend.trailExact.length > 44) pend.trailExact.shift();
      if (pend.trailLin.length > 44) pend.trailLin.shift();

      function drawTrail(trail, color) {
        if (trail.length < 2) return;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(trail[0][0], trail[0][1]);
        for (var i = 1; i < trail.length; i++) ctx.lineTo(trail[i][0], trail[i][1]);
        ctx.stroke();
        ctx.restore();
      }

      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.beginPath(); ctx.arc(pivX, pivY, rodLen, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();
      drawTrail(pend.trailLin, 'rgba(230, 51, 41, 0.35)');
      drawTrail(pend.trailExact, 'rgba(243, 242, 238, 0.36)');

      ctx.strokeStyle = 'rgba(230, 51, 41, 0.78)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(pivX, pivY); ctx.lineTo(liX, liY); ctx.stroke();
      ctx.fillStyle = '#e63329';
      ctx.beginPath(); ctx.arc(liX, liY, 10, 0, Math.PI * 2); ctx.fill();

      ctx.strokeStyle = 'rgba(243, 242, 238, 0.88)'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(pivX, pivY); ctx.lineTo(exX, exY); ctx.stroke();
      ctx.fillStyle = '#f3f2ee';
      ctx.beginPath(); ctx.arc(exX, exY, 11, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#d9b650';
      ctx.beginPath(); ctx.arc(pivX, pivY, 4.5, 0, Math.PI * 2); ctx.fill();
    } else {
      drawOpenGrid();
      drawCurve(function (x) { return Math.sin(x); }, '#f3f2ee', 2.0, false);
      drawCurve(function (x) { return M.naiveSinTaylor(x, s.cpuN).approx; }, '#e63329', 1.8, true);
      drawCurve(function (x) { return M.reducedSinTaylor(x, s.cpuN).approx; }, '#5cd6a8', 2.2, false);
      drawMarker(s.cpuX, Math.sin(s.cpuX), '#d9b650', 5.5, t);

      // 开放式悬浮 π/2 折叠圆环（独立仪表卡）
      var red = M.reducedSinTaylor(s.cpuX, s.cpuN);
      var cCardX = dim.width * 0.56, cCardY = dim.height * 0.10;
      var cCardW = dim.width * 0.40, cCardH = dim.height * 0.52;
      drawInstrumentCard(cCardX, cCardY, cCardW, cCardH, 'π/2 折叠：x → r ∈ [-π/4, π/4]', '#5cd6a8');
      var cx = cCardX + cCardW * 0.52;
      var cy = cCardY + cCardH * 0.52;
      var rad = Math.min(cCardW, cCardH) * 0.30;

      ctx.save();
      ctx.fillStyle = 'rgba(92, 214, 168, 0.12)';
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, rad, -Math.PI / 4, Math.PI / 4); ctx.closePath(); ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();

      var ox = cx + rad * Math.cos(s.cpuX);
      var oy = cy - rad * Math.sin(s.cpuX);
      var rx = cx + rad * Math.cos(red.reducedX);
      var ry = cy - rad * Math.sin(red.reducedX);

      ctx.strokeStyle = 'rgba(230, 51, 41, 0.65)'; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ox, oy); ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = '#5cd6a8'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(rx, ry); ctx.stroke();

      ctx.fillStyle = '#e63329'; ctx.beginPath(); ctx.arc(ox, oy, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5cd6a8'; ctx.beginPath(); ctx.arc(rx, ry, 6.5, 0, Math.PI * 2); ctx.fill();

      ctx.font = 'bold 14px Consolas, monospace';
      for (var qIdx = 0; qIdx < 4; qIdx++) {
        ctx.fillStyle = red.quadrant === qIdx ? '#d9b650' : 'rgba(243,242,238,0.32)';
        ctx.fillText('Q' + (qIdx + 1), cx - 54 + qIdx * 30, cy + rad + 26);
      }
      ctx.fillStyle = '#d9b650';
      ctx.fillText('q=' + red.q + ' · r=' + red.reducedX.toFixed(4), cx - rad, cy - rad - 14);
      ctx.restore();
    }
  }

  // ==================== DOM 状态更新 ====================
  function updateView1DOM() {
    var s = state.l1;
    var fn = M.FUNCTIONS[s.fn];
    var custom = s.fn === 'custom';
    $('l1-n-val').textContent = s.n;
    $('l1-x0-val').textContent = s.x0.toFixed(2);
    $('l1-x-val').textContent = s.x.toFixed(2);
    if (state.activeView === 1) {
      $('stage-formula').innerHTML = 'P<sub>n</sub>(x) = ∑<sub>k=0</sub><sup>n</sup> <span class="frac"><span class="num">f<sup>(k)</sup>(x<sub>0</sub>)</span><span class="den">k!</span></span>(x - x<sub>0</sub>)<sup>k</sup>';
      if (custom) appendCustomFormula(fn);
      else $('stage-formula').insertAdjacentHTML('beforeend', '<span class="formula-sep">·</span>' + fn.generalFormulaHTML);
      $('l1-poly-formula').innerHTML = M.formatPolyHTML(s.fn, s.x0, s.n);
    }

    var fx = fn.eval(s.x);
    var pn = M.evalTaylor(s.fn, s.x0, s.n, s.x);
    var err = Number.isFinite(fx) ? Math.abs(fx - pn) : NaN;
    var rad = custom ? NaN : fn.radius(s.x0);
    var fxStr = custom && !Number.isFinite(fx) ? '—' : fmtVal(fx, 5);
    var pnStr = custom && !Number.isFinite(pn) ? '—' : fmtVal(pn, 5);
    var errStr = custom && !Number.isFinite(err) ? '—' : fmtVal(err, 5);
    $('l1-fx').textContent = fxStr;
    $('l1-pn').textContent = pnStr;
    $('l1-err').textContent = errStr;
    $('l1-fx').classList.toggle('wide', fxStr.length > 6);
    $('l1-pn').classList.toggle('wide', pnStr.length > 6);
    $('l1-err').classList.toggle('wide', errStr.length > 6);
    $('l1-radius').textContent = custom ? '未计算' : Number.isFinite(rad) ? rad.toFixed(3) : '+∞';
    var note = '';
    if (custom && !Number.isFinite(pn)) note = '当前展开点或阶数无法计算';
    else if (custom && !Number.isFinite(fx)) note = '当前测试点的函数值无法计算';
    $('l1-custom-note').textContent = note;
  }

  function appendCustomFormula(fn) {
    var formula = document.createElement('span');
    formula.className = 'custom-formula-label';
    formula.textContent = 'f(x) = ' + fn.source;
    $('stage-formula').appendChild(formula);
  }

  function formatUpperBound(value) {
    if (value === 0) return '0';
    var printed = value.toExponential(4);
    if (Number(printed) >= value) return printed;
    var parts = printed.split('e');
    var next = Number(parts[0].replace('.', '')) + 1;
    return (next / 10000).toString() + 'e' + parts[1];
  }

  window.__labState = state;

  function updateView2DOM() {
    var s = state.l2;
    var custom = s.fn === 'custom';
    // The custom envelope and polynomial must use the same center and order.
    if (custom) {
      s.spX0.snap(s.x0);
      s.spN.snap(s.n);
      s.spX.snap(s.x);
    }
    $('l2-n-val').textContent = s.n;
    $('l2-x0-val').textContent = s.x0.toFixed(2);
    $('l2-x-val').textContent = s.x.toFixed(2);
    $('l2-r-val').textContent = s.r.toFixed(2);
    if (state.activeView === 2) {
      $('stage-formula').innerHTML = 'f(x) = P<sub>n</sub>(x) + R<sub>n</sub>(x)<span class="formula-sep">·</span>|R<sub>n</sub>(x)| ≤ <span class="frac"><span class="num">M<sub>n+1</sub></span><span class="den">(n+1)!</span></span>|x - x<sub>0</sub>|<sup>n+1</sup>';
      if (custom) {
        appendCustomFormula(M.FUNCTIONS.custom);
        $('live-formula').innerHTML = 'R<sub>n</sub>(x) = f(x) − P<sub>n</sub>(x) &nbsp;|&nbsp; ' + M.formatPolyHTML('custom', s.x0, s.n);
      } else $('live-formula').innerHTML = 'Rₙ(x) = o((x-x₀)ⁿ) &nbsp;|&nbsp; <span class="frac"><span class="num">f<sup>(n+1)</sup>(ξ)</span><span class="den">(n+1)!</span></span>(x-x₀)<sup>n+1</sup>';
    }

    var res = M.analyzeRemainder(s.fn, s.x0, s.n, s.x);
    var prevRes = s.n > 0 ? M.analyzeRemainder(s.fn, s.x0, s.n - 1, s.x) : null;
    var xiBanner = $('l2-xi-note');

    if (!res.valid) {
      $('l2-stack-prev').textContent = '-';
      $('l2-stack-cur').textContent = '-';
      $('l2-stack-bound').textContent = 'OUT';
      $('l2-peano-ratio').textContent = '-';
      $('l2-xi').textContent = '-';
      $('l2-bound-compare').textContent = res.reason;
      $('l2-peano-bar').style.width = '100%';
      xiBanner.className = 'bare-status err';
      xiBanner.textContent = res.reason;
    } else if (custom) {
      var certified = Number.isFinite(res.lagrangeBound);
      $('l2-stack-prev').textContent = 'P' + s.n + ' ≈ ' + fmtVal(res.pn, 5);
      $('l2-stack-cur').textContent = 'R' + s.n + ' ≈ ' + fmtVal(res.actualError, 5);
      $('l2-stack-bound').textContent = certified ? '|Rₙ| ≤ ' + formatUpperBound(res.lagrangeBound) : '上界未验证';
      $('l2-peano-ratio').textContent = Number.isFinite(res.peanoRatio) ? fmtVal(res.peanoRatio, 5) : '—';
      $('l2-peano-bar').style.width = Number.isFinite(res.peanoRatio) ? Math.min(100, res.peanoRatio * 90) + '%' : '0%';
      $('l2-xi').textContent = '—';
      xiBanner.className = 'bare-status';
      xiBanner.textContent = s.x === s.x0 ? 'x = x₀ · Rₙ = 0' : '自定义函数未求 ξ*';
      $('l2-bound-compare').textContent = certified ? '区间导数上界' : '当前区间无法验证导数界';
    } else {
      $('l2-stack-prev').textContent = prevRes && prevRes.valid
        ? ('R' + (s.n - 1) + ' ' + fmtVal(Math.abs(prevRes.actualError), 4))
        : 'n=0';
      $('l2-stack-cur').textContent = 'R' + s.n + ' ' + fmtVal(Math.abs(res.actualError), 5);
      $('l2-stack-bound').textContent = '≤ ' + fmtVal(res.lagrangeBound, 4);
      $('l2-peano-ratio').textContent = fmtVal(res.peanoRatio, 5);
      $('l2-peano-bar').style.width = Math.max(2, Math.min(100, res.peanoRatio * 90)).toFixed(1) + '%';

      $('l2-bound-compare').textContent = (s.fn === 'sin' || s.fn === 'cos')
        ? '按实测算 ' + fmtVal(res.lagrangeBound, 4) + ' · 按教材 M=1 算 ' + fmtVal(res.textbookBound, 4)
        : 'sup|f⁽ⁿ⁺¹⁾| = ' + fmtVal(res.M, 4);

      if (res.xiStatus === 'ok') {
        $('l2-xi').textContent = res.xi.toFixed(4);
        xiBanner.className = 'bare-status ok';
        xiBanner.textContent = 'ξ* = ' + res.xi.toFixed(4) + ' · 代回去差 ' + res.xiResidual.toExponential(2);
      } else if (res.xiStatus === 'at_center') {
        $('l2-xi').textContent = s.x0.toFixed(2);
        xiBanner.className = 'bare-status ok';
        xiBanner.textContent = 'x = x₀ · Rₙ = 0';
      } else {
        $('l2-xi').textContent = '<1e-13';
        xiBanner.className = 'bare-status';
        xiBanner.textContent = '|Rₙ| < 10⁻¹³ · 下溢截断';
      }
    }

    var budget = M.minOrderForTol(s.fn, s.x0, Math.abs(s.x - s.x0), s.tol, 40, s.x);
    var bOut = $('l2-budget-out');
    if (!budget.valid) {
      bOut.className = 'bare-status err';
      bOut.textContent = '灰带盖不住这里，最少要几阶算不出 · ' + budget.reason;
    } else if (budget.nMin === null) {
      bOut.className = 'bare-status err';
      bOut.textContent = custom ? '当前上界未能验证 n ≤ ' + budget.maxTested : budget.maxTested + ' 阶都不够（还差 ' + fmtVal(budget.bound, 2) + '）';
    } else {
      bOut.className = 'bare-status accent';
      bOut.textContent = custom ? 'n = ' + budget.nMin + ' 时已验证误差 ≤ ' + s.tol.toExponential(0) : '要 ' + budget.nMin + ' 阶才够（误差 < ' + s.tol.toExponential(0) + '）';
    }
  }

  function configureView3Controls() {
    var s = state.l3;
    var paramWrap = $('l3-extra-ctrl');
    var shiftWrap = $('l3-cauchy-toggle-wrap');
    var lnTable = $('l3-ln-table-wrap');
    var nSlider = $('l3-n');

    paramWrap.style.display = 'none';
    shiftWrap.style.display = 'none';
    lnTable.style.display = 'none';

    if (s.caseId === 'cauchy') {
      shiftWrap.style.display = 'inline';
      nSlider.max = 10;
      if (s.n > 10) s.n = 6;
      state.views[3] = { xMin: -2.2, xMax: 4.4, yMin: -0.6, yMax: 1.6 };
    } else if (s.caseId === 'runge') {
      paramWrap.style.display = 'inline-flex';
      $('l3-param').min = 0.25; $('l3-param').max = 4; $('l3-param').step = 0.05;
      if (s.param < 0.25) s.param = 1.0;
      $('l3-param').value = s.param;
      nSlider.max = 30;
      if (s.n > 30) s.n = 12;
      state.views[3] = { xMin: -2.0, xMax: 4.2, yMin: -1.4, yMax: 1.8 };
    } else if (s.caseId === 'boundary_ln') {
      nSlider.max = 60;
      lnTable.style.display = 'block';
      state.views[3] = { xMin: -1.8, xMax: 4.4, yMin: -3.0, yMax: 2.0 };
    } else {
      paramWrap.style.display = 'inline-flex';
      $('l3-param').min = 0.1; $('l3-param').max = 1.5; $('l3-param').step = 0.05;
      if (s.param > 1.5) s.param = 0.6;
      $('l3-param').value = s.param;
      nSlider.max = 30;
      if (s.n > 30) s.n = 12;
      state.views[3] = { xMin: -1.8, xMax: 4.2, yMin: -0.5, yMax: 2.2 };
    }
    nSlider.value = s.n;
    s.spN.snap(s.n);
    s.spParam.snap(s.param);
    syncSliderTrack(nSlider);
    syncSliderTrack($('l3-param'));
  }

  function updateView3DOM() {
    var s = state.l3;
    $('l3-n-val').textContent = s.n;
    var fHTML = '';
    if (s.caseId === 'cauchy') {
      $('l3-cauchy-shift').textContent = s.cauchyShifted ? 'x₀ = 0.8' : 'x₀ = 0';
      $('l3-radius').textContent = s.cauchyShifted ? '0.800' : '0 (Pₙ≡0)';
      $('l3-cause').textContent = 'z=0';
      fHTML = s.cauchyShifted ? 'e<sup>-1/x²</sup> · x₀=0.8' : 'f(x)=e<sup>-1/x²</sup>　平坦函数 · f<sup>(k)</sup>(0)≡0';
      $('l3-case-summary').className = s.cauchyShifted ? 'bare-status ok' : 'bare-status err';
      $('l3-case-summary').textContent = s.cauchyShifted ? 'x₀=0.8 就能展开了 · R=0.8' : '平坦函数：处处可导，却展不开';
    } else if (s.caseId === 'runge') {
      var a = s.param;
      var rad = 1 / Math.sqrt(a);
      $('l3-param-label').textContent = 'a';
      $('l3-param-val').textContent = a.toFixed(2);
      $('l3-radius').textContent = rad.toFixed(3);
      $('l3-cause').textContent = '±i/√a';
      fHTML = '<span class="frac"><span class="num">1</span><span class="den">1+' + a.toFixed(2) + 'x²</span></span> · |x| &lt; ' + rad.toFixed(3);
      $('l3-case-summary').className = 'bare-status err';
      $('l3-case-summary').textContent = '虚轴上的极点卡住了范围';
    } else if (s.caseId === 'boundary_ln') {
      $('l3-radius').textContent = '1 · (-1, 1]';
      $('l3-cause').textContent = 'z=-1';
      fHTML = 'ln(1+x) = x - x²/2 + x³/3 - …';
      $('l3-case-summary').className = 'bare-status ok';
      $('l3-case-summary').textContent = 'x=1 收敛 · x=-1 发散';
      var rows = M.lnBoundaryTracker(s.n);
      $('l3-ln-tbody').innerHTML = rows.map(function (r) {
        return '<tr><td>' + r.x.toFixed(2) + '</td><td>' + fmtVal(r.approx, 4) + '</td><td>' + fmtVal(r.exact, 4) + '</td><td>' + r.status + '</td></tr>';
      }).join('');
    } else {
      var eps = s.param;
      $('l3-param-label').textContent = 'ε';
      $('l3-param-val').textContent = eps.toFixed(2);
      $('l3-radius').textContent = eps.toFixed(2);
      $('l3-cause').textContent = '±iε';
      fHTML = '√(x² + ε²) · R=ε';
      $('l3-case-summary').className = 'bare-status';
      $('l3-case-summary').textContent = 'ε→0 时逼近 |x|，范围缩到 0';
    }
    if (state.activeView === 3) {
      $('stage-formula').innerHTML = 'R = lim<sub>k→∞</sub> <span class="frac"><span class="num">|c<sub>k</sub>|</span><span class="den">|c<sub>k+1</sub>|</span></span> = dist(z<sub>0</sub>, 奇点)';
      $('live-formula').innerHTML = fHTML;
    }
  }

  function resetPendulumSim() {
    var rad = (state.l4.theta * Math.PI) / 180;
    state.l4.pend = {
      t: 0, thExact: rad, wExact: 0, thLin: rad, wLin: 0,
      trailExact: [], trailLin: []
    };
  }

  function configureView4Mode() {
    var m = state.l4.mode;
    $('l4-ctrl-limit').style.display = m === 'limit' ? 'inline-flex' : 'none';
    $('l4-ctrl-pendulum').style.display = m === 'pendulum' ? 'inline-flex' : 'none';
    $('l4-ctrl-cpu').style.display = m === 'cpu' ? 'inline-flex' : 'none';

    $('tele-4-limit').style.display = m === 'limit' ? 'block' : 'none';
    $('tele-4-pend').style.display = m === 'pendulum' ? 'block' : 'none';
    $('tele-4-cpu').style.display = m === 'cpu' ? 'block' : 'none';

    if (m === 'limit') {
      state.views[4] = { xMin: -0.55, xMax: 0.95, yMin: -0.45, yMax: 1.25 };
    } else if (m === 'pendulum') {
      state.views[4] = { xMin: -10, xMax: 175, yMin: -2.0, yMax: 20 };
      resetPendulumSim();
    } else {
      state.views[4] = { xMin: 0, xMax: 145, yMin: -2.4, yMax: 2.4 };
    }
  }

  function updateView4DOM() {
    var s = state.l4;
    var sHTML = '';
    var fHTML = '';
    if (s.mode === 'limit') {
      $('l4-lim-n-val').textContent = s.limN;
      $('l4-lim-x-val').textContent = s.limX.toFixed(2);
      var ev = M.evalLimitCase(s.limitCase, s.limN, s.limX);
      sHTML = 'f(x) = ∑ c<sub>k</sub>x<sup>k</sup> + o(x<sup>n</sup>)<span class="formula-sep">·</span>上下同阶，主项不归零';
      fHTML = ev.caseInfo.exprHTML + ' = <strong>' + ev.caseInfo.limitText + '</strong>';
      var st = $('l4-lim-status');
      st.className = ev.sufficient ? 'bare-status ok' : 'bare-status err';
      st.textContent = (ev.sufficient ? '够用了 · g_k=' : '阶数不够 · g_k=') + fmtVal(ev.truncRatio, 4);
    } else if (s.mode === 'pendulum') {
      $('l4-theta-val').textContent = s.theta + '°';
      $('l4-tol-pct-val').textContent = s.tolPct.toFixed(1) + '%';
      var cmp = M.pendulumCompare(s.theta);
      $('l4-sin1-err').textContent = (cmp.sinRelErr1 * 100).toFixed(3) + '%';
      $('l4-sin3-err').textContent = (cmp.sinRelErr3 * 100).toFixed(4) + '%';
      $('l4-period-exact').textContent = cmp.periodExact.toFixed(5);
      $('l4-period0-err').textContent = (cmp.periodRelErr0 * 100).toFixed(3) + '%';
      $('l4-safe-angles').textContent = '误差 ≤' + s.tolPct.toFixed(1) + '% 时，θ 不超过 ' + M.findSafeAngleDeg('sin1', s.tolPct).toFixed(1) + '°';
      sHTML = 'θ̈ + <span class="frac"><span class="num">g</span><span class="den">L</span></span>sin θ = 0<span class="formula-sep">·</span>sin θ = θ - <span class="frac"><span class="num">θ<sup>3</sup></span><span class="den">6</span></span> + <span class="frac"><span class="num">θ<sup>5</sup></span><span class="den">120</span></span> - …';
      fHTML = 'sinθ ≈ θ - θ³/6 &nbsp;|&nbsp; T/T₀ = 1/AGM(1, cos(θ/2))';
    } else {
      $('l4-cpu-x-val').textContent = s.cpuX.toFixed(1);
      $('l4-cpu-n-val').textContent = s.cpuN;
      var naive = M.naiveSinTaylor(s.cpuX, s.cpuN);
      var red = M.reducedSinTaylor(s.cpuX, s.cpuN);
      $('l4-naive-err').textContent = fmtVal(naive.error, 4);
      $('l4-naive-max').textContent = fmtVal(naive.maxTermMagnitude, 2);
      $('l4-red-err').textContent = red.error.toExponential(2);
      $('l4-red-r').textContent = red.reducedX.toFixed(4);
      $('l4-cpu-note').textContent = 'max|term|=' + fmtVal(naive.maxTermMagnitude, 2);
      sHTML = 'x = q·<span class="frac"><span class="num">π</span><span class="den">2</span></span> + r, &nbsp;|r| ≤ <span class="frac"><span class="num">π</span><span class="den">4</span></span><span class="formula-sep">·</span>sin(x) = ±sin/cos(r)';
      fHTML = 'r = x - q·π/2 ∈ [-π/4, π/4]';
    }
    if (state.activeView === 4) {
      $('stage-formula').innerHTML = sHTML;
      $('live-formula').innerHTML = fHTML;
    }
  }

  function resetActiveView() {
    if (state.activeView === 1) state.views[1] = Object.assign({}, M.FUNCTIONS[state.l1.fn].defaultView);
    else if (state.activeView === 2) state.views[2] = Object.assign({}, M.FUNCTIONS[state.l2.fn].defaultView);
    else if (state.activeView === 3) configureView3Controls();
    else if (state.activeView === 4) configureView4Mode();
  }

  function switchView(idx) {
    if (state.l1.playing && idx !== 1) toggleView1Play();
    coverEntry = null;
    state.activeView = idx;

    document.querySelectorAll('.nav-tab').forEach(function (b) {
      b.classList.toggle('active', Number(b.getAttribute('data-view')) === idx);
    });
    var overlay = $('cover-overlay');
    overlay.classList.remove('entering');
    overlay.classList.toggle('hidden', idx !== 0);
    overlay.inert = idx !== 0;
    $('l1-poly-details').hidden = idx !== 1;
    $('live-formula').hidden = idx === 1;
    for (var i = 1; i <= 4; i++) {
      $('tele-' + i).classList.toggle('active', idx === i);
      $('ctrl-' + i).classList.toggle('active', idx === i);
    }
    syncCustomForm();

    if (idx === 0) {
      $('stage-formula').innerHTML = '';
      $('live-formula').innerHTML = '';
    } else if (idx === 1) updateView1DOM();
    else if (idx === 2) updateView2DOM();
    else if (idx === 3) updateView3DOM();
    else if (idx === 4) updateView4DOM();

    $('notes-content').innerHTML = NOTES_BY_VIEW[idx] || '';
  }

  function toggleNotes(forceState) {
    state.notesOpen = (forceState === undefined) ? !state.notesOpen : forceState;
    $('notes-overlay').classList.toggle('open', state.notesOpen);
    $('btn-notes').classList.toggle('active', state.notesOpen);
  }

  function toggleView1Play() {
    var s = state.l1;
    var btn = $('l1-play');
    if (s.playing) {
      clearInterval(s.timer);
      s.playing = false;
      btn.textContent = '播放';
      return;
    }
    s.playing = true;
    btn.textContent = '暂停';
    s.timer = setInterval(function () {
      s.n = (s.n + 1) % 31;
      s.spN.target = s.n;
      var el = $('l1-n'); el.value = s.n; syncSliderTrack(el);
      updateView1DOM();
    }, 600);
  }

  // ==================== 60fps 主循环 ====================
  var lastTs = 0;
  function tick(ts) {
    var dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    var t = ts / 1000;

    syncCanvasSize();
    ctx.setTransform(dim.dpr, 0, 0, dim.dpr, 0, 0);
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, dim.width, dim.height);

    var entryProgress = 0;
    if (coverEntry) {
      if (coverEntry.start === null) coverEntry.start = ts;
      entryProgress = Math.min(1, (ts - coverEntry.start) / 1040);
      if (entryProgress >= 1 || reducedMotion.matches) enterApproximation();
    }

    if (state.activeView === 0) {
      state.l0.spX0.step(dt);
      var coverTime = reducedMotion.matches ? 0 : t;
      if (coverEntry) {
        var zoom = entryProgress * entryProgress * (3 - 2 * entryProgress);
        var blend = Math.min(1, entryProgress * 2.5);
        ctx.save();
        ctx.globalAlpha = 1 - blend;
        ctx.translate(dim.width * 0.6, dim.height * 0.58);
        ctx.scale(1 + zoom, 1 + zoom);
        ctx.translate(-dim.width * 0.6, -dim.height * 0.58);
        renderOriginalCover(coverTime);
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = blend;
        renderView0(coverTime, zoom, entryProgress);
        ctx.restore();
      } else renderOriginalCover(coverTime);
    } else if (state.activeView === 1) {
      state.l1.spN.step(dt);
      state.l1.spX0.step(dt);
      state.l1.spX.step(dt);
      renderView1(t);
    } else if (state.activeView === 2) {
      state.l2.spN.step(dt);
      state.l2.spX0.step(dt);
      state.l2.spX.step(dt);
      renderView2(t);
    } else if (state.activeView === 3) {
      state.l3.spN.step(dt);
      state.l3.spParam.step(dt);
      renderView3(t);
    } else if (state.activeView === 4) {
      renderView4(t, dt);
    }

    requestAnimationFrame(tick);
  }

  // ==================== 事件绑定 ====================
  document.querySelectorAll('[data-view]').forEach(function (el) {
    el.addEventListener('click', function () {
      switchView(Number(el.getAttribute('data-view')));
    });
  });
  $('btn-start-lab').addEventListener('click', startCoverEntry);
  $('btn-notes').addEventListener('click', function () { toggleNotes(); });
  $('btn-close-notes').addEventListener('click', function () { toggleNotes(false); });
  $('btn-reset-view').addEventListener('click', resetActiveView);
  $('btn-big-screen').addEventListener('click', function () {
    var on = document.body.classList.toggle('big-screen');
    document.documentElement.classList.toggle('big-screen', on);
    state.uiScale = on ? 1.16 : 1;
    this.classList.toggle('active', on);
    this.title = on ? '大屏字号：开（再按 F 关闭）' : '大屏字号：关（按 F 打开）';
  });

  var customFormOpen = { 1: false, 2: false };
  function syncCustomForm() {
    var view = state.activeView;
    $('custom-form').hidden = !customFormOpen[view];
    $('l1-custom-toggle').setAttribute('aria-expanded', view === 1 && customFormOpen[1]);
    $('l2-custom-toggle').setAttribute('aria-expanded', view === 2 && customFormOpen[2]);
  }

  function selectFunction(view, key) {
    var s = state['l' + view];
    var fn = M.FUNCTIONS[key];
    var x0El = $('l' + view + '-x0');
    var custom = key === 'custom';
    document.querySelectorAll('#l' + view + '-fn-pills .pill').forEach(function (button) {
      button.classList.toggle('active', button.getAttribute('data-fn') === key);
    });
    var min = view === 2 ? Math.max(-2.5, fn.x0Min) : fn.x0Min;
    var max = view === 2 ? Math.min(2.5, fn.x0Max) : fn.x0Max;
    var center = fn.defaultX0;
    if (custom) {
      var current = Math.min(max, Math.max(min, s.x0));
      center = [current, 0, 1, -1, 2, -2].find(function (x) {
        return Number.isFinite(fn.eval(x)) && Number.isFinite(fn.coeff(1, x));
      });
      if (center === undefined) center = current;
    }
    if (!custom || s.fn !== key) state.views[view] = Object.assign({}, fn.defaultView);
    s.fn = key;
    s.x0 = center;
    if (custom) s.spX0.snap(center);
    else s.spX0.target = center;
    x0El.min = min;
    x0El.max = max;
    x0El.value = center;
    syncSliderTrack(x0El);
    if (view === 1) updateView1DOM();
    else {
      clampView2Radius(fn, center);
      updateView2DOM();
    }
  }

  [1, 2].forEach(function (view) {
    document.querySelectorAll('#l' + view + '-fn-pills .pill').forEach(function (button) {
      button.addEventListener('click', function () {
        var key = button.getAttribute('data-fn');
        if (key !== 'custom') {
          customFormOpen[view] = false;
          syncCustomForm();
          selectFunction(view, key);
          return;
        }
        customFormOpen[view] = !customFormOpen[view];
        syncCustomForm();
        if (customFormOpen[view]) {
          if (M.FUNCTIONS.custom && state['l' + view].fn !== 'custom') selectFunction(view, key);
          $('custom-expression').focus();
        }
      });
    });
  });

  $('custom-form').addEventListener('submit', function (event) {
    event.preventDefault();
    var input = $('custom-expression');
    var error = $('custom-error');
    try {
      M.setCustomFunction(input.value);
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
      input.setAttribute('aria-invalid', 'true');
      return;
    }
    error.hidden = true;
    input.removeAttribute('aria-invalid');
    selectFunction(1, 'custom');
    selectFunction(2, 'custom');
  });
  $('custom-expression').addEventListener('input', function () {
    $('custom-error').hidden = true;
    this.removeAttribute('aria-invalid');
  });

  // 01
  $('l1-n').addEventListener('input', function (e) { state.l1.n = Number(e.target.value); state.l1.spN.target = state.l1.n; syncSliderTrack(e.target); updateView1DOM(); });
  $('l1-x0').addEventListener('input', function (e) { state.l1.x0 = Number(e.target.value); state.l1.spX0.target = state.l1.x0; syncSliderTrack(e.target); updateView1DOM(); });
  $('l1-x').addEventListener('input', function (e) { state.l1.x = Number(e.target.value); state.l1.spX.target = state.l1.x; syncSliderTrack(e.target); updateView1DOM(); });
  $('l1-play').addEventListener('click', toggleView1Play);
  $('l1-ghosts').addEventListener('click', function () { state.l1.showGhosts = !state.l1.showGhosts; this.classList.toggle('active', state.l1.showGhosts); });
  $('l1-particles').addEventListener('click', function () { state.l1.showParticles = !state.l1.showParticles; this.classList.toggle('active', state.l1.showParticles); });
  $('l1-maclaurin').addEventListener('click', function () {
    state.l1.x0 = 0; state.l1.spX0.target = 0;
    var el = $('l1-x0'); el.value = 0; syncSliderTrack(el);
    updateView1DOM();
  });

  // 02
  $('l2-n').addEventListener('input', function (e) { state.l2.n = Number(e.target.value); state.l2.spN.target = state.l2.n; syncSliderTrack(e.target); updateView2DOM(); });
  $('l2-x0').addEventListener('input', function (e) {
    state.l2.x0 = Number(e.target.value); state.l2.spX0.target = state.l2.x0;
    syncSliderTrack(e.target); clampView2Radius(M.FUNCTIONS[state.l2.fn], state.l2.x0);
    updateView2DOM();
  });
  $('l2-x').addEventListener('input', function (e) { state.l2.x = Number(e.target.value); state.l2.spX.target = state.l2.x; syncSliderTrack(e.target); updateView2DOM(); });
  $('l2-r').addEventListener('input', function (e) { state.l2.r = Number(e.target.value); syncSliderTrack(e.target); updateView2DOM(); });
  $('l2-tol').addEventListener('change', function (e) { state.l2.tol = Number(e.target.value); updateView2DOM(); });

  // 03
  document.querySelectorAll('#l3-case-pills .pill').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#l3-case-pills .pill').forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      state.l3.caseId = btn.getAttribute('data-case');
      configureView3Controls();
      updateView3DOM();
    });
  });
  $('l3-n').addEventListener('input', function (e) { state.l3.n = Number(e.target.value); state.l3.spN.target = state.l3.n; syncSliderTrack(e.target); updateView3DOM(); });
  $('l3-param').addEventListener('input', function (e) { state.l3.param = Number(e.target.value); state.l3.spParam.target = state.l3.param; syncSliderTrack(e.target); updateView3DOM(); });
  $('l3-cauchy-shift').addEventListener('click', function () { state.l3.cauchyShifted = !state.l3.cauchyShifted; updateView3DOM(); });

  // 04
  document.querySelectorAll('#l4-mode-pills .pill').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#l4-mode-pills .pill').forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      state.l4.mode = btn.getAttribute('data-mode');
      configureView4Mode();
      updateView4DOM();
    });
  });
  $('l4-limit-case').addEventListener('change', function (e) { state.l4.limitCase = e.target.value; updateView4DOM(); });
  $('l4-lim-n').addEventListener('input', function (e) { state.l4.limN = Number(e.target.value); syncSliderTrack(e.target); updateView4DOM(); });
  $('l4-lim-x').addEventListener('input', function (e) { state.l4.limX = Number(e.target.value); syncSliderTrack(e.target); updateView4DOM(); });
  $('l4-theta').addEventListener('input', function (e) { state.l4.theta = Number(e.target.value); syncSliderTrack(e.target); resetPendulumSim(); updateView4DOM(); });
  $('l4-tol-pct').addEventListener('input', function (e) { state.l4.tolPct = Number(e.target.value); syncSliderTrack(e.target); updateView4DOM(); });
  $('l4-pend-reset').addEventListener('click', resetPendulumSim);
  $('l4-cpu-x').addEventListener('input', function (e) { state.l4.cpuX = Number(e.target.value); syncSliderTrack(e.target); updateView4DOM(); });
  $('l4-cpu-n').addEventListener('input', function (e) { state.l4.cpuN = Number(e.target.value); syncSliderTrack(e.target); updateView4DOM(); });

  // 快捷键
  window.addEventListener('keydown', function (e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'SUMMARY' || e.target.id === 'l1-poly-formula')) return;
    if (e.key >= '0' && e.key <= '4') switchView(Number(e.key));
    else if (e.key === 'n' || e.key === 'N') toggleNotes();
    else if (e.key === 'Escape') toggleNotes(false);
    else if (e.key === 'f' || e.key === 'F') $('btn-big-screen').click();
    else if (e.key === 'r' || e.key === 'R') resetActiveView();
    else if (e.code === 'Space' && state.activeView === 1) {
      e.preventDefault();
      toggleView1Play();
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      var delta = e.key === 'ArrowRight' ? 1 : -1;
      if (state.activeView === 1) {
        state.l1.n = Math.max(0, Math.min(30, state.l1.n + delta));
        state.l1.spN.target = state.l1.n;
        var el1 = $('l1-n'); el1.value = state.l1.n; syncSliderTrack(el1);
        updateView1DOM();
      } else if (state.activeView === 2) {
        state.l2.n = Math.max(0, Math.min(12, state.l2.n + delta));
        state.l2.spN.target = state.l2.n;
        var el2 = $('l2-n'); el2.value = state.l2.n; syncSliderTrack(el2);
        updateView2DOM();
      } else if (state.activeView === 3) {
        var el3 = $('l3-n');
        state.l3.n = Math.max(0, Math.min(Number(el3.max), state.l3.n + delta));
        state.l3.spN.target = state.l3.n;
        el3.value = state.l3.n; syncSliderTrack(el3);
        updateView3DOM();
      }
    }
  });

  document.querySelectorAll('input[type="range"]').forEach(syncSliderTrack);
  configureView3Controls();
  configureView4Mode();
  updateView1DOM();
  updateView2DOM();
  updateView3DOM();
  updateView4DOM();
  switchView(0);
  requestAnimationFrame(tick);

  window.TaylorApp = { switchView: switchView, state: state };
})();
