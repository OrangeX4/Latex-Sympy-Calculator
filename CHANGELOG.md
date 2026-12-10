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
