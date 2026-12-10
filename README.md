# LaTeX SymPy Calculator

Calculate symbolic and numerical mathematics directly in LaTeX and Markdown files in VS Code. Select an expression or place the cursor inside math, then simplify, solve, factor, expand, evaluate numerically, or work with persistent mathematical definitions.

[VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=OrangeX4.latex-sympy-calculator) · [Python core](https://github.com/OrangeX4/latex2sympy2) · [Report an issue](https://github.com/OrangeX4/Latex-Sympy-Calculator/issues)

> **Release status:** Marketplace 2.0.0 is the published stable extension. This branch prepares 2.1.0, which adopts the new instance-centered latex2sympy2 2.x API while preserving compatibility with the published 1.10.0 core. The candidate is not yet released.

![Calculating a LaTeX expression in VS Code](./latex2sympy.gif)

## Installation

1. Install the extension from Marketplace and install Python (3.12–3.14 are tested).
2. Install the mathematical core in the **same Python interpreter** used by VS Code:

   ```sh
   python3 -m pip install -U "latex2sympy2>=1.10.0,<3"
   ```

   On Windows, use `python` instead of `python3`. For an isolated virtual environment:

   ```sh
   python3 -m venv .venv
   .venv/bin/python -m pip install "latex2sympy2>=1.10.0,<3"
   ```

   On Windows, the virtual environment executable is `.venv\Scripts\python.exe`.

3. In VS Code settings, configure the executable path for your operating system if the default interpreter is not the one you installed the core into.

| Existing setting | Default |
| --- | --- |
| `latex-sympy-calculator.mac` | `python3` |
| `latex-sympy-calculator.linux` | `python3` |
| `latex-sympy-calculator.windows` | `python` |

The setting is the executable path, not a shell command. No Flask, fixed port, manual server startup, or automatic package installation is needed. In Remote SSH or WSL, install the extension and Python dependency on the remote host.

### Which core version?

| Core | Supported behavior |
| --- | --- |
| **2.x** | Preferred API for the 2.1.0 candidate, with independent calculator instances and explicit parse/execute/render operations |
| **1.10.0** | All existing mathematical session features in the stable 2.0.0 extension and the 2.1.0 compatibility adapter |
| **1.9.2** | Basic calculations and variable assignments; functions, explicit assumptions, and newer input forms require a newer core |

To check a 1.10.0 installation:

```python
from latex2sympy2 import CalculatorSession
print(CalculatorSession().latex2latex("1+2"))  # 3
```

For an installed 2.x core, use the preferred instance API:

```python
from latex2sympy2 import LatexCalculator
calc = LatexCalculator()
print(calc.calculate("1+2"))  # 3
```

## Quick start

Select `1+2` and press **Ctrl+Alt+Shift+E** (macOS: **Cmd+Alt+Shift+E**) to append the result:

```latex
$1+2 = 3$
```

The calculator preserves surrounding `$...$`, `$$...$$`, `\(...\)`, `\[...\]`, and supported equation environments. In LaTeX or Markdown, you can also place the cursor inside math and use the shortcut without selecting text. Cursor detection avoids Markdown prose, code fences, and typical currency forms.

All commands are available from the Command Palette under **Latex-Sympy-Calculator**. The editor context menu also offers **Choose mathematical calculation**.

## Commands

The original command IDs and shortcuts are retained. In the table, `Ctrl` means `Cmd` on macOS.

| Calculation | Shortcut | Command ID suffix |
| --- | --- | --- |
| Append result | Ctrl+Alt+Shift+E | `equal` |
| Replace expression with result | Ctrl+Alt+Shift+R | `replace` |
| Factor | Ctrl+Alt+Shift+F | `factor` |
| Expand | Ctrl+Alt+Shift+X | `expand` |
| Numerical approximation | Ctrl+Alt+Shift+N | `numerical` |
| Solve equations or inequalities | Ctrl+Alt+Shift+S | `solve` |
| Matrix row reduction | Ctrl+Alt+Shift+T | `matrix-raw-echelon-form` |
| Define variable, function, or matrix | Ctrl+Alt+Shift+D | `define` |
| Mathematical Python/SymPy expression | Ctrl+Alt+Shift+P | `python` |

Additional palette commands:

| Command | ID suffix |
| --- | --- |
| Choose mathematical calculation | `calculate` |
| Inspect calculator context | `context` |
| Set symbol assumptions | `assume` |
| Remove stored mathematical definition | `undefine` |
| Reimport current document definitions | `reimport` |
| Show Current Variances (insert definitions) | `variances` |
| Reset Current Variances | `reset` |
| Toggle Complex Number Support For Variances | `toggle-complex-number` |

Each full command ID is prefixed with `latex-sympy-calculator.`. Shortcuts intentionally do not override the separate Typst calculator in Typst documents.

## Mathematical examples

Examples assume a clean context unless stated otherwise.

### Simplification, calculus, and numerical approximation

| Input | Operation | Result |
| --- | --- | --- |
| `\frac12` | Replace | `\frac{1}{2}` |
| `\frac{a+b}2` | Replace | Equivalent to `\frac{a+b}{2}` |
| `\sfrac{1}{2}` | Replace | 1/2 |
| `\num{1.2e3}` | Replace | 1200 |
| `x^2+2xy+y^2` | Factor | `(x+y)^2` |
| `(x+y)^2` | Expand | `x^2+2xy+y^2` |
| `\frac{d}{dx}(x^3+x^2+1)` | Replace | `x(3x+2)` |
| `\sqrt{2}` | Numerical | 1.4142135623731 |
| `\frac{\partial^2}{\partial x^2}x^3` | Replace | `6x` |
| `\frac{\partial^2}{\partial x\partial y}x^2y^3` | Replace | `6xy^2` |

Whitespace and rendering can differ from these mathematical examples. Higher partial derivatives need matching orders and an explicit operand. The numeric-only `\num` form does not interpret units, uncertainties, or package formatting options.

### Additional core 2.x forms (candidate)

| Input | Mathematical result |
| --- | --- |
| `\operatorname{conj}(3+4I)` | 3 − 4i |
| `\operatorname{arg}(1+I)` | π/4 |
| `\operatorname{re}(50\angle60\degree)` | 25 |
| `\operatorname{im}(50\angle60\degree)` | 25√3 |
| `\int x \differentialD x` | x²/2 |
| `\int x_1 dx_1` | x₁²/2 |
| `1E3` | 1000 |

The v2 core uses strict TeX token semantics and rejects unconsumed input. Use braces for multi-character subscripts: `x_{22}` is one symbol, whereas `x_22` follows TeX's single-token convention and means `2x_2`. The compatibility adapter preserves the older 1.10.0 parsing behavior.

### Solve equations

Select an equation or an aligned system, then use **Solve**. This treats an equality as an equation rather than a variable assignment.

```latex
\begin{aligned}
x+y &= 3 \\
x-y &= 1
\end{aligned}
```

The result contains `x=2` and `y=1`. One-variable inequalities are also supported. For other transformations, select a single aligned row instead of the whole system.

### Linear algebra

Select a matrix and run **Matrix row reduction** to append its reduced row echelon form:

```latex
\begin{bmatrix}1&2\\3&4\end{bmatrix}
\to
\begin{bmatrix}1&0\\0&1\end{bmatrix}
```

Use **Define** on `X \in \mathbb{R}^{2\times3}` to declare a symbolic matrix.

## Variables, functions, and assumptions

Select a mathematical definition and run **Define**:

```latex
x = 3
y := x+1
f(t) := t^2+1
```

Define each line separately. Then evaluating `y` gives 4 and `f(2)` gives 5. Dynamic definitions and custom functions require at least core 1.10.0.

Use **Set symbol assumptions** to choose mathematical properties for a symbol. For example, set `n` to positive and nonzero, then simplify `\sqrt{n^2}` to `n`. The assumptions also apply in mathematical Python expressions.

For reproducibility, put explicit definitions in the document:

```latex
% calc: x = 3
% calc: y := x+1
% calc: f(t) := t^2+1
% calc: assume n positive, nonzero
```

**Reimport current document definitions** replaces the current mathematical context after confirmation. It reads only these explicit comments, not other files or executable document code. If a definition fails, the previous context is preserved and the error identifies its line.

Use **Inspect calculator context** to view stored variables, functions, and assumptions, **Remove stored mathematical definition** to remove one entry, or **Reset Current Variances** to clear the context.

### Session and editor settings

| Setting | Default | Behavior |
| --- | --- | --- |
| `latex-sympy-calculator.sessionScope` | `window` | Share definitions throughout the editor window; choose `document` for separate open-document contexts |
| `latex-sympy-calculator.autoDetectMath` | `true` | Allow cursor-based calculations; disable to require selection |
| `latex-sympy-calculator.numericalDigits` | `15` | Significant digits for numeric evaluation (2–100) |

Sessions are in memory. Closing an isolated document, changing interpreter or session scope, or resetting the context clears the relevant stored state.

## Mathematical Python expressions

The original **Calculate Python expression** command accepts a restricted mathematical subset of Python/SymPy expressions. It is not a general Python interpreter. Arithmetic, approved mathematical functions, stored values, user-defined mathematical functions, and common matrix methods are supported. Statements, imports, arbitrary functions, and unrestricted attribute access are not supported; use a normal Python file or notebook for programming. The command requires a trusted workspace and confirmation.

Select one expression at a time:

```python
solve([2*x-y-3, 3*x+y-7], [x, y])  # {x: 2, y: 1}
latex(Matrix([[1, 2], [3, 4]]).det())  # -2
var["x"] + 2  # 5 after defining x=3
```

The legacy aliases `var`, `variances`, `latex2sympy`, `latex2latex`, and `latex` remain available. The 2.1 candidate additionally exposes the read-only mathematical snapshots `variables` and `bindings`.

With core 2.x, the new instance API distinguishes pure conversion from intentional mathematical execution:

```python
render(parse("z=2"))  # z = 2, without defining z
calculate("z=2")      # 2, defines z in the current session
variables["z"]        # 2
```

`execute` returns a mathematical object, `render` formats it, and `calculate` combines the two. The old aliases continue to use their compatible semantics.

## Troubleshooting

- Use a trusted workspace, and select a valid mathematical expression.
- If startup fails, verify that the configured Python executable can import `latex2sympy2`. Install the core using that executable rather than a different `pip`.
- Check the **Latex Sympy Calculator** Output channel for details.
- For a reproducible issue, include the extension version, core/Python version, exact LaTeX input, and expected result.

## License

MIT.
