/**
 * math.js — 泰勒公式与函数逼近核心数学引擎（零外部依赖，支持浏览器与 Node.js）
 */
(function (root) {
  'use strict';

  var expressions = typeof module !== 'undefined' && module.exports
    ? require('./custom.js') : root.TaylorExpressions;

  var FACT_CACHE = [1, 1];
  function factorial(n) {
    if (n < 0) return NaN;
    while (FACT_CACHE.length <= n) {
      var k = FACT_CACHE.length;
      FACT_CACHE.push(FACT_CACHE[k - 1] * k);
    }
    return FACT_CACHE[n];
  }

  function clampPhaseZero(v) {
    return Math.abs(v) < 1e-14 ? 0 : v;
  }

  function sinPhase(x, k) {
    var m = ((k % 4) + 4) % 4;
    var v;
    if (m === 0) v = Math.sin(x);
    else if (m === 1) v = Math.cos(x);
    else if (m === 2) v = -Math.sin(x);
    else v = -Math.cos(x);
    return clampPhaseZero(v);
  }

  function cosPhase(x, k) {
    var m = ((k % 4) + 4) % 4;
    var v;
    if (m === 0) v = Math.cos(x);
    else if (m === 1) v = -Math.sin(x);
    else if (m === 2) v = -Math.cos(x);
    else v = Math.sin(x);
    return clampPhaseZero(v);
  }

  var FUNCTIONS = {
    sin: {
      key: 'sin',
      label: 'sin(x)',
      formulaHTML: 'sin(x)',
      generalFormulaHTML: 'sin(x) = ∑<sub>k=0</sub><sup>∞</sup> <span class="frac"><span class="num">(-1)<sup>k</sup> x<sup>2k+1</sup></span><span class="den">(2k+1)!</span></span>',
      domainText: '(-∞, +∞)',
      x0Min: -4,
      x0Max: 4,
      defaultX0: 0,
      defaultView: { xMin: -6.5, xMax: 6.5, yMin: -2.4, yMax: 2.4 },
      eval: function (x) { return Math.sin(x); },
      inDomain: function (x) { return Number.isFinite(x); },
      crossesSingularity: function () { return false; },
      radius: function () { return Infinity; },
      nthDeriv: function (k, x) { return sinPhase(x, k); },
      coeff: function (k, x0) { return sinPhase(x0, k) / factorial(k); },
      lab2Supported: true
    },
    cos: {
      key: 'cos',
      label: 'cos(x)',
      formulaHTML: 'cos(x)',
      generalFormulaHTML: 'cos(x) = ∑<sub>k=0</sub><sup>∞</sup> <span class="frac"><span class="num">(-1)<sup>k</sup> x<sup>2k</sup></span><span class="den">(2k)!</span></span>',
      domainText: '(-∞, +∞)',
      x0Min: -4,
      x0Max: 4,
      defaultX0: 0,
      defaultView: { xMin: -6.5, xMax: 6.5, yMin: -2.4, yMax: 2.4 },
      eval: function (x) { return Math.cos(x); },
      inDomain: function (x) { return Number.isFinite(x); },
      crossesSingularity: function () { return false; },
      radius: function () { return Infinity; },
      nthDeriv: function (k, x) { return cosPhase(x, k); },
      coeff: function (k, x0) { return cosPhase(x0, k) / factorial(k); },
      lab2Supported: true
    },
    exp: {
      key: 'exp',
      label: 'eˣ',
      formulaHTML: 'e<sup>x</sup>',
      generalFormulaHTML: 'e<sup>x</sup> = ∑<sub>k=0</sub><sup>∞</sup> <span class="frac"><span class="num">x<sup>k</sup></span><span class="den">k!</span></span>',
      domainText: '(-∞, +∞)',
      x0Min: -2.5,
      x0Max: 2.5,
      defaultX0: 0,
      defaultView: { xMin: -4.5, xMax: 4.5, yMin: -1.5, yMax: 8.5 },
      eval: function (x) { return Math.exp(x); },
      inDomain: function (x) { return Number.isFinite(x); },
      crossesSingularity: function () { return false; },
      radius: function () { return Infinity; },
      nthDeriv: function (k, x) { return Math.exp(x); },
      coeff: function (k, x0) { return Math.exp(x0) / factorial(k); },
      lab2Supported: true
    },
    ln1px: {
      key: 'ln1px',
      label: 'ln(1+x)',
      formulaHTML: 'ln(1+x)',
      generalFormulaHTML: 'ln(1+x) = ∑<sub>k=1</sub><sup>∞</sup> <span class="frac"><span class="num">(-1)<sup>k-1</sup> x<sup>k</sup></span><span class="den">k</span></span> &nbsp;(-1 &lt; x ≤ 1)',
      domainText: '(-1, +∞)',
      x0Min: -0.85,
      x0Max: 3.0,
      defaultX0: 0,
      asymptotes: [-1],
      defaultView: { xMin: -1.8, xMax: 4.2, yMin: -3.0, yMax: 2.5 },
      eval: function (x) { return x > -1 ? Math.log(1 + x) : NaN; },
      inDomain: function (x) { return Number.isFinite(x) && x > -1; },
      crossesSingularity: function (a, b) { return Math.min(a, b) <= -1; },
      radius: function (x0) { return 1 + x0; },
      nthDeriv: function (k, x) {
        if (x <= -1) return NaN;
        if (k === 0) return Math.log(1 + x);
        var sign = (k % 2 === 1) ? 1 : -1;
        return sign * factorial(k - 1) / Math.pow(1 + x, k);
      },
      coeff: function (k, x0) {
        if (x0 <= -1) return NaN;
        if (k === 0) return Math.log(1 + x0);
        var sign = (k % 2 === 1) ? 1 : -1;
        return sign / (k * Math.pow(1 + x0, k));
      },
      lab2Supported: true
    },
    inv1mx: {
      key: 'inv1mx',
      label: '1/(1-x)',
      formulaHTML: '<span class="frac"><span class="num">1</span><span class="den">1-x</span></span>',
      generalFormulaHTML: '<span class="frac"><span class="num">1</span><span class="den">1-x</span></span> = ∑<sub>k=0</sub><sup>∞</sup> x<sup>k</sup> &nbsp;(|x| &lt; 1)',
      domainText: 'x ≠ 1',
      x0Min: -2.0,
      x0Max: 0.75,
      defaultX0: 0,
      asymptotes: [1],
      defaultView: { xMin: -2.5, xMax: 2.5, yMin: -4.0, yMax: 6.0 },
      eval: function (x) { return Math.abs(1 - x) > 1e-9 ? 1 / (1 - x) : NaN; },
      inDomain: function (x) { return Number.isFinite(x) && Math.abs(1 - x) > 1e-9; },
      crossesSingularity: function (a, b) {
        var lo = Math.min(a, b);
        var hi = Math.max(a, b);
        return lo <= 1 && hi >= 1;
      },
      radius: function (x0) { return Math.abs(1 - x0); },
      nthDeriv: function (k, x) {
        if (Math.abs(1 - x) <= 1e-9) return NaN;
        return factorial(k) / Math.pow(1 - x, k + 1);
      },
      coeff: function (k, x0) {
        if (Math.abs(1 - x0) <= 1e-9) return NaN;
        return 1 / Math.pow(1 - x0, k + 1);
      },
      lab2Supported: true
    },
    arctan: {
      key: 'arctan',
      label: 'arctan(x)',
      formulaHTML: 'arctan(x)',
      generalFormulaHTML: 'arctan(x) = ∑<sub>k=0</sub><sup>∞</sup> <span class="frac"><span class="num">(-1)<sup>k</sup> x<sup>2k+1</sup></span><span class="den">2k+1</span></span> &nbsp;(|x| ≤ 1)',
      domainText: '(-∞, +∞)',
      x0Min: -2.5,
      x0Max: 2.5,
      defaultX0: 0,
      defaultView: { xMin: -3.5, xMax: 3.5, yMin: -2.2, yMax: 2.2 },
      eval: function (x) { return Math.atan(x); },
      inDomain: function (x) { return Number.isFinite(x); },
      crossesSingularity: function () { return false; },
      radius: function (x0) { return Math.sqrt(1 + x0 * x0); },
      nthDeriv: function (k, x) {
        if (k === 0) return Math.atan(x);
        if (Math.abs(x) < 1e-12) {
          if (k % 2 === 0) return 0;
          return ((k % 4 === 1) ? 1 : -1) * factorial(k - 1);
        }
        var theta = Math.atan2(1, x);
        var sinK = Math.sin(k * theta);
        if (Math.abs(sinK) < 1e-13) return 0;
        var rPow = Math.pow(1 + x * x, k / 2);
        var sign = (k % 2 === 1) ? 1 : -1;
        return sign * factorial(k - 1) * sinK / rPow;
      },
      coeff: function (k, x0) {
        if (k === 0) return Math.atan(x0);
        if (Math.abs(x0) < 1e-12) {
          if (k % 2 === 0) return 0;
          return ((k % 4 === 1) ? 1 : -1) / k;
        }
        var theta = Math.atan2(1, x0);
        var sinK = Math.sin(k * theta);
        if (Math.abs(sinK) < 1e-13) return 0;
        var rPow = Math.pow(1 + x0 * x0, k / 2);
        var sign = (k % 2 === 1) ? 1 : -1;
        return sign * sinK / (k * rPow);
      },
      lab2Supported: false
    }
  };

  function getFn(fnKey) {
    var fn = FUNCTIONS[fnKey];
    if (!fn) throw new Error('Unknown function: ' + fnKey);
    return fn;
  }

  function setCustomFunction(source) {
    var body = source.trim().replace(/^(?:f\s*\(\s*x\s*\)|y)\s*=\s*/i, '');
    var fn = expressions.compile(body);
    fn.source = body;
    fn.x0Min = -4;
    fn.x0Max = 4;
    fn.defaultView = Object.assign({}, FUNCTIONS.sin.defaultView);
    FUNCTIONS.custom = fn;
    _coeffCache = _coeffCache.filter(function (entry) { return entry.fnKey !== 'custom'; });
    return fn;
  }

  function taylorCoeffs(fnKey, x0, n) {
    var fn = getFn(fnKey);
    var coeffs = [];
    for (var k = 0; k <= n; k++) {
      coeffs.push(fn.coeff(k, x0));
    }
    return coeffs;
  }

  function evalTaylorFromCoeffs(coeffs, x0, x) {
    var d = x - x0;
    var acc = 0;
    for (var k = coeffs.length - 1; k >= 0; k--) {
      acc = acc * d + coeffs[k];
    }
    return acc;
  }

  var _coeffCache = [];

  function getCachedCoeffs(fnKey, x0, n) {
    for (var i = 0; i < _coeffCache.length; i++) {
      var entry = _coeffCache[i];
      if (entry.fnKey === fnKey && entry.x0 === x0 && entry.n === n) {
        return entry.coeffs;
      }
    }
    var coeffs = taylorCoeffs(fnKey, x0, n);
    if (_coeffCache.length >= 2) _coeffCache.shift();
    _coeffCache.push({ fnKey: fnKey, x0: x0, n: n, coeffs: coeffs });
    return coeffs;
  }

  function evalTaylor(fnKey, x0, n, x) {
    return evalTaylorFromCoeffs(getCachedCoeffs(fnKey, x0, n), x0, x);
  }

  // Smoothly interpolates between floor(nFloat) and ceil(nFloat) for 60fps morphing
  function evalTaylorContinuous(fnKey, x0, nFloat, x) {
    var clamped = Math.max(0, nFloat);
    var nLo = Math.floor(clamped);
    var nHi = Math.ceil(clamped);
    var yLo = evalTaylor(fnKey, x0, nLo, x);
    if (nLo === nHi) return yLo;
    var yHi = evalTaylor(fnKey, x0, nHi, x);
    return yLo + (yHi - yLo) * (clamped - nLo);
  }

  function evalTerms(fnKey, x0, n, x) {
    var coeffs = taylorCoeffs(fnKey, x0, n);
    var d = x - x0;
    var terms = [];
    var p = 1;
    for (var k = 0; k <= n; k++) {
      terms.push({ k: k, coeff: coeffs[k], value: coeffs[k] * p });
      p *= d;
    }
    return terms;
  }

  function formatNum(v, digits) {
    var d = (digits === undefined) ? 3 : digits;
    if (Math.abs(v) < 1e-12) return '0';
    var s = v.toFixed(d);
    return s.replace(/\.?0+$/, '');
  }

  function formatPolyHTML(fnKey, x0, n) {
    var coeffs = taylorCoeffs(fnKey, x0, n);
    if (fnKey === 'custom' && !coeffs.every(Number.isFinite)) {
      return '当前展开点无法计算泰勒多项式';
    }
    var isMaclaurin = Math.abs(x0) < 1e-9;
    var x0Str = formatNum(Math.abs(x0), 2);
    var shift = isMaclaurin ? 'x' : (x0 > 0 ? '(x - ' + x0Str + ')' : '(x + ' + x0Str + ')');
    var parts = [];
    for (var k = 0; k <= n; k++) {
      var c = coeffs[k];
      if (!Number.isFinite(c) || c === 0 || (fnKey !== 'custom' && Math.abs(c) < 1e-12 && Math.abs(c) * factorial(k) < 1e-12)) continue;
      var absC = Math.abs(c);
      var sign = parts.length === 0 ? (c < 0 ? '-' : '') : (c < 0 ? ' - ' : ' + ');
      var powPart = k === 0 ? '' : (k === 1 ? shift : shift + '<sup>' + k + '</sup>');
      var coeffStr;
      if (k > 0 && Math.abs(absC - 1) < 1e-10) {
        coeffStr = '';
      } else if (absC >= 1e-3 && absC < 1e4) {
        coeffStr = formatNum(absC, 4);
      } else {
        coeffStr = absC.toExponential(2);
      }
      parts.push(sign + coeffStr + powPart);
    }
    if (parts.length === 0) return 'P<sub>' + n + '</sub>(x) = 0';
    return 'P<sub>' + n + '</sub>(x) = ' + parts.join('');
  }

  function lagrangeSupDeriv(fnKey, order, a, b) {
    var fn = getFn(fnKey);
    var lo = Math.min(a, b);
    var hi = Math.max(a, b);
    if (fn.crossesSingularity(lo, hi)) return NaN;
    if (fnKey === 'exp') return Math.exp(hi);
    if (fnKey === 'ln1px') {
      if (order === 0) return Math.max(Math.abs(Math.log(1 + lo)), Math.abs(Math.log(1 + hi)));
      return factorial(order - 1) / Math.pow(1 + lo, order);
    }
    if (fnKey === 'inv1mx') {
      var minDist = Math.min(Math.abs(1 - lo), Math.abs(1 - hi));
      return factorial(order) / Math.pow(minDist, order + 1);
    }
    if (fnKey === 'sin' || fnKey === 'cos') {
      var isSinAbs = (fnKey === 'sin') ? (order % 2 === 0) : (order % 2 === 1);
      if (isSinAbs) {
        var mStart = Math.ceil((lo - Math.PI / 2) / Math.PI);
        var mEnd = Math.floor((hi - Math.PI / 2) / Math.PI);
        if (mStart <= mEnd) return 1;
        return Math.max(Math.abs(Math.sin(lo)), Math.abs(Math.sin(hi)));
      } else {
        var kStart = Math.ceil(lo / Math.PI);
        var kEnd = Math.floor(hi / Math.PI);
        if (kStart <= kEnd) return 1;
        return Math.max(Math.abs(Math.cos(lo)), Math.abs(Math.cos(hi)));
      }
    }
    return NaN;
  }

  function nthDeriv(fnKey, k, x) {
    return getFn(fnKey).nthDeriv(k, x);
  }

  function invertSinCosXi(fnKey, order, target, x0, x) {
    var fn = getFn(fnKey);
    var lo = Math.min(x0, x);
    var hi = Math.max(x0, x);
    var samples = 96;
    var step = (hi - lo) / samples;
    var prevT = lo;
    var prevVal = fn.nthDeriv(order, prevT) - target;
    if (Math.abs(prevVal) < 1e-13) return prevT;

    for (var i = 1; i <= samples; i++) {
      var curT = (i === samples) ? hi : (lo + i * step);
      var curVal = fn.nthDeriv(order, curT) - target;
      if (Math.abs(curVal) < 1e-13) return curT;
      if (prevVal * curVal < 0) {
        var a = prevT;
        var b = curT;
        var fa = prevVal;
        for (var it = 0; it < 64; it++) {
          var mid = 0.5 * (a + b);
          var fm = fn.nthDeriv(order, mid) - target;
          if (Math.abs(fm) < 1e-15 || (b - a) < 1e-14) return mid;
          if (fa * fm <= 0) {
            b = mid;
          } else {
            a = mid;
            fa = fm;
          }
        }
        return 0.5 * (a + b);
      }
      prevT = curT;
      prevVal = curVal;
    }
    return NaN;
  }

  function analyzeRemainder(fnKey, x0, n, x) {
    var fn = getFn(fnKey);
    if (fnKey === 'custom') return analyzeCustomRemainder(fn, x0, n, x);
    if (!fn.lab2Supported) {
      return { valid: false, xiStatus: 'unsupported', reason: '该模块仅支持 5 个封闭高阶导数函数' };
    }
    if (!fn.inDomain(x0) || !fn.inDomain(x) || fn.crossesSingularity(x0, x)) {
      return { valid: false, xiStatus: 'out_of_domain', reason: '测试点越过函数奇点或定义域边界' };
    }

    var fx = fn.eval(x);
    var pn = evalTaylor(fnKey, x0, n, x);
    var actualError = fx - pn;
    var dx = x - x0;
    var absDx = Math.abs(dx);
    var peanoRatio = absDx > 1e-12 ? Math.abs(actualError) / Math.pow(absDx, n) : 0;

    var order = n + 1;
    var factOrder = factorial(order);
    var M = lagrangeSupDeriv(fnKey, order, x0, x);
    var lagrangeBound = M * Math.pow(absDx, order) / factOrder;
    var textbookM = (fnKey === 'sin' || fnKey === 'cos') ? 1 : M;
    var textbookBound = textbookM * Math.pow(absDx, order) / factOrder;

    if (absDx < 1e-12) {
      return {
        valid: true, fx: fx, pn: pn, actualError: 0, peanoRatio: 0,
        M: M, lagrangeBound: 0, textbookBound: 0,
        xi: x0, xiStatus: 'at_center', xiResidual: 0
      };
    }

    if (Math.abs(actualError) < 1e-13) {
      return {
        valid: true, fx: fx, pn: pn, actualError: actualError, peanoRatio: peanoRatio,
        M: M, lagrangeBound: lagrangeBound, textbookBound: textbookBound,
        xi: NaN, xiStatus: 'underflow', xiResidual: NaN
      };
    }

    var dxPow = Math.pow(dx, order);
    var target = actualError * factOrder / dxPow;
    if (!Number.isFinite(target)) {
      return {
        valid: true, fx: fx, pn: pn, actualError: actualError, peanoRatio: peanoRatio,
        M: M, lagrangeBound: lagrangeBound, textbookBound: textbookBound,
        xi: NaN, xiStatus: 'underflow', xiResidual: NaN
      };
    }

    var xi = NaN;
    if (fnKey === 'exp') {
      if (target > 0) xi = Math.log(target);
    } else if (fnKey === 'ln1px') {
      var sign = (order % 2 === 1) ? 1 : -1;
      var ratio = (sign * factorial(order - 1)) / target;
      if (ratio > 0) xi = Math.pow(ratio, 1 / order) - 1;
    } else if (fnKey === 'inv1mx') {
      var s = (1 - x0) > 0 ? 1 : -1;
      var absRatio = factOrder / Math.abs(target);
      if (absRatio > 0 && target * Math.pow(s, order + 1) > 0) {
        xi = 1 - s * Math.pow(absRatio, 1 / (order + 1));
      }
    } else if (fnKey === 'sin' || fnKey === 'cos') {
      xi = invertSinCosXi(fnKey, order, target, x0, x);
    }

    var lo = Math.min(x0, x);
    var hi = Math.max(x0, x);
    if (!Number.isFinite(xi) || xi < lo - 1e-7 || xi > hi + 1e-7) {
      return {
        valid: true, fx: fx, pn: pn, actualError: actualError, peanoRatio: peanoRatio,
        M: M, lagrangeBound: lagrangeBound, textbookBound: textbookBound,
        xi: NaN, xiStatus: 'underflow', xiResidual: NaN
      };
    }

    xi = Math.max(lo, Math.min(hi, xi));
    var reconstructed = fn.nthDeriv(order, xi) * dxPow / factOrder;
    return {
      valid: true, fx: fx, pn: pn, actualError: actualError, peanoRatio: peanoRatio,
      M: M, lagrangeBound: lagrangeBound, textbookBound: textbookBound,
      xi: xi, xiStatus: 'ok', xiResidual: Math.abs(reconstructed - actualError)
    };
  }

  function scaleCustomBound(coefficient, distance, order) {
    if (coefficient === 0 || distance === 0) return 0;
    var bound = coefficient;
    for (var k = 0; k < order; k++) bound = expressions.upper(bound * distance);
    return Number.isFinite(bound) ? bound : NaN;
  }

  function analyzeCustomRemainder(fn, x0, n, x) {
    var fx = fn.eval(x);
    var pn = evalTaylor('custom', x0, n, x);
    if (!Number.isFinite(pn)) return { valid: false, reason: '当前展开点或阶数的系数无法计算' };
    if (!Number.isFinite(fx)) return { valid: false, reason: '当前测试点的函数值无法计算' };
    var dx = Math.abs(x - x0);
    var actualError = dx ? fx - pn : 0;
    if (!Number.isFinite(actualError)) return { valid: false, reason: '余项超出数值范围' };

    var bounds = fn.bounds(x0, x, Math.max(13, n + 1));
    var lagrangeBound = bounds ? scaleCustomBound(bounds[n + 1], expressions.upper(dx), n + 1) : NaN;
    return {
      valid: true, fx: fx, pn: pn, actualError: actualError,
      peanoRatio: dx ? Math.abs(actualError) / Math.pow(dx, n) : NaN,
      lagrangeBound: dx ? lagrangeBound : 0,
      boundCoefficient: bounds ? bounds[n + 1] : NaN,
      xiStatus: dx ? 'unavailable' : 'at_center'
    };
  }

  // xTarget 给出时按 [x₀, x] 单侧区间算（拉格朗日定理真正需要的区间），
  // 否则退回以 x₀ 为中心、半径 radius 的对称区间。
  function minOrderForTol(fnKey, x0, radius, tol, maxN, xTarget) {
    var limitN = (maxN === undefined) ? 25 : maxN;
    var fn = getFn(fnKey);
    var useTarget = (xTarget !== undefined && Number.isFinite(xTarget) && xTarget !== x0);
    var a = useTarget ? Math.min(x0, xTarget) : x0 - radius;
    var b = useTarget ? Math.max(x0, xTarget) : x0 + radius;
    var dx = useTarget ? Math.abs(xTarget - x0) : radius;
    if (fnKey === 'custom') {
      var bounds = useTarget ? fn.bounds(a, b, limitN + 1)
        : fn.bounds(expressions.lower(a), expressions.upper(b), limitN + 1);
      if (!bounds) return { valid: false, reason: '无法验证所选区间的导数界' };
      var customBound;
      for (var k = 0; k <= limitN; k++) {
        customBound = scaleCustomBound(bounds[k + 1], useTarget ? expressions.upper(dx) : dx, k + 1);
        if (customBound <= tol) return { valid: true, nMin: k, bound: customBound };
      }
      return { valid: true, nMin: null, maxTested: limitN, bound: customBound };
    }
    if (!fn.lab2Supported) return { valid: false, reason: '暂不支持该函数' };
    if (!fn.inDomain(a) || !fn.inDomain(b) || fn.crossesSingularity(a, b)) {
      return { valid: false, reason: '区间 [' + a.toFixed(2) + ', ' + b.toFixed(2) + '] 越过奇点或定义域边界' };
    }
    for (var n = 0; n <= limitN; n++) {
      var M = lagrangeSupDeriv(fnKey, n + 1, a, b);
      var bound = M * Math.pow(dx, n + 1) / factorial(n + 1);
      if (bound < tol) return { valid: true, nMin: n, bound: bound, interval: [a, b] };
    }
    var lastM = lagrangeSupDeriv(fnKey, limitN + 1, a, b);
    return {
      valid: true, nMin: null, maxTested: limitN, interval: [a, b],
      bound: lastM * Math.pow(dx, limitN + 1) / factorial(limitN + 1)
    };
  }

  // ==================== Ch 3: 收敛域与四大病态反例 ====================
  function cauchyEval(x) {
    if (x === 0) return 0;
    return Math.exp(-1 / (x * x));
  }

  function cauchyShiftedCoeffs(x0, n) {
    if (Math.abs(x0) < 1e-6) {
      var zeros = [];
      for (var z = 0; z <= n; z++) zeros.push(0);
      return zeros;
    }
    var derivs = [cauchyEval(x0)];
    var x03 = x0 * x0 * x0;
    if (n >= 1) derivs.push((2 * derivs[0]) / x03);
    for (var k = 1; k < n; k++) {
      var term = (2 - 3 * k * x0 * x0) * derivs[k];
      if (k - 1 >= 0) term -= 3 * k * (k - 1) * x0 * derivs[k - 1];
      if (k - 2 >= 0) term -= k * (k - 1) * (k - 2) * derivs[k - 2];
      derivs.push(term / x03);
    }
    var coeffs = [];
    for (var j = 0; j <= n; j++) coeffs.push(derivs[j] / factorial(j));
    return coeffs;
  }

  function evalCauchyShifted(x0, n, x) {
    return evalTaylorFromCoeffs(cauchyShiftedCoeffs(x0, n), x0, x);
  }

  function rungeEval(x, a) {
    return 1 / (1 + a * x * x);
  }

  function rungeTaylor(x, a, n) {
    var maxK = Math.floor(n / 2);
    var u = -a * x * x;
    var sum = 0;
    var term = 1;
    for (var k = 0; k <= maxK; k++) {
      sum += term;
      term *= u;
    }
    return sum;
  }

  function lnBoundarySum(x, n) {
    var sum = 0;
    var xPow = x;
    for (var k = 1; k <= n; k++) {
      var sign = (k % 2 === 1) ? 1 : -1;
      sum += sign * xPow / k;
      xPow *= x;
    }
    return sum;
  }

  function lnBoundaryTracker(n) {
    var pts = [-1.0, -0.5, 0.9, 1.0, 1.05];
    return pts.map(function (x) {
      var approx = lnBoundarySum(x, n);
      var exact = (x > -1) ? Math.log(1 + x) : NaN;
      return {
        x: x, approx: approx, exact: exact,
        error: Number.isFinite(exact) ? Math.abs(approx - exact) : Infinity,
        status: x === -1 ? '左端点发散 (-∞)' : (x === 1 ? '右端点收敛 (ln 2)' : (Math.abs(x) < 1 ? '区间内绝对收敛' : '越界发散'))
      };
    });
  }

  function smoothAbsEval(x, eps) {
    return Math.sqrt(x * x + eps * eps);
  }

  function smoothAbsTaylor(x, eps, n) {
    var maxK = Math.floor(n / 2);
    var u = (x * x) / (eps * eps);
    var sum = 1;
    var term = 1;
    for (var k = 1; k <= maxK; k++) {
      term *= ((1.5 - k) / k) * u;
      sum += term;
    }
    return eps * sum;
  }

  // ==================== Ch 4: 工程实战与未定式极限 ====================
  function agmPeriodRatio(thetaRad) {
    var c = Math.cos(thetaRad / 2);
    if (c <= 1e-12) return Infinity;
    var a = 1;
    var b = c;
    for (var i = 0; i < 12; i++) {
      var nextA = 0.5 * (a + b);
      var nextB = Math.sqrt(a * b);
      a = nextA;
      b = nextB;
      if (Math.abs(a - b) < 1e-15) break;
    }
    return 1 / a;
  }

  // 4th-order Runge-Kutta step for nonlinear (sin theta) or linearized (theta) pendulum
  function rk4PendulumStep(theta, omega, dt, gOverL, isLinear) {
    function acc(th) {
      return -gOverL * (isLinear ? th : Math.sin(th));
    }
    var k1t = omega;
    var k1w = acc(theta);
    var k2t = omega + 0.5 * dt * k1w;
    var k2w = acc(theta + 0.5 * dt * k1t);
    var k3t = omega + 0.5 * dt * k2w;
    var k3w = acc(theta + 0.5 * dt * k2t);
    var k4t = omega + dt * k3w;
    var k4w = acc(theta + dt * k3t);
    return {
      theta: theta + (dt / 6) * (k1t + 2 * k2t + 2 * k3t + k4t),
      omega: omega + (dt / 6) * (k1w + 2 * k2w + 2 * k3w + k4w)
    };
  }

  function pendulumCompare(thetaDeg) {
    var theta = thetaDeg * Math.PI / 180;
    var sinExact = Math.sin(theta);
    var sin1 = theta;
    var sin3 = theta - Math.pow(theta, 3) / 6;

    var periodExact = agmPeriodRatio(theta);
    var period0 = 1;
    var period2 = 1 + (theta * theta) / 16;
    var period4 = period2 + (11 * Math.pow(theta, 4)) / 3072;

    return {
      thetaDeg: thetaDeg,
      thetaRad: theta,
      sinExact: sinExact,
      sin1: sin1,
      sin3: sin3,
      sinRelErr1: theta > 1e-12 ? Math.abs(sin1 - sinExact) / Math.abs(sinExact) : 0,
      sinRelErr3: theta > 1e-12 ? Math.abs(sin3 - sinExact) / Math.abs(sinExact) : 0,
      periodExact: periodExact,
      period0: period0,
      period2: period2,
      period4: period4,
      periodRelErr0: Math.abs(period0 - periodExact) / periodExact,
      periodRelErr2: Math.abs(period2 - periodExact) / periodExact,
      periodRelErr4: Math.abs(period4 - periodExact) / periodExact
    };
  }

  function findSafeAngleDeg(mode, relErrPct) {
    var tol = relErrPct / 100;
    var errAt = function (deg) {
      var c = pendulumCompare(deg);
      if (mode === 'sin1') return c.sinRelErr1;
      if (mode === 'sin3') return c.sinRelErr3;
      if (mode === 'period0') return c.periodRelErr0;
      return c.periodRelErr2;
    };
    var lo = 0;
    var hi = 179.9;
    if (errAt(hi) <= tol) return hi;
    for (var i = 0; i < 60; i++) {
      var mid = 0.5 * (lo + hi);
      if (errAt(mid) <= tol) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  function naiveSinTaylor(x, n) {
    var maxM = Math.floor((n - 1) / 2);
    var sum = 0;
    var term = x;
    var maxTerm = Math.abs(term);
    for (var m = 0; m <= maxM; m++) {
      if (m > 0) term *= -(x * x) / ((2 * m) * (2 * m + 1));
      if (Math.abs(term) > maxTerm) maxTerm = Math.abs(term);
      sum += term;
    }
    var exact = Math.sin(x);
    return { approx: sum, exact: exact, error: Math.abs(sum - exact), maxTermMagnitude: maxTerm };
  }

  function reducedSinTaylor(x, n) {
    var halfPi = Math.PI / 2;
    var q = Math.round(x / halfPi);
    var r = x - q * halfPi;
    var mod = ((q % 4) + 4) % 4;
    var sign = (mod === 0 || mod === 1) ? 1 : -1;
    var useCos = (mod === 1 || mod === 3);

    var sum = 0;
    var maxTerm = 0;
    if (!useCos) {
      var term = r;
      maxTerm = Math.abs(term);
      var maxM = Math.floor((n - 1) / 2);
      for (var m = 0; m <= maxM; m++) {
        if (m > 0) term *= -(r * r) / ((2 * m) * (2 * m + 1));
        if (Math.abs(term) > maxTerm) maxTerm = Math.abs(term);
        sum += term;
      }
    } else {
      var cTerm = 1;
      maxTerm = 1;
      var maxK = Math.floor(n / 2);
      for (var k = 0; k <= maxK; k++) {
        if (k > 0) cTerm *= -(r * r) / ((2 * k - 1) * (2 * k));
        if (Math.abs(cTerm) > maxTerm) maxTerm = Math.abs(cTerm);
        sum += cTerm;
      }
    }
    var approx = sign * sum;
    var exact = Math.sin(x);
    return {
      reducedX: r, quadrant: mod, useCos: useCos, q: q,
      approx: approx, exact: exact, error: Math.abs(approx - exact), maxTermMagnitude: maxTerm
    };
  }

  var LIMIT_CASES = {
    sinx_x3: {
      id: 'sinx_x3',
      title: '极限 1：sin(x) - x 阶数相消',
      exprHTML: 'lim<sub>x→0</sub> <span class="frac"><span class="num">sin x - x</span><span class="den">x<sup>3</sup></span></span>',
      criticalOrder: 3,
      limitValue: -1 / 6,
      limitText: '-1/6 ≈ -0.166667',
      evalExact: function (x) { return (Math.sin(x) - x) / (x * x * x); },
      evalTruncated: function (x, order) {
        var sinP = evalTaylor('sin', 0, order, x);
        var num = sinP - x;
        var den = x * x * x;
        return { num: num, den: den, ratio: den === 0 ? NaN : num / den };
      },
      stepsByOrder: function (order) {
        if (order < 3) {
          return {
            ok: false,
            numExpr: 'x + o(x<sup>' + order + '</sup>) - x = o(x<sup>' + order + '</sup>)',
            denExpr: 'x<sup>3</sup>',
            diagnosis: '分子展开阶数 < 3，主项被完全消去！仅剩 o(x^' + order + ') 无法与分母 x³ 匹配（典型“阶数不够”错误）。'
          };
        }
        return {
          ok: true,
          numExpr: '(x - <span class="frac"><span class="num">x<sup>3</sup></span><span class="den">6</span></span> + o(x<sup>' + order + '</sup>)) - x = -<span class="frac"><span class="num">1</span><span class="den">6</span></span>x<sup>3</sup> + o(x<sup>' + order + '</sup>)',
          denExpr: 'x<sup>3</sup>',
          diagnosis: '上下同阶主项匹配成功！消去 x³ 后直接读出系数比值 -1/6。'
        };
      }
    },
    ex_sinx: {
      id: 'ex_sinx',
      title: '极限 2：eˣ 与 sin x 混合相消',
      exprHTML: 'lim<sub>x→0</sub> <span class="frac"><span class="num">e<sup>x</sup> - 1 - x - x<sup>2</sup>/2</span><span class="den">x - sin x</span></span>',
      criticalOrder: 3,
      limitValue: 1,
      limitText: '1',
      evalExact: function (x) {
        return (Math.exp(x) - 1 - x - 0.5 * x * x) / (x - Math.sin(x));
      },
      evalTruncated: function (x, order) {
        var expP = evalTaylor('exp', 0, order, x);
        var sinP = evalTaylor('sin', 0, order, x);
        var num = expP - 1 - x - 0.5 * x * x;
        var den = x - sinP;
        return { num: num, den: den, ratio: Math.abs(den) < 1e-18 ? NaN : num / den };
      },
      stepsByOrder: function (order) {
        if (order < 3) {
          return {
            ok: false,
            numExpr: '(1 + x + x²/2 + o(x<sup>' + order + '</sup>)) - 1 - x - x²/2 = o(x<sup>' + order + '</sup>)',
            denExpr: 'x - (x + o(x<sup>' + order + '</sup>)) = o(x<sup>' + order + '</sup>)',
            diagnosis: '展开阶数 < 3，分子与分母均化为 o(x^' + order + ')/o(x^' + order + ')，若强行代 0 会得到虚假 0/0！'
          };
        }
        return {
          ok: true,
          numExpr: '<span class="frac"><span class="num">1</span><span class="den">6</span></span>x<sup>3</sup> + o(x<sup>' + order + '</sup>)',
          denExpr: '<span class="frac"><span class="num">1</span><span class="den">6</span></span>x<sup>3</sup> + o(x<sup>' + order + '</sup>)',
          diagnosis: '分子分母均需“上下同阶”至少展开到 3 阶，主项同为 (1/6)x³，极限必为 1。'
        };
      }
    },
    cos_exp: {
      id: 'cos_exp',
      title: '极限 3：cos(x) - e^(-x²/2) 4阶陷阱',
      exprHTML: 'lim<sub>x→0</sub> <span class="frac"><span class="num">cos x - e<sup>-x²/2</sup></span><span class="den">x<sup>4</sup></span></span>',
      criticalOrder: 4,
      limitValue: -1 / 12,
      limitText: '-1/12 ≈ -0.083333',
      evalExact: function (x) {
        return (Math.cos(x) - Math.exp(-0.5 * x * x)) / Math.pow(x, 4);
      },
      evalTruncated: function (x, order) {
        var cosP = evalTaylor('cos', 0, order, x);
        var u = -0.5 * x * x;
        var expP = evalTaylor('exp', 0, Math.floor(order / 2), u);
        var num = cosP - expP;
        var den = Math.pow(x, 4);
        return { num: num, den: den, ratio: den === 0 ? NaN : num / den };
      },
      stepsByOrder: function (order) {
        if (order < 4) {
          return {
            ok: false,
            numExpr: '(1 - x²/2 + o(x<sup>' + order + '</sup>)) - (1 - x²/2 + o(x<sup>' + order + '</sup>)) = o(x<sup>' + order + '</sup>)',
            denExpr: 'x<sup>4</sup>',
            diagnosis: '分母是 x⁴，若只展开到 2 阶或 3 阶，x²/2 项恰好抵消导致分子归零！用“等价无穷小 cos x - 1 ~ -x²/2”直接替换会错成 0！'
          };
        }
        return {
          ok: true,
          numExpr: '(<span class="frac"><span class="num">1</span><span class="den">24</span></span> - <span class="frac"><span class="num">1</span><span class="den">8</span></span>)x<sup>4</sup> + o(x<sup>' + order + '</sup>) = -<span class="frac"><span class="num">1</span><span class="den">12</span></span>x<sup>4</sup> + o(x<sup>' + order + '</sup>)',
          denExpr: 'x<sup>4</sup>',
          diagnosis: '必须展开至 4 阶（匹配分母 x⁴）：1/24 - 1/8 = -1/12，等价无穷小替换在此失效，唯有泰勒展开一目了然。'
        };
      }
    }
  };

  function evalLimitCase(caseId, expandOrder, testX) {
    var c = LIMIT_CASES[caseId];
    if (!c) throw new Error('Unknown limit case: ' + caseId);
    var x = (Math.abs(testX) < 1e-6) ? 0.05 : testX;
    var exactAtX = c.evalExact(x);
    var trunc = c.evalTruncated(x, expandOrder);
    var step = c.stepsByOrder(expandOrder);
    return {
      caseInfo: c, testX: x, expandOrder: expandOrder,
      exactAtX: exactAtX, truncNum: trunc.num, truncDen: trunc.den,
      truncRatio: trunc.ratio, exactLimit: c.limitValue,
      sufficient: expandOrder >= c.criticalOrder, step: step
    };
  }

  var TaylorMath = {
    factorial: factorial,
    FUNCTIONS: FUNCTIONS,
    setCustomFunction: setCustomFunction,
    scaleCustomBound: scaleCustomBound,
    taylorCoeffs: taylorCoeffs,
    evalTaylor: evalTaylor,
    evalTaylorContinuous: evalTaylorContinuous,
    evalTerms: evalTerms,
    formatNum: formatNum,
    formatPolyHTML: formatPolyHTML,
    nthDeriv: nthDeriv,
    lagrangeSupDeriv: lagrangeSupDeriv,
    analyzeRemainder: analyzeRemainder,
    minOrderForTol: minOrderForTol,
    cauchyEval: cauchyEval,
    cauchyShiftedCoeffs: cauchyShiftedCoeffs,
    evalCauchyShifted: evalCauchyShifted,
    rungeEval: rungeEval,
    rungeTaylor: rungeTaylor,
    lnBoundarySum: lnBoundarySum,
    lnBoundaryTracker: lnBoundaryTracker,
    smoothAbsEval: smoothAbsEval,
    smoothAbsTaylor: smoothAbsTaylor,
    agmPeriodRatio: agmPeriodRatio,
    rk4PendulumStep: rk4PendulumStep,
    pendulumCompare: pendulumCompare,
    findSafeAngleDeg: findSafeAngleDeg,
    naiveSinTaylor: naiveSinTaylor,
    reducedSinTaylor: reducedSinTaylor,
    LIMIT_CASES: LIMIT_CASES,
    evalLimitCase: evalLimitCase
  };

  root.TaylorMath = TaylorMath;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = TaylorMath;
  }
})(typeof window !== 'undefined' ? window : globalThis);
