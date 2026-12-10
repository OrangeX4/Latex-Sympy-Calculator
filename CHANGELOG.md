# Change Log

All notable changes to the "latex-sympy-calculator" extension will be documented in this file.

## Released

- 1.0.0 Publish
- 1.2.0 Fix linux bug
- 1.2.0 Add Numerical Value

## 1.7.0

- Start a private Python calculator process on demand, without Flask or a fixed server port.
- Keep variable state for the session; avoid editing an unrelated document after an asynchronous calculation.
- Require workspace trust and confirmation for local Python expressions.
- Respect the configured interpreter without automatically installing or updating Python packages.
- Verify compatibility with latex2sympy2 1.9.2 and Python 3.12, 3.13, and 3.14.

## 2.0.0

- Add delimiter-aware and cursor-based math selection, explicit equation/system solving, and configurable numerical precision.
- Introduce inspectable mathematical contexts, optional per-document sessions, named definitions, assumptions and functions, and transactional current-document comment imports.
- Adopt latex2sympy2 1.10.0 and the core calculator-session API, while retaining the existing basic 1.9.2 calculations. Add reported shorthand fractions, numeric macros, and explicit higher/mixed partial derivative support.
- Keep all existing command IDs, interpreter settings and selected-expression shortcuts, avoiding Typst file shortcut conflicts.
- Restrict the legacy Python expression command to mathematical expressions rather than arbitrary code. General Python programming belongs in a Python file or notebook.

## 2.1.0 (release candidate)

- Prefer the instance-centered latex2sympy2 2.x LatexCalculator API and explicitly separate pure parsing, mathematical execution, resolution, and rendering.
- Keep existing user commands, shortcuts, settings, and mathematical expression aliases, with compatibility for the released 1.10.0 session API and basic 1.9.2 calculations.
