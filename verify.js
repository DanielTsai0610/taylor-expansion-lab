/**
 * verify.js — 数学准确性、物理守恒、连续形变与离线完整性自动化自检
 */
'use strict';

var assert = require('assert');
var fs = require('fs');
var path = require('path');
var M = require('./math.js');

var passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log('PASS:', name);
}

// 1. 验证 6 个初等函数在 x0=0 与非零 x0 下的泰勒多项式值与导数一致性
check('Ch1: 6 functions Taylor value & derivative accuracy', function () {
  var tests = [
    { key: 'sin', x0: 0.7, x: 0.9, n: 10 },
    { key: 'cos', x0: -0.6, x: -0.35, n: 10 },
    { key: 'exp', x0: 0.5, x: 0.8, n: 12 },
    { key: 'ln1px', x0: 0.8, x: 1.05, n: 14 },
    { key: 'inv1mx', x0: -0.5, x: -0.2, n: 15 },
    { key: 'arctan', x0: 0.6, x: 0.85, n: 14 }
  ];
  tests.forEach(function (t) {
    var fn = M.FUNCTIONS[t.key];
    var exact = fn.eval(t.x);
    var approx = M.evalTaylor(t.key, t.x0, t.n, t.x);
    assert(Math.abs(exact - approx) < 1e-8, t.key + ' approx error too large');

    var c = M.taylorCoeffs(t.key, t.x0, 3);
    var h = 1e-4;
    var fd1 = (fn.eval(t.x0 + h) - fn.eval(t.x0 - h)) / (2 * h);
    var fd2 = (fn.eval(t.x0 + h) - 2 * fn.eval(t.x0) + fn.eval(t.x0 - h)) / (h * h);
    assert(Math.abs(c[1] - fd1) < 1e-6, t.key + ' c1 mismatch');
    assert(Math.abs(2 * c[2] - fd2) < 1e-5, t.key + ' c2 mismatch');
  });

  var expPoly30 = M.formatPolyHTML('exp', 0, 30);
  assert(expPoly30.indexOf('…') === -1 && expPoly30.indexOf('<sup>30</sup>') !== -1, 'exp n=30 must show full terms');

  var sinPoly30 = M.formatPolyHTML('sin', 0, 30);
  assert(sinPoly30.indexOf('…') === -1 && sinPoly30.indexOf('<sup>29</sup>') !== -1 && sinPoly30.indexOf('<sup>30</sup>') === -1, 'sin n=30 must show odd terms up to 29 without zero noise');

  var atanPoly30 = M.formatPolyHTML('arctan', 0, 30);
  assert(atanPoly30.indexOf('<sup>29</sup>') !== -1 && atanPoly30.indexOf('<sup>30</sup>') === -1, 'arctan n=30 must show odd terms up to 29 cleanly');

  assert(Math.abs(Math.sin(4.5) - M.evalTaylor('sin', 0, 30, 4.5)) < 1e-12, 'sin n=30 at x=4.5 should reach high accuracy');
});

// 2. 验证第2章拉格朗日余项上界、中值点反解与误差预算器
check('Ch2: Lagrange bounds, xi* inversion & tolerance budget', function () {
  var cases = [
    { key: 'sin', x0: 0, x: 1.1, n: 4 },
    { key: 'cos', x0: 0.4, x: 1.0, n: 3 },
    { key: 'exp', x0: 0, x: 0.9, n: 5 },
    { key: 'ln1px', x0: 0.5, x: 1.1, n: 4 },
    { key: 'inv1mx', x0: -0.4, x: 0.1, n: 4 }
  ];
  cases.forEach(function (c) {
    var r = M.analyzeRemainder(c.key, c.x0, c.n, c.x);
    assert(r.valid, c.key + ' should be valid');
    assert(Math.abs(r.actualError) <= r.lagrangeBound + 1e-13, c.key + ' actualError exceeds bound');
    assert.strictEqual(r.xiStatus, 'ok', c.key + ' xiStatus expected ok');
    assert(r.xi >= Math.min(c.x0, c.x) - 1e-9 && r.xi <= Math.max(c.x0, c.x) + 1e-9);
    assert(r.xiResidual < 1e-10);
  });

  var under = M.analyzeRemainder('exp', 0, 12, 0.05);
  assert.strictEqual(under.xiStatus, 'underflow');

  var b = M.minOrderForTol('sin', 0, 1.2, 1e-4, 25);
  assert(b.valid && b.nMin !== null);
  for (var i = 0; i <= 200; i++) {
    var x = -1.2 + (2.4 * i) / 200;
    var err = Math.abs(Math.sin(x) - M.evalTaylor('sin', 0, b.nMin, x));
    assert(err < 1e-4, 'Budget violated at x=' + x);
  }
});

// 3. 验证第3章四大反例
check('Ch3: Pathological counterexamples & shifted Cauchy Leibniz recurrence', function () {
  assert.strictEqual(M.cauchyEval(0), 0);
  var shiftedVal = M.evalCauchyShifted(0.8, 10, 0.95);
  var exactCauchy = M.cauchyEval(0.95);
  assert(Math.abs(shiftedVal - exactCauchy) < 1e-5);

  var rIn = Math.abs(M.rungeEval(0.6, 1) - M.rungeTaylor(0.6, 1, 20));
  var rOut = Math.abs(M.rungeEval(1.4, 1) - M.rungeTaylor(1.4, 1, 20));
  assert(rIn < 1e-4 && rOut > 10);

  var lnRows = M.lnBoundaryTracker(60);
  var rowPos1 = lnRows.find(function (r) { return r.x === 1.0; });
  var rowNeg1 = lnRows.find(function (r) { return r.x === -1.0; });
  assert(rowPos1.error < 0.02 && rowNeg1.approx < -4);

  assert(Math.abs(M.smoothAbsEval(0.3, 0.8) - M.smoothAbsTaylor(0.3, 0.8, 16)) < 1e-7);
});

// 4. 验证第4章单摆 AGM、CPU 区间归约与极限诊断
check('Ch4: Pendulum AGM, CPU range reduction & limit cases', function () {
  var ratio90 = M.agmPeriodRatio(Math.PI / 2);
  assert(Math.abs(ratio90 - 1.180340599) < 1e-7);

  var safe1 = M.findSafeAngleDeg('sin1', 1.0);
  var safe3 = M.findSafeAngleDeg('sin3', 1.0);
  assert(Math.abs(safe1 - 14.0) < 0.3 && Math.abs(safe3 - 57.7) < 0.4);

  var naive = M.naiveSinTaylor(100, 15);
  var red = M.reducedSinTaylor(100, 15);
  assert(naive.error > 1e10 && red.error < 1e-12);

  var l1Fail = M.evalLimitCase('sinx_x3', 2, 0.05);
  var l1Ok = M.evalLimitCase('sinx_x3', 3, 0.05);
  assert(!l1Fail.sufficient && l1Ok.sufficient && Math.abs(l1Ok.exactLimit - (-1 / 6)) < 1e-12);

  var l2Ok = M.evalLimitCase('ex_sinx', 3, 0.05);
  assert(l2Ok.sufficient && Math.abs(l2Ok.exactLimit - 1) < 1e-12);

  var l3Fail = M.evalLimitCase('cos_exp', 3, 0.05);
  var l3Ok = M.evalLimitCase('cos_exp', 4, 0.05);
  assert(!l3Fail.sufficient && l3Ok.sufficient && Math.abs(l3Ok.exactLimit - (-1 / 12)) < 1e-12);
});

// 5. 静态离线规范与 DOM ID 绑定完整性检查
check('Static: Offline zero-CDN & DOM ID binding integrity', function () {
  var dir = __dirname;
  var html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  var css = fs.readFileSync(path.join(dir, 'styles.css'), 'utf8');
  var mathJs = fs.readFileSync(path.join(dir, 'math.js'), 'utf8');
  var appJs = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');

  assert(!/type\s*=\s*["']module["']/i.test(html), 'index.html must not use type="module"');
  var customJs = fs.readFileSync(path.join(dir, 'custom.js'), 'utf8');
  assert(html.indexOf('src="custom.js"') >= 0 && html.indexOf('src="custom.js"') < html.indexOf('src="math.js"'));
  [html, css, customJs, mathJs, appJs].forEach(function (src) {
    assert(!/https?:\/\//i.test(src), 'External URL found in deliverable files');
  });

  var idMatches = appJs.match(/\$\(['"]([a-zA-Z0-9_-]+)['"]\)/g) || [];
  var uniqueIds = {};
  idMatches.forEach(function (m) {
    uniqueIds[m.slice(3, -2)] = true;
  });
  Object.keys(uniqueIds).forEach(function (id) {
    assert(html.indexOf('id="' + id + '"') !== -1, 'Missing DOM element id="' + id + '" in index.html');
  });
});

// 6. 连续形变插值与 RK4 单摆物理守恒验证
check('Motion: Continuous curve morphing & RK4 pendulum energy conservation', function () {
  var y2 = M.evalTaylor('sin', 0, 2, 1.1);
  var y3 = M.evalTaylor('sin', 0, 3, 1.1);
  var yMid = M.evalTaylorContinuous('sin', 0, 2.5, 1.1);
  assert.strictEqual(M.evalTaylorContinuous('sin', 0, 3, 1.1), y3);
  assert(Math.abs(yMid - 0.5 * (y2 + y3)) < 1e-14, 'Midpoint continuous morph mismatch');

  var gOverL = 9.8;
  var th0 = Math.PI / 3;
  var e0 = gOverL * (1 - Math.cos(th0));
  var nl = { theta: th0, omega: 0 };
  var lin = { theta: th0, omega: 0 };
  for (var s = 0; s < 300; s++) {
    nl = M.rk4PendulumStep(nl.theta, nl.omega, 0.01, gOverL, false);
    lin = M.rk4PendulumStep(lin.theta, lin.omega, 0.01, gOverL, true);
  }
  var eEnd = 0.5 * nl.omega * nl.omega + gOverL * (1 - Math.cos(nl.theta));
  assert(Math.abs(eEnd - e0) < 1e-6, 'RK4 energy drift too high: ' + Math.abs(eEnd - e0));
  assert(Math.abs(nl.theta - lin.theta) > 0.1, 'Large-angle linear vs nonlinear phase should diverge');
});

check('Custom formulas: coefficients, domains, and Lagrange bounds', function () {
  M.setCustomFunction('sin(x) + x^2');
  assert(Math.abs(M.evalTaylor('custom', 0, 30, 1.5) - (Math.sin(1.5) + 2.25)) < 1e-12);
  assert(M.formatPolyHTML('custom', 0, 30).includes('<sup>29</sup>'));
  var remainder = M.analyzeRemainder('custom', 0, 3, 1);
  assert(remainder.valid && remainder.lagrangeBound >= Math.abs(remainder.actualError));
  assert(M.minOrderForTol('custom', 0, 1, 1e-4).nMin > 3);

  M.setCustomFunction('exp(-x^2)');
  assert(Math.abs(M.evalTaylor('custom', 0, 30, 1.5) - Math.exp(-2.25)) < 3e-8);
  assert(Math.abs(M.evalTaylor('custom', 0.5, 16, 0.8) - Math.exp(-0.64)) < 1e-13);
  assert.throws(function () { M.setCustomFunction('x.constructor(1)'); }, /字符|语法/);
  assert.strictEqual(M.FUNCTIONS.custom.eval(0), 1);

  M.setCustomFunction('1/(x-1)');
  var crossesPole = M.analyzeRemainder('custom', 0, 3, 2);
  assert(crossesPole.valid && crossesPole.actualError === 16);
  assert(Number.isNaN(crossesPole.lagrangeBound));
  assert(!M.minOrderForTol('custom', 0, 1, 1e-4).valid);
  assert(!M.analyzeRemainder('custom', 1, 3, 2).valid);

  M.setCustomFunction('ln(x)');
  assert.strictEqual(M.formatPolyHTML('custom', 0, 3).includes('无法'), true);
  assert(Number.isNaN(M.FUNCTIONS.custom.eval(-1)));
  var logarithm = M.analyzeRemainder('custom', 1, 3, 0.75);
  assert(logarithm.valid && logarithm.lagrangeBound >= Math.abs(logarithm.actualError));

  M.setCustomFunction('sqrt(1+x) + tan(x) + 0.1*x');
  var composite = M.analyzeRemainder('custom', 0, 4, 0.3);
  assert(composite.valid && composite.lagrangeBound >= Math.abs(composite.actualError));
});

check('Single-function input: equation prefix, implicit multiplication and shared math', function () {
  var fn = M.setCustomFunction('f(x) = sin(x) + 2x');
  assert.strictEqual(fn.source, 'sin(x) + 2x');
  assert(Math.abs(fn.eval(0.5) - (Math.sin(0.5) + 1)) < 1e-14);
  assert(Math.abs(M.evalTaylor('custom', 0, 30, 1.5) - (Math.sin(1.5) + 3)) < 1e-12);
  assert(M.analyzeRemainder('custom', 0, 3, 1).valid);
  assert.strictEqual(M.setCustomFunction('y=2(x+1)(x-1)').eval(3), 16);
  assert.strictEqual(M.setCustomFunction('2πx').eval(1), 2 * Math.PI);
  assert.strictEqual(M.setCustomFunction('1e-2x').eval(2), 0.02);
  assert.throws(function () { M.setCustomFunction('f(x)=x; x+1'); }, /语法/);
  assert.strictEqual(M.FUNCTIONS.custom.eval(2), 0.02);
  M.setCustomFunction('ln(x)');
  assert(M.minOrderForTol('custom', 0.5, 1, 1e-4, 40, 1).valid);
  assert(!M.minOrderForTol('custom', 0.5, 1, 1e-4, 40, -1).valid);
});

console.log('\nAll ' + passed + ' verification suites passed.');
