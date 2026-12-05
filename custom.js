/** Offline parser and Taylor coefficients for user-entered real functions. */
(function (root) {
  'use strict';

  var functions = { sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp,
    ln: Math.log, log: Math.log, sqrt: Math.sqrt };
  var constants = { pi: Math.PI, e: Math.E };
  var binding = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 };

  function parse(source) {
    if (!source.trim() || source.length > 160) throw new Error('请输入 1–160 个字符的表达式');
    var lexer = /\s*(?:(\d+(?:\.\d*)?|\.\d+)([eE][+-]?\d+)?|([a-z]+)|([()+*/^-]))/iy;
    var tokens = [];
    var end = source.trimEnd().length;
    while (lexer.lastIndex < end) {
      var position = lexer.lastIndex;
      var match = lexer.exec(source);
      if (!match) throw new Error('第 ' + (position + 1) + ' 个字符附近有语法错误');
      if (match[1]) {
        var number = Number(match[1] + (match[2] || ''));
        if (!Number.isFinite(number)) throw new Error('数字超出可计算范围');
        tokens.push({
          type: 'number',
          value: number,
          exact: !match[2] && /^\d+(?:\.0*)?$/.test(match[1]) && Number.isSafeInteger(number)
        });
      } else tokens.push((match[3] || match[4]).toLowerCase());
    }
    var cursor = 0;

    function enclosed() {
      if (tokens[cursor++] !== '(') throw new Error('函数参数需要括号');
      var inner = expression(0);
      if (tokens[cursor++] !== ')') throw new Error('缺少右括号');
      return inner;
    }

    function expression(minimum) {
      var token = tokens[cursor++];
      var left;
      if (token && token.type === 'number') left = token;
      else if (token === 'x' || Object.hasOwn(constants, token)) left = { type: token };
      else if (Object.hasOwn(functions, token)) left = { type: token, left: enclosed() };
      else if (token === '(') { cursor--; left = enclosed(); }
      else if (token === '+' || token === '-') {
        left = expression(3);
        if (token === '-') left = left.type === 'number'
          ? { type: 'number', value: -left.value, exact: left.exact } : { type: 'negate', left: left };
      } else throw new Error('语法错误：此处需要数字、x 或函数');

      while (cursor < tokens.length) {
        var next = tokens[cursor];
        var implicit = next === '(' || next === 'x' || Object.hasOwn(constants, next) || Object.hasOwn(functions, next);
        var op = implicit ? '*' : next;
        if (!Object.hasOwn(binding, op) || binding[op] < minimum) break;
        if (!implicit) cursor++;
        var right = expression(binding[op] + (op === '^' ? 0 : 1));
        if (op === '^' && right.type === 'number' && right.exact) {
          left = { type: 'integerPower', left: left, value: right.value };
        } else left = { type: op, left: left, right: right };
      }
      return left;
    }

    var tree = expression(0);
    if (cursor !== tokens.length) throw new Error('语法错误：请检查运算符或括号');
    return tree;
  }

  function evaluate(node, x) {
    if (node.type === 'number') return node.value;
    if (node.type === 'x') return x;
    if (Object.hasOwn(constants, node.type)) return constants[node.type];
    var a = evaluate(node.left, x);
    if (!Number.isFinite(a)) return NaN;
    if (node.type === 'negate') return -a;
    if (node.type === 'integerPower') return Math.pow(a, node.value);
    if (Object.hasOwn(functions, node.type)) return functions[node.type](a);
    var b = evaluate(node.right, x);
    if (!Number.isFinite(b)) return NaN;
    switch (node.type) {
      case '+': return a + b;
      case '-': return a - b;
      case '*': return a * b;
      case '/': return a / b;
      case '^': return a > 0 || (a === 0 && b > 0) ? Math.pow(a, b) : NaN;
    }
  }

  var point = {
    exact: function (x) { return x; },
    constant: function (x) { return x; },
    add: function (a, b) { return a + b; },
    neg: function (a) { return -a; },
    mul: function (a, b) { return a * b; },
    div: function (a, b) { return a / b; },
    sin: Math.sin, cos: Math.cos, exp: Math.exp, ln: Math.log, sqrt: Math.sqrt
  };

  // Expand each rounded arithmetic result past its maximum rounding error.
  function padding(x) { return Math.abs(x) * Number.EPSILON + Number.MIN_VALUE; }
  function lower(x) { return x - padding(x); }
  function upper(x) { return x + padding(x); }
  function range(lo, hi) {
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) throw new RangeError('Unbounded interval');
    return [lo, hi];
  }
  function zero(a) { return a[0] === 0 && a[1] === 0; }
  function intervalMul(a, b) {
    if (zero(a) || zero(b)) return [0, 0];
    var products = [a[0] * b[0], a[0] * b[1], a[1] * b[0], a[1] * b[1]];
    return range(lower(Math.min.apply(null, products)), upper(Math.max.apply(null, products)));
  }
  function logRange(a) {
    if (a[0] <= 0) throw new RangeError('Nonpositive logarithm argument');
    // Find dyadic exponents without rounding a logarithm across a power of two.
    function exponent(x) {
      var view = new DataView(new ArrayBuffer(8));
      var subnormal = x < Math.pow(2, -1022);
      view.setFloat64(0, subnormal ? x * Math.pow(2, 52) : x);
      return ((view.getUint32(0) >>> 20) & 2047) - 1023 - (subnormal ? 52 : 0);
    }
    // If 2^k <= x < 2^(k+1), use 1/2 < ln(2) < 1.
    var lo = exponent(a[0]);
    var hi = exponent(a[1]) + 1;
    return [lo < 0 ? lo : lo / 2, hi < 0 ? hi / 2 : hi];
  }
  var interval = {
    exact: function (x) { return [x, x]; },
    constant: function (x) { return [lower(x), upper(x)]; },
    add: function (a, b) {
      if (zero(a)) return b;
      if (zero(b)) return a;
      return range(lower(a[0] + b[0]), upper(a[1] + b[1]));
    },
    neg: function (a) { return [-a[1], -a[0]]; },
    mul: intervalMul,
    div: function (a, b) {
      if (b[0] <= 0 && b[1] >= 0) throw new RangeError('Denominator may vanish');
      if (zero(a)) return [0, 0];
      return intervalMul(a, range(lower(1 / b[1]), upper(1 / b[0])));
    },
    sin: function () { return [-1, 1]; },
    cos: function (a) {
      // cos(t) >= 1 - t²/2 for real t. Near zero this can certify tan(t).
      var magnitude = Math.max(Math.abs(a[0]), Math.abs(a[1]));
      return [magnitude < 2 ? Math.max(-1, lower(1 - upper(magnitude * magnitude) / 2)) : -1, 1];
    },
    exp: function (a) {
      // ln(2) > 1/2 gives bounds using exactly representable powers of two.
      var lo = a[0] >= 0 ? 1 : Math.pow(2, -Math.ceil(-2 * a[0]));
      var hi = a[1] <= 0 ? 1 : Math.pow(2, Math.ceil(2 * a[1]));
      return range(lo, hi);
    },
    ln: logRange,
    sqrt: function (a) {
      if (a[0] <= 0) throw new RangeError('Square root is not analytic at zero');
      return [Math.min(a[0], 1), Math.max(a[1], 1)];
    }
  };

  // Coefficients are normalized as f^(k)/k!. The same recurrences operate
  // on numbers at x₀ and on intervals enclosing each coefficient over [a,b].
  function jet(node, center, n, ops) {
    var add = ops.add, neg = ops.neg, mul = ops.mul, div = ops.div;
    var z = ops.exact(0), one = ops.exact(1);

    function constant(value) {
      var result = new Array(n + 1).fill(z);
      result[0] = value;
      return result;
    }

    function product(a, b) {
      return a.map(function (_, k) {
        var sum = z;
        for (var i = 0; i <= k; i++) sum = add(sum, mul(a[i], b[k - i]));
        return sum;
      });
    }

    function quotient(a, b) {
      var out = [];
      for (var k = 0; k <= n; k++) {
        var sum = a[k];
        for (var i = 1; i <= k; i++) sum = add(sum, neg(mul(b[i], out[k - i])));
        out.push(div(sum, b[0]));
      }
      return out;
    }

    function exp(a) {
      var out = [ops.exp(a[0])];
      for (var k = 1; k <= n; k++) {
        var sum = z;
        for (var i = 1; i <= k; i++) sum = add(sum, mul(mul(ops.exact(i), a[i]), out[k - i]));
        out.push(div(sum, ops.exact(k)));
      }
      return out;
    }

    function log(a) {
      var out = [ops.ln(a[0])];
      for (var k = 1; k <= n; k++) {
        var sum = mul(ops.exact(k), a[k]);
        for (var i = 1; i < k; i++) sum = add(sum, neg(mul(mul(ops.exact(k - i), out[k - i]), a[i])));
        out.push(div(div(sum, a[0]), ops.exact(k)));
      }
      return out;
    }

    function sqrt(a) {
      var out = [ops.sqrt(a[0])];
      var denominator = add(out[0], out[0]);
      for (var k = 1; k <= n; k++) {
        var sum = a[k];
        for (var i = 1; i < k; i++) sum = add(sum, neg(mul(out[i], out[k - i])));
        out.push(div(sum, denominator));
      }
      return out;
    }

    function trig(a) {
      var sin = [ops.sin(a[0])], cos = [ops.cos(a[0])];
      for (var k = 1; k <= n; k++) {
        var s = z, c = z;
        for (var i = 1; i <= k; i++) {
          var diff = mul(ops.exact(i), a[i]);
          s = add(s, mul(diff, cos[k - i]));
          c = add(c, neg(mul(diff, sin[k - i])));
        }
        sin.push(div(s, ops.exact(k)));
        cos.push(div(c, ops.exact(k)));
      }
      return { sin: sin, cos: cos };
    }

    function integerPower(a, power) {
      var result = constant(one);
      var factor = a;
      for (var k = Math.abs(power); k > 0; k = Math.floor(k / 2)) {
        if (k % 2) result = product(result, factor);
        if (k > 1) factor = product(factor, factor);
      }
      return power < 0 ? quotient(constant(one), result) : result;
    }

    function visit(term) {
      if (term.type === 'number') return constant(term.exact ? ops.exact(term.value) : ops.constant(term.value));
      if (term.type === 'x') {
        var x = constant(center);
        if (n > 0) x[1] = one;
        return x;
      }
      if (Object.hasOwn(constants, term.type)) return constant(ops.constant(constants[term.type]));
      var a = visit(term.left);
      // Preserve domain errors even if an enclosing operation discards a value.
      if (ops === point && !Number.isFinite(a[0])) return constant(NaN);
      switch (term.type) {
        case 'negate': return a.map(neg);
        case 'integerPower':
          return term.value === 0 && ops === point && !a.every(Number.isFinite)
            ? constant(NaN) : integerPower(a, term.value);
        case 'exp': return exp(a);
        case 'ln':
        case 'log': return log(a);
        case 'sqrt': return sqrt(a);
        case 'sin':
        case 'cos': return trig(a)[term.type];
        case 'tan':
          var pair = trig(a);
          return quotient(pair.sin, pair.cos);
      }
      var b = visit(term.right);
      switch (term.type) {
        case '+': return a.map(function (x, k) { return add(x, b[k]); });
        case '-': return a.map(function (x, k) { return add(x, neg(b[k])); });
        case '*': return product(a, b);
        case '/': return quotient(a, b);
        case '^': return exp(product(b, log(a)));
      }
    }

    return visit(node);
  }

  function compile(source) {
    var tree = parse(source.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/π/g, ' pi '));
    var cachedCenter, cachedCoeffs;
    var intervalCache = [];
    return {
      eval: function (x) {
        var value = evaluate(tree, x);
        return Number.isFinite(value) ? value : NaN;
      },
      coeff: function (k, x) {
        if (cachedCenter !== x || k >= cachedCoeffs.length) {
          cachedCoeffs = jet(tree, x, Math.max(30, k), point);
          cachedCenter = x;
        }
        return cachedCoeffs[k];
      },
      bounds: function (a, b, n) {
        var lo = Math.min(a, b), hi = Math.max(a, b);
        var entry = intervalCache.find(function (item) {
          return item.lo === lo && item.hi === hi && item.n >= n;
        });
        if (entry) return entry.result;
        var result = null;
        try {
          result = jet(tree, range(lo, hi), n, interval).map(function (c) {
            return Math.max(Math.abs(c[0]), Math.abs(c[1]));
          });
        } catch (err) {
          if (!(err instanceof RangeError)) throw err;
        }
        if (intervalCache.length === 3) intervalCache.shift();
        intervalCache.push({ lo: lo, hi: hi, n: n, result: result });
        return result;
      }
    };
  }

  var api = { compile: compile, lower: lower, upper: upper };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TaylorExpressions = api;
})(typeof window !== 'undefined' ? window : globalThis);
