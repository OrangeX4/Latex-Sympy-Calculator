"""Private stdin/stdout calculator worker for the VS Code extension."""

import json
import re
import sys
from contextlib import redirect_stdout

with redirect_stdout(sys.stderr):
    import sympy
    from core_session import create_backend
    from math_python import math_expression


class Calculator:
    def __init__(self):
        self.real = None
        self.session = self.new_session()
        self.initial_variables = dict(self.session.variables)

    def new_session(self):
        return create_backend(self.real)

    def reset(self):
        if self.session.api == 0:
            self.session.clear()
        else:
            self.session = self.new_session()

    def context(self):
        return {
            "variables": {key: self.session.render(value) for key, value in self.session.variables.items()
                          if key not in self.initial_variables or value != self.initial_variables[key]},
            "functions": {key: self.session.render(value) for key, value in self.session.functions.items()},
            "assumptions": {key: dict(value) for key, value in self.session.assumptions.items()},
            "real": self.real,
            "capabilities": {"assumptions": self.session.supports_definitions,
                             "functions": self.session.supports_definitions,
                             "core_api": self.session.api},
        }

    def define(self, source):
        if not isinstance(source, str):
            raise ValueError("Select a mathematical definition.")
        if re.match(r"^\s*(?:\\[A-Za-z]+|[A-Za-z])(?:_\{?\w+\}?)?\s*\\in\s*\\mathbb\{", source):
            result = self.session.declare_matrix(source)
            matrix = self.session.variables.get(str(result), result)
            if not isinstance(matrix, sympy.MatrixSymbol):
                raise ValueError("Expected a matrix symbol declaration.")
            return self.session.render(matrix)
        match = re.fullmatch(r"(.+?)\s*(?::=|(?<![<>=!])=(?!=))\s*(.+)", source.strip(), re.DOTALL)
        if not match:
            raise ValueError("Use a mathematical definition, such as x = 2 or f(x) := x^2.")
        name, expression = (part.strip() for part in match.groups())
        function = re.fullmatch(r"(\w+)\(([^()]*)\)", name)
        if function:
            if not self.session.supports_definitions:
                raise ValueError("Function definitions require latex2sympy2 1.10.0 or later.")
            parameters = [part.strip() for part in function.group(2).split(",") if part.strip()]
            return self.session.render(self.session.define_function(function.group(1), parameters, expression))
        return self.session.render(self.session.define(name, expression))

    def assume(self, name, assumptions):
        if not self.session.supports_definitions:
            raise ValueError("Symbol assumptions require latex2sympy2 1.10.0 or later.")
        if not isinstance(name, str) or not isinstance(assumptions, dict):
            raise ValueError("Provide a symbol and mathematical assumptions.")
        self.session.set_assumptions(name, **assumptions)
        return self.context()

    def import_definitions(self, definitions):
        if not isinstance(definitions, list):
            raise ValueError("Expected a list of mathematical definitions.")
        previous_session = self.session
        previous_values = self.session.snapshot_legacy()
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
            self.session.restore_legacy(previous_values)
            raise
        return self.context()

    def substitute(self, source):
        return self.session.execute(source)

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
            result = self.session.equation_for_solve(row)
            equations.extend(result if isinstance(result, list) else [result])
        if not equations:
            raise ValueError("Select at least one equation.")
        symbols = sorted(set().union(*(getattr(eq, "free_symbols", set()) for eq in equations)), key=str)
        if not symbols:
            raise ValueError("No free variables to solve for. Check the calculator's stored variables.")
        if any(isinstance(eq, sympy.Rel) and not isinstance(eq, sympy.Equality) for eq in equations):
            if len(symbols) != 1:
                raise ValueError("Inequality solving currently requires one free variable.")
            return self.session.render(sympy.reduce_inequalities(equations, symbols[0]))
        result = sympy.solve(equations, symbols, dict=True)
        solutions = [[sympy.Eq(name, value) for name, value in solution.items()] for solution in result]
        return self.session.render(solutions[0] if len(solutions) == 1 else solutions)

    def calculate(self, command, data=None):
        if command == "variances":
            return {key: str(value) for key, value in self.session.variables.items()
                    if key not in self.initial_variables or value != self.initial_variables[key]}
        if command == "context":
            return self.context()
        if command == "reset":
            self.reset()
            return True
        if command == "complex":
            self.real = True if self.real is None else None
            self.session.set_default_real(self.real)
            return self.real is True
        if command == "define":
            return self.define(data)
        if command == "assume":
            return self.assume(data["name"], data["assumptions"])
        if command == "undefine":
            self.session.undefine(data)
            return self.context()
        if command == "import":
            return self.import_definitions(data)
        if command == "numerical" and isinstance(data, dict):
            source, digits = data["expression"], data["digits"]
            if not isinstance(digits, int) or not 2 <= digits <= 100:
                raise ValueError("Numerical precision must be between 2 and 100 digits.")
            return self.session.render(sympy.simplify(self.substitute(source).doit().doit()).evalf(digits))
        if not isinstance(data, str):
            raise ValueError("Select an expression first.")
        if command == "latex":
            return self.session.calculate(data)
        if command == "solve":
            return self.solve(data)
        if command == "matrix-raw-echelon-form":
            return self.session.render(self.substitute(data).rref()[0])
        if command == "numerical":
            return self.session.render(sympy.simplify(self.substitute(data).doit().doit()).evalf())
        if command == "factor":
            return self.session.render(sympy.factor(self.substitute(data)))
        if command == "expand":
            expression = sympy.expand_trig(self.substitute(data))
            try:
                return self.session.render(sympy.expand(sympy.apart(expression)))
            except Exception:
                return self.session.render(sympy.expand(expression))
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
