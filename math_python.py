"""A mathematical subset of the legacy Python-expression command, not a Python interpreter."""

import ast
import operator

import sympy


_OPERATORS = {
    ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul,
    ast.Div: operator.truediv, ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod, ast.Pow: operator.pow, ast.MatMult: operator.matmul,
}
_UNARY = {ast.UAdd: operator.pos, ast.USub: operator.neg}
_FUNCTIONS = {
    name: getattr(sympy, name)
    for name in (
        "Symbol", "Integer", "Rational", "Float", "Matrix", "ImmutableMatrix", "Eq",
        "sin", "cos", "tan", "asin", "acos", "atan", "sinh", "cosh", "tanh",
        "sqrt", "exp", "log", "Abs", "factorial", "binomial", "gcd", "lcm",
        "simplify", "factor", "expand", "expand_trig", "apart", "cancel", "together",
        "diff", "integrate", "limit", "summation", "product", "solve",
        "solveset", "linsolve", "det", "N", "zeros", "ones", "eye",
    )
}
_GREEK = {
    "alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta",
    "iota", "kappa", "lamda", "mu", "nu", "xi", "omicron", "rho", "sigma",
    "tau", "upsilon", "phi", "chi", "psi", "omega",
}
_METHODS = {
    "subs", "doit", "evalf", "diff", "integrate", "simplify", "expand",
    "det", "inv", "transpose", "rref", "eigenvals", "eigenvects",
}


def _symbol(name, session):
    # Bare names remain symbolic, as in the legacy SymPy namespace.
    # Stored values are accessed explicitly through var['x'].
    assumptions = session.assumptions.get(name, {})
    return sympy.Symbol(name, **assumptions)


def math_expression(source, session):
    """Evaluate an explicitly allowlisted mathematical expression tree."""
    tree = ast.parse(source.strip(), mode="eval")
    functions = {
        **_FUNCTIONS, "latex": session.render, "latex2sympy": session.legacy_parse,
        "latex2latex": session.calculate, "render": session.render,
        "execute": session.execute, "calculate": session.calculate,
    }
    if session.api == 2:
        functions.update({"parse": session.parse, "resolve": session.resolve})
    # User functions are mathematical Lambdas created by the core, never
    # arbitrary Python callables. Keep built-in mathematical names reserved.
    for name, function in session.functions.items():
        if isinstance(function, sympy.Lambda):
            functions.setdefault(name, function)
    constants = {"pi": sympy.pi, "E": sympy.E, "I": sympy.I, "oo": sympy.oo}

    def has_text(value):
        if isinstance(value, str):
            return True
        if isinstance(value, (tuple, list)):
            return any(has_text(item) for item in value)
        if isinstance(value, dict):
            return any(has_text(key) or has_text(item) for key, item in value.items())
        return False

    def evaluate(node):
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float, str, bool, type(None))):
            return node.value
        if isinstance(node, ast.Name):
            if node.id in ("variables", "var"):
                return dict(session.variables)
            if node.id in ("bindings", "variances"):
                return dict(session.bindings)
            if node.id in constants:
                return constants[node.id]
            if node.id in _GREEK or (node.id.isascii() and len(node.id) == 1 and node.id.isalpha()):
                return _symbol(node.id, session)
        if isinstance(node, (ast.List, ast.Tuple)):
            values = [evaluate(item) for item in node.elts]
            return values if isinstance(node, ast.List) else tuple(values)
        if isinstance(node, ast.Dict) and all(key is not None for key in node.keys):
            return {evaluate(k): evaluate(v) for k, v in zip(node.keys, node.values)}
        if isinstance(node, ast.Subscript):
            receiver, key = evaluate(node.value), evaluate(node.slice)
            if isinstance(receiver, (dict, tuple, list, sympy.MatrixBase)):
                return receiver[key]
        if isinstance(node, ast.UnaryOp) and type(node.op) in _UNARY:
            return _UNARY[type(node.op)](evaluate(node.operand))
        if isinstance(node, ast.BinOp) and type(node.op) in _OPERATORS:
            return _OPERATORS[type(node.op)](evaluate(node.left), evaluate(node.right))
        if isinstance(node, ast.Call) and all(k.arg is not None for k in node.keywords):
            args = [evaluate(arg) for arg in node.args]
            keywords = {k.arg: evaluate(k.value) for k in node.keywords}
            if isinstance(node.func, ast.Name) and node.func.id in functions:
                # Never pass text into generic SymPy functions that may interpret
                # strings as Python. Only the explicit LaTeX parser or symbol
                # constructor accepts text, with the latter restricted to a name.
                if node.func.id in ("latex2sympy", "latex2latex", "parse", "execute", "calculate"):
                    if len(args) != 1 or not isinstance(args[0], str) or keywords:
                        raise ValueError("Pass one LaTeX string to the parser.")
                elif node.func.id == "Symbol":
                    if len(args) != 1 or not isinstance(args[0], str) or not args[0].isidentifier():
                        raise ValueError("Symbol requires a mathematical identifier.")
                    if not all(isinstance(value, bool) for value in keywords.values()):
                        raise ValueError("Symbol assumptions must be boolean.")
                elif any(has_text(value) for value in args) or any(has_text(value) for value in keywords.values()):
                    raise ValueError("Mathematical functions require numeric or symbolic arguments.")
                return functions[node.func.id](*args, **keywords)
            if isinstance(node.func, ast.Attribute) and node.func.attr in _METHODS:
                receiver = evaluate(node.func.value)
                if isinstance(receiver, (sympy.Basic, sympy.MatrixBase)):
                    if any(has_text(value) for value in args) or any(has_text(value) for value in keywords.values()):
                        raise ValueError("Mathematical methods require numeric or symbolic arguments.")
                    return getattr(receiver, node.func.attr)(*args, **keywords)
        raise ValueError("Unsupported mathematical Python expression. Use arithmetic, SymPy math functions, or stored variables.")

    return evaluate(tree.body)
