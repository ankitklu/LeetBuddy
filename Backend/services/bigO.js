// A small parser for Big-O expressions such as "O(n log n)", "O(n^2 + m)", "O(2^n)", "O(V + E)".
// It turns the AI's text into something we can check and evaluate, instead of trusting a string.
//
//   parseBigO("O(n log n)") -> { ok: true, expr: "n log n", vars: ["n"], evaluate({ n: 1e5 }) -> 1.66e6 }
//   parseBigO("fast")       -> { ok: false, error: "..." }

const FUNCS = new Set(["log", "sqrt"]);

function normalize(text) {
  return String(text)
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/[·×⋅]/g, "*")
    .replace(/√/g, "sqrt")
    .replace(/\blg\b/g, "log")
    .replace(/\blog_?2\b|log₂/g, "log")
    .replace(/\*\*/g, "^")
    .trim();
}

function tokenize(src) {
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
    } else if (/\d/.test(c)) {
      const m = src.slice(i).match(/^\d+(\.\d+)?/);
      tokens.push({ type: "num", value: Number(m[0]) });
      i += m[0].length;
    } else if (/[A-Za-z_]/.test(c)) {
      const m = src.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/);
      if (!FUNCS.has(m[0]) && m[0].length > 3) throw new Error(`"${m[0]}" is a word, not a variable`);
      tokens.push({ type: FUNCS.has(m[0]) ? "fn" : "id", value: m[0] });
      i += m[0].length;
    } else if ("+*^()!".includes(c)) {
      tokens.push({ type: c });
      i++;
    } else {
      throw new Error(`unexpected "${c}"`);
    }
  }
  return tokens;
}

// expr := term ('+' term)*
// term := power (('*')? power)*        implicit multiplication: "n log n", "2n"
// power := unary ('^' power)?
// unary := atom '!'?
// atom := num | id | fn atom | '(' expr ')'
function parse(tokens) {
  let pos = 0;
  const vars = new Set();
  const peek = () => tokens[pos];
  const take = (type) => {
    const t = tokens[pos];
    if (!t || t.type !== type) throw new Error(`expected "${type}"`);
    pos++;
    return t;
  };

  const startsAtom = (t) => t && (t.type === "num" || t.type === "id" || t.type === "fn" || t.type === "(");

  function atom() {
    const t = peek();
    if (!t) throw new Error("unexpected end");
    if (t.type === "num") {
      pos++;
      return () => t.value;
    }
    if (t.type === "id") {
      pos++;
      vars.add(t.value);
      return (env) => env[t.value];
    }
    if (t.type === "fn") {
      pos++;
      const arg = atom();
      if (t.value === "log") return (env) => Math.max(1, Math.log2(Math.max(arg(env), 1)));
      return (env) => Math.sqrt(arg(env));
    }
    if (t.type === "(") {
      pos++;
      const inner = expr();
      take(")");
      return inner;
    }
    throw new Error(`unexpected "${t.type}"`);
  }

  function unary() {
    const a = atom();
    if (peek()?.type === "!") {
      pos++;
      return (env) => factorial(a(env));
    }
    return a;
  }

  function power() {
    const base = unary();
    if (peek()?.type === "^") {
      pos++;
      const exp = power();
      return (env) => Math.pow(base(env), exp(env));
    }
    return base;
  }

  function term() {
    let left = power();
    while (peek()?.type === "*" || startsAtom(peek())) {
      if (peek().type === "*") pos++;
      const right = power();
      const l = left;
      left = (env) => l(env) * right(env);
    }
    return left;
  }

  function expr() {
    let left = term();
    while (peek()?.type === "+") {
      pos++;
      const right = term();
      const l = left;
      left = (env) => l(env) + right(env);
    }
    return left;
  }

  const fn = expr();
  if (pos !== tokens.length) throw new Error(`unexpected "${tokens[pos].type}"`);
  return { fn, vars: [...vars] };
}

function factorial(n) {
  if (n > 170) return Infinity;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

function parseBigO(text) {
  const src = normalize(text);
  const m = src.match(/^O\s*\((.+)\)$/);
  if (!m) return { ok: false, error: `"${text}" is not in O(...) form` };
  try {
    const { fn, vars } = parse(tokenize(m[1]));
    return { ok: true, expr: m[1].trim(), vars, evaluate: (env) => fn(env) };
  } catch (e) {
    return { ok: false, error: `can't read "${text}": ${e.message}` };
  }
}

// 1660964 -> "1.7 million", 1e10 -> "10 billion"
function formatCount(n) {
  if (!Number.isFinite(n)) return "astronomically many";
  if (n >= 1e15) return `about 10^${Math.round(Math.log10(n))}`;
  const units = [
    [1e12, "trillion"],
    [1e9, "billion"],
    [1e6, "million"],
    [1e3, "thousand"]
  ];
  for (const [size, name] of units) {
    if (n >= size) return `${trim(n / size)} ${name}`;
  }
  return trim(n);
}

function formatMs(ms) {
  if (!Number.isFinite(ms)) return "forever";
  if (ms >= 3_600_000) return `${trim(ms / 3_600_000)} hours`;
  if (ms >= 60_000) return `${trim(ms / 60_000)} min`;
  if (ms >= 1000) return `${trim(ms / 1000)} s`;
  if (ms < 1) return "under 1 ms";
  return `${trim(ms)} ms`;
}

function trim(x) {
  return x >= 100 ? String(Math.round(x)) : String(Number(x.toPrecision(2)));
}

module.exports = { parseBigO, formatCount, formatMs };
