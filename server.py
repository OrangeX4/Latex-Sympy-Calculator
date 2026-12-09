"""Private stdin/stdout calculator worker for the VS Code extension."""

import json
import sys
from contextlib import redirect_stdout

# Keep the protocol's stdout clean, even if a dependency prints diagnostics.
with redirect_stdout(sys.stderr):
    import latex2sympy2
    import sympy
    from sympy.abc import *  # Preserve the original interactive Python namespace.
    from sympy import *
    from latex2sympy2 import latex2latex, latex2sympy, set_variances, set_real, latex


var = latex2sympy2.var
variances = latex2sympy2.variances
is_real = False


def calculate(command, data=None):
    """Dispatch the extension's known commands in a persistent calculator session."""
    global is_real, var, variances
    if command == "variances":
        return {key: str(value) for key, value in latex2sympy2.var.items()}
    if command == "reset":
        set_variances({})
        var = latex2sympy2.var
        variances = latex2sympy2.variances
        return True
    if command == "complex":
        is_real = not is_real
        set_real(True if is_real else None)
        return is_real
    if not isinstance(data, str):
        raise ValueError("Select an expression first.")
    if command == "latex":
        return latex2latex(data)
    if command == "matrix-raw-echelon-form":
        return latex(latex2sympy(data).subs(latex2sympy2.variances).rref()[0])
    if command == "numerical":
        return latex(simplify(latex2sympy(data).subs(latex2sympy2.variances).doit().doit()).evalf(
            subs=latex2sympy2.variances))
    if command == "factor":
        return latex(factor(latex2sympy(data).subs(latex2sympy2.variances)))
    if command == "expand":
        expression = expand_trig(latex2sympy(data).subs(latex2sympy2.variances))
        try:
            return latex(expand(apart(expression)))
        except Exception:
            return latex(expand(expression))
    if command == "python":
        # Legacy local-only interactive feature. The extension requires explicit
        # confirmation and a trusted workspace before sending this command.
        return str(eval(data))
    raise ValueError("Unknown calculator command.")


def send(message):
    print(json.dumps(message, ensure_ascii=True), flush=True)


def main():
    send({"ready": True})
    for line in sys.stdin:
        request_id = None
        try:
            request = json.loads(line)
            request_id = request["id"]
            with redirect_stdout(sys.stderr):
                result = calculate(request["command"], request.get("data"))
            send({"id": request_id, "data": result})
        except Exception as error:
            send({"id": request_id, "error": str(error) or type(error).__name__})


if __name__ == "__main__":
    main()
