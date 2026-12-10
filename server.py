"""Private stdin/stdout calculator worker for the VS Code extension."""

import json
import re
import sys
from contextlib import redirect_stdout

with redirect_stdout(sys.stderr):
    import latex2sympy2 as core
    import sympy
    from math_python import math_expression


class LegacySession:
    """Compatibility adapter for the published 1.9.x core without CalculatorSession."""
    @property
    def var(self):
        return core.var

    @property
    def variances(self):
        return core.variances

    def set_variances(self, values):
        core.set_variances(values)

    def set_real(self, value):
        core.set_real(value)

    def latex2sympy(self, source):
        return core.latex2sympy(source)

    def latex2latex(self, source):
        return core.latex2latex(source)

    def latex(self, expression):
        return core.latex(expression)


class Calculator:
    def __init__(self):
        self.real = None
        self.session = self.new_session()
        self.initial_variables = dict(self.session.var)

    def new_session(self):
        if hasattr(core, "CalculatorSession"):
            return core.CalculatorSession(real=self.real)
        session = LegacySession()
        session.set_real(self.real)
        return session

    def reset(self):
        if hasattr(core, "CalculatorSession"):
            self.session = self.new_session()
        else:
            self.session.set_variances({})

    def context(self):
        return {
            "variables": {key: self.session.latex(value) for key, value in self.session.var.items()
                          if key not in self.initial_variables or value != self.initial_variables[key]},
            "functions": {key: self.session.latex(value) for key, value in getattr(self.session, "functions", {}).items()},
            "assumptions": getattr(self.session, "assumptions", {}),
            "real": self.real,
            "capabilities": {"assumptions": hasattr(self.session, "set_assumptions"),
                             "functions": hasattr(self.session, "define_function")},
        }

    def define(self, source):
        if not isinstance(source, str):
            raise ValueError("Select a mathematical definition.")
        if re.match(r"^\s*(?:\\[A-Za-z]+|[A-Za-z])(?:_\{?\w+\}?)?\s*\\in\s*\\mathbb\{", source):
            result = self.session.latex2sympy(source)
            matrix = self.session.var.get(str(result), result)
            if not isinstance(matrix, sympy.MatrixSymbol):
                raise ValueError("Expected a matrix symbol declaration.")
            return self.session.latex(matrix)
        match = re.fullmatch(r"(.+?)\s*(?::=|(?<![<>=!])=(?!=))\s*(.+)", source.strip(), re.DOTALL)
        if not match:
            raise ValueError("Use a mathematical definition, such as x = 2 or f(x) := x^2.")
        name, expression = (part.strip() for part in match.groups())
        function = re.fullmatch(r"(\w+)\(([^()]*)\)", name)
        if function:
            if not hasattr(self.session, "define_function"):
                raise ValueError("Function definitions require the new CalculatorSession core.")
            parameters = [part.strip() for part in function.group(2).split(",") if part.strip()]
            return self.session.latex(self.session.define_function(function.group(1), parameters, expression))
        if hasattr(self.session, "define"):
            return self.session.latex(self.session.define(name, expression))
        if not re.fullmatch(r"(?:\\[A-Za-z]+|[A-Za-z])(?:_\{?\w+\}?)?", name):
            raise ValueError("Define a single mathematical symbol.")
        previous = dict(self.session.variances)
        try:
            result = self.session.latex2sympy(name + "=" + expression)
            if not self.session.var or not any(key not in previous or previous[key] != value
                                                for key, value in self.session.variances.items()):
                # Reassigning an existing value is valid, but compound equations
                # must never be mistaken for definitions.
                if isinstance(result, (list, tuple, dict)) or not re.fullmatch(r"(?:\\[A-Za-z]+|[A-Za-z])(?:_\{?\w+\}?)?", name):
                    raise ValueError("Define a single mathematical symbol.")
            return self.session.latex(result)
        except Exception:
            self.session.set_variances(previous)
            raise

    def assume(self, name, assumptions):
        if not hasattr(self.session, "set_assumptions"):
            raise ValueError("Symbol assumptions require the new CalculatorSession core.")
        if not isinstance(name, str) or not isinstance(assumptions, dict):
            raise ValueError("Provide a symbol and mathematical assumptions.")
        self.session.set_assumptions(name, **assumptions)
        return self.context()

    def import_definitions(self, definitions):
        if not isinstance(definitions, list):
            raise ValueError("Expected a list of mathematical definitions.")
        previous_session = self.session
        previous_values = dict(self.session.variances)
        self.reset()
        try:
            for item in definitions:
                try:
                    source = item["definition"]
                    if source.startswith("assume "):
                        parts = source.split(None, 2)
                        if len(parts) != 3:
                            raise ValueError("Use assume n positive, integer.")
                        assumptions = {}
                        for key in parts[2].split(","):
                            key = key.strip()
                            value = not key.startswith("!")
                            assumptions[key.lstrip("!")] = value
                        self.assume(parts[1], assumptions)
                    else:
                        self.define(source)
                except Exception as error:
                    raise ValueError(f"Definition on line {item.get('line', '?')}: {error}") from error
        except Exception:
            self.session = previous_session
            if isinstance(self.session, LegacySession):
                self.session.set_variances(previous_values)
            raise
        return self.context()

    def substitute(self, source):
        if hasattr(self.session, "evaluate"):
            return self.session.evaluate(source)
        raw = self.session.latex2sympy(source)
        if isinstance(raw, (tuple, list, dict)):
            return raw
        return raw.subs(self.session.variances)

    def solve(self, source):
        # Explicit solve interprets bare '=' as an equality, not an assignment.
        source = re.sub(r"\\(?:begin|end)\{(?:align\*?|aligned|gather\*?|gathered|equation\*?)\}", "", source)
        # Split only top-level rows outside braces/parentheses.
        rows, buffer, depth, index = [], [], 0, 0
        while index < len(source):
            char = source[index]
            if char in "{([" and (index == 0 or source[index - 1] != "\\"):
                depth += 1
            elif char in "})]" and (index == 0 or source[index - 1] != "\\"):
                depth = max(0, depth - 1)
            if depth == 0 and (source[index:index + 2] == "\\\\" or char == "\n"):
                row = "".join(buffer).strip()
                if row:
                    rows.append(row)
                buffer = []
                index += 2 if source[index:index + 2] == "\\\\" else 1
                continue
            if char != "&":
                buffer.append(char)
            index += 1
        if "".join(buffer).strip():
            rows.append("".join(buffer).strip())
        equations = []
        for row in rows:
            row = re.sub(r"(?<![<>=!])=(?!=)", "==", row)
            result = self.substitute(row)
            equations.extend(result if isinstance(result, list) else [result])
        if not equations:
            raise ValueError("Select at least one equation.")
        symbols = sorted(set().union(*(getattr(eq, "free_symbols", set()) for eq in equations)), key=str)
        if not symbols:
            raise ValueError("No free variables to solve for. Check the calculator's stored variables.")
        if any(isinstance(eq, sympy.Rel) and not isinstance(eq, sympy.Equality) for eq in equations):
            if len(symbols) != 1:
                raise ValueError("Inequality solving currently requires one free variable.")
            return self.session.latex(sympy.reduce_inequalities(equations, symbols[0]))
        result = sympy.solve(equations, symbols, dict=True)
        solutions = [[sympy.Eq(name, value) for name, value in solution.items()] for solution in result]
        return self.session.latex(solutions[0] if len(solutions) == 1 else solutions)

    def calculate(self, command, data=None):
        if command == "variances":
            return {key: str(value) for key, value in self.session.var.items()
                    if key not in self.initial_variables or value != self.initial_variables[key]}
        if command == "context":
            return self.context()
        if command == "reset":
            self.reset()
            return True
        if command == "complex":
            self.real = True if self.real is None else None
            self.session.set_real(self.real)
            return self.real is True
        if command == "define":
            return self.define(data)
        if command == "assume":
            return self.assume(data["name"], data["assumptions"])
        if command == "undefine":
            if hasattr(self.session, "undefine"):
                self.session.undefine(data)
            else:
                self.session.set_variances({k: v for k, v in self.session.variances.items() if str(k) != data})
            return self.context()
        if command == "import":
            return self.import_definitions(data)
        if command == "numerical" and isinstance(data, dict):
            source, digits = data["expression"], data["digits"]
            if not isinstance(digits, int) or not 2 <= digits <= 100:
                raise ValueError("Numerical precision must be between 2 and 100 digits.")
            return self.session.latex(sympy.simplify(self.substitute(source).doit().doit()).evalf(digits))
        if not isinstance(data, str):
            raise ValueError("Select an expression first.")
        if command == "latex":
            return self.session.latex2latex(data)
        if command == "solve":
            return self.solve(data)
        if command == "matrix-raw-echelon-form":
            return self.session.latex(self.substitute(data).rref()[0])
        if command == "numerical":
            return self.session.latex(sympy.simplify(self.substitute(data).doit().doit()).evalf())
        if command == "factor":
            return self.session.latex(sympy.factor(self.substitute(data)))
        if command == "expand":
            expression = sympy.expand_trig(self.substitute(data))
            try:
                return self.session.latex(sympy.expand(sympy.apart(expression)))
            except Exception:
                return self.session.latex(sympy.expand(expression))
        if command == "python":
            return str(math_expression(data, self.session))
        raise ValueError("Unknown calculator command.")


def send(message):
    print(json.dumps(message, ensure_ascii=True), flush=True)


def main():
    calculator = Calculator()
    send({"ready": True})
    for line in sys.stdin:
        request_id = None
        try:
            request = json.loads(line)
            request_id = request["id"]
            with redirect_stdout(sys.stderr):
                result = calculator.calculate(request["command"], request.get("data"))
            send({"id": request_id, "data": result})
        except Exception as error:
            send({"id": request_id, "error": str(error) or type(error).__name__})


if __name__ == "__main__":
    main()
