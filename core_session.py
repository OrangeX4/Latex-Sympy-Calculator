"""Explicit calculator instance API, with isolated adapters for old core versions."""

from collections.abc import Mapping
from types import MappingProxyType
import re

import latex2sympy2 as core


class InstanceBackend:
    """Preferred v2 backend: all state and parsing belong to one LatexCalculator."""

    api = 2
    supports_definitions = True

    def __init__(self, real):
        self.calculator = core.LatexCalculator(real=real)

    @property
    def variables(self) -> Mapping:
        return self.calculator.variables

    @property
    def bindings(self) -> Mapping:
        return self.calculator.bindings

    @property
    def assumptions(self) -> Mapping:
        return self.calculator.assumptions

    @property
    def functions(self) -> Mapping:
        return self.calculator.functions

    def parse(self, expression):
        return self.calculator.parse(expression)

    def execute(self, expression):
        return self.calculator.execute(expression)

    def resolve(self, expression, *, exclude=()):
        return self.calculator.resolve(expression, exclude=exclude)

    def render(self, expression):
        return self.calculator.render(expression)

    def calculate(self, expression):
        return self.calculator.calculate(expression)

    def legacy_parse(self, expression):
        # Restricted Python command compatibility only; use parse() for pure input.
        return self.calculator.latex2sympy(expression)

    def declare_matrix(self, expression):
        return self.execute(expression)

    def equation_for_solve(self, expression):
        return self.resolve(self.parse(expression))

    def define(self, name, expression):
        return self.calculator.define(name, expression)

    def define_function(self, name, parameters, expression):
        return self.calculator.define_function(name, parameters, expression)

    def set_assumptions(self, name, **assumptions):
        self.calculator.set_assumptions(name, **assumptions)

    def undefine(self, name):
        self.calculator.undefine(name)

    def set_default_real(self, real):
        self.calculator.set_default_real(real)

    def snapshot_legacy(self):
        # New instances are transactional via replacement; there is no shared
        # mutable state to snapshot on the primary path.
        return None

    def restore_legacy(self, snapshot):
        pass


class SessionV1Backend(InstanceBackend):
    """Compatibility with the released 1.10 CalculatorSession instance API."""

    api = 1

    def __init__(self, real):
        self.calculator = core.CalculatorSession(real=real)

    @property
    def variables(self):
        return self.calculator.var

    @property
    def bindings(self):
        return self.calculator.variances

    def parse(self, expression):
        raise ValueError("Pure parsing requires latex2sympy2 2.0.0 or later.")

    def resolve(self, expression, *, exclude=()):
        raise ValueError("Explicit expression resolution requires latex2sympy2 2.0.0 or later.")

    def execute(self, expression):
        return self.calculator.evaluate(expression)

    def render(self, expression):
        return self.calculator.latex(expression)

    def calculate(self, expression):
        return self.calculator.latex2latex(expression)

    def declare_matrix(self, expression):
        return self.legacy_parse(expression)

    def equation_for_solve(self, expression):
        # The older parser used '=' for assignment and '==' for equality.
        return self.execute(re.sub(r"(?<![<>=!])=(?!=)", "==", expression))

    def set_default_real(self, real):
        self.calculator.set_real(real)


class LegacyV1Backend:
    """Basic math fallback for 1.9.x, only inside the private worker process.

    This deliberately quarantines all access to the old module-global API.
    It is not used when a session-capable core is installed.
    """

    api = 0
    supports_definitions = False
    assumptions = MappingProxyType({})
    functions = MappingProxyType({})

    def __init__(self, real):
        self.set_default_real(real)

    @property
    def variables(self):
        return core.var

    @property
    def bindings(self):
        return core.variances

    def execute(self, expression):
        raw = self.legacy_parse(expression)
        if isinstance(raw, (tuple, list, dict)):
            return raw
        return raw.subs(self.bindings)

    def calculate(self, expression):
        return core.latex2latex(expression)

    def render(self, expression):
        return core.latex(expression)

    def legacy_parse(self, expression):
        return core.latex2sympy(expression)

    def declare_matrix(self, expression):
        return self.legacy_parse(expression)

    def equation_for_solve(self, expression):
        return self.execute(re.sub(r"(?<![<>=!])=(?!=)", "==", expression))

    def define(self, name, expression):
        if not re.fullmatch(r"(?:\\[A-Za-z]+|[A-Za-z])(?:_\{?\w+\}?)?", name):
            raise ValueError("Define a single mathematical symbol.")
        previous = self.snapshot_legacy()
        try:
            result = self.legacy_parse(name + "=" + expression)
            if isinstance(result, (tuple, list, dict)):
                raise ValueError("Define a single mathematical symbol.")
            return result
        except Exception:
            self.restore_legacy(previous)
            raise

    def undefine(self, name):
        core.set_variances({key: value for key, value in self.bindings.items() if str(key) != name})

    def set_default_real(self, real):
        core.set_real(real)

    def clear(self):
        core.set_variances({})

    def snapshot_legacy(self):
        return dict(self.bindings)

    def restore_legacy(self, snapshot):
        core.set_variances(snapshot)


def create_backend(real=None):
    if hasattr(core, "LatexCalculator"):
        return InstanceBackend(real)
    if hasattr(core, "CalculatorSession"):
        return SessionV1Backend(real)
    return LegacyV1Backend(real)
