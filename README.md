# Latex Sympy Calculator

## About

`Latex Sympy Calculator` parses **LaTeX math expressions** and converts it into the equivalent **SymPy form**. Then, **calculate it** and convert to latex result. 

It is designed for providing **people writing in latex or markdown** a ability to calculate something when writing math expression. It is based on `Python`, `Sympy` and [`latex2sympy2`](https://github.com/OrangeX4/latex2sympy2) module.

PS: If you want to install the extension, **PLEASE READ THE INSTALL DESCRIPTION!**

![](https://picgo-1258602555.cos.ap-nanjing.myqcloud.com/latex2sympy.gif)

## Features

* **Arithmetic:** Add (+), Sub (-), Dot Mul (·), Cross Mul (×), Frac (/), Power (^), Abs (|x|), Sqrt (√), etc...
* **Alphabet:** a - z, A - Z, α - ω, Subscript (x_1), Accent Bar(ā), etc...
* **Common Functions:** gcd, lcm, floor, ceil, max, min, log, ln, exp, sin, cos, tan, csc, sec, cot, arcsin, sinh, arsinh, etc...
* **Funcion Symbol:** f(x), f(x-1,), g(x,y), etc...
* **Calculous:** Limit ($lim_{n\to\infty}$), Derivation ($\frac{d}{dx}(x^2+x)$), Integration ($\int xdx$), etc...
* **Linear Algebra:** Matrix to raw echelon form, Determinant, Transpose, Inverse, Elementary Transformation, etc...
* **Other:** Binomial...

## Install

Install Python and the [`latex2sympy2`](https://github.com/OrangeX4/latex2sympy2) library in the same interpreter that VS Code uses. Python 3.12, 3.13 and 3.14 are supported. Version 2.1 uses the new instance-centered LatexCalculator API when latex2sympy2 2.x is installed. The released 1.10.0 session API remains supported for all existing calculator features, and basic calculations remain compatible with 1.9.2.

```sh
python3 -m pip install -U "latex2sympy2>=1.10.0,<3"
python3 -c "import latex2sympy2; print(latex2sympy2.latex2latex('1+2'))"
```

On Windows, use `python` instead of `python3`. If your system Python does not permit package installation, use a virtual environment:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install "latex2sympy2>=1.10.0,<3"
```

On Windows, the virtual environment interpreter is `.venv\Scripts\python.exe`.

In VS Code settings, set the applicable option to the full path of your Python executable:

- `latex-sympy-calculator.mac`
- `latex-sympy-calculator.linux`
- `latex-sympy-calculator.windows`

The extension starts its private calculator process on the first command. No Flask dependency, manual server startup, port configuration, or automatic pip upgrades are needed. Changing the configured interpreter starts a new calculator session. Variables are stored only for the lifetime of the session.

For Remote - SSH or Remote - WSL, install the extension and Python dependency on the remote host. For startup errors, check the calculator's Output channel and verify the Python executable and library in that environment.

## Usage

![](./latex2sympy.gif)

### Select math or place the cursor inside it

The calculator recognizes `$...$`, `$$...$$`, `\(...\)`, `\[...\]`, and common equation environments. Selecting the delimiters is optional; they are preserved in edited output. In LaTeX or Markdown files you may also use the standard shortcuts while the cursor is inside math, or choose **Latex-Sympy-Calculator: Choose mathematical calculation** from the editor context menu.

The original shortcuts are preserved for selected expressions (excluding Typst files, which have their own calculator extension). Disable cursor detection with `latex-sympy-calculator.autoDetectMath` if you prefer explicit selections.

### More LaTeX input forms

With latex2sympy2 1.10.0, unbraced fraction arguments such as `\frac12` and `\frac{a+b}2`, the xfrac macro `\sfrac{1}{2}`, and numeric-only siunitx input such as `\num{1.2e3}` are supported. The latter does not interpret unit or uncertainty syntax.

Higher and mixed partial derivatives use matched orders and an explicit mathematical operand, for example `\frac{\partial^2}{\partial x^2}x^3` or `\frac{\partial^2}{\partial x\partial y}x^2y^3`.

### Latex to Latex

You can **SELECT** some text, and press `Shift + Ctrl + Alt + E` (equal) to get the result of the selected Latex text. It will be like:

``` latex
# Before
\frac{d}{dx}(x^3+x^2+1)

# After
\frac{d}{dx}(x^3+x^2+1) = x (3 x + 2) 
```

You can **SELECT** some text, and press `Shift + Ctrl + Alt + R` (replace) to get the result of the selected Latex text. It will be like:

``` latex
# Before
\frac{d}{dx}(x^3+x^2+1)

# After
x (3 x + 2) 
```

### Factor and Expand

You can **SELECT** some text, and press `Shift + Ctrl + Alt + F` (factor) to get the factor of the selected Latex text. It will be like:

``` latex
# Before
x^{2} + 2 x y + y^{2}

# After
(x + y)^{2}
```

If you are using **windows**, the shortcut `Shift + Ctrl + Alt + F` may be invalid, you can set another shortcut for it.

You can **SELECT** some text, and press `Shift + Ctrl + Alt + X` (expand) to get the expand of the selected Latex text. It will be like:

``` latex
# Before
(x + y)^{2}

# After
x^{2} + 2 x y + y^{2}
```

### Latex to Numerical Result

You can **SELECT** some text, and press `Shift + Ctrl + Alt + N` (numerical) to get the numerical result of the selected Latex text. It will be like:

``` latex
# Before
\sqrt{2}

# After
1.41421356237310
```

### Solve equations and systems

Select an equality, inequality, or a system of equations and choose **Solve selected equations or inequalities** (`Shift+Ctrl+Alt+S`, or `Shift+Cmd+Alt+S` on macOS). Unlike the legacy evaluation command, explicit Solve treats `=` as equality without defining a stored variable. For example:

```latex
\begin{aligned}
x+y &= 3 \\
x-y &= 1
\end{aligned}
```

The result is a list of solutions, including `x = 2` and `y = 1`. Select the whole aligned block (or put the cursor inside it). For ordinary simplification, select a single equation row rather than the whole block. One-variable inequalities are also supported.

### Solve Equation (legacy shortcut)

``` latex
# Before
x + y = 1

# After
[ y = 1 - x, \  x = 1 - y]
```

### Eval At

``` latex
# Before
(x+2)|_{x=y+1}

# After
y + 3
```

### Matrix to raw echelon form

You can **SELECT** matrix, then press `Shift + Ctrl + Alt + T` to transform it to raw echelon form in one action
``` latex
# Before
\begin{bmatrix}
    1 & 2 & 3\\
    4 & 5 & 6\\
    7 & 8 & 9
\end{bmatrix}

# After 
\begin{bmatrix}
    1 & 2 & 3\\
    4 & 5 & 6\\
    7 & 8 & 9
\end{bmatrix} \to \begin{bmatrix}1 & 0 & -1\\0 & 1 & 2\\0 & 0 & 0\end{bmatrix}
```
<img src="./matrix-transformation-example.png" width="200">

### Calculator context, definitions and assumptions

Existing variable commands and the window-wide session are preserved. Set `latex-sympy-calculator.sessionScope` to `document` to keep separate sessions for open documents (closed documents lose their in-memory state).

The **Define** command accepts `x = 2`, `x := 2` and, with latex2sympy2 1.10.0, mathematical functions such as `f(t) := t^2+1`. **Set symbol assumptions** allows you to choose properties such as positive, nonzero, integer, real, or finite. The assumptions affect normal LaTeX calculations as well as the mathematical Python command.

Use **Inspect calculator context** to view variables, functions, and assumptions in the calculator Output channel, or **Remove stored mathematical definition** to remove an individual entry. The original Show/Reset Current Variances and complex-number commands continue to work; with core 2.x the worker uses instance-owned variables and bindings, not module-global state.

For reproducible mathematics, put definitions in explicit LaTeX comment directives:

```latex
% calc: x = 3
% calc: y := x+1
% calc: f(t) := t^2+1
% calc: assume n positive, integer
```

Choose **Reimport current document definitions** to replace the current session definitions. Only these explicit directives within the current document are read; there is no execution of document code or implicit file loading. If a definition fails, the previous session remains intact and the error identifies its line.

Set `latex-sympy-calculator.numericalDigits` (2–100, default 15) for numerical approximation precision.

### Variances

You can **ASSIGN** variance a value. Use `Shift + Ctrl + Alt + D` (define) and grammar like `y = x + 1`.

``` latex
# Shift + Ctrl + D
y = x + 1

# Shift + Ctrl + E
# Before
2y
# After
2y = 2 x + 2
```

PS: You can use grammar like `y == x + 1` to describe the relation of equality.

If you want to see the bonding of variances, you can press `Shift + Ctrl + P`, and input `latex-sympy-calculator: Show Current variances`, then you will get data like:

``` latex
y = x + 1
z = 2x
```

If you want to remove the bonding of variances, you can press `Shift + Ctrl + P`, and input `latex-sympy-calculator: Reset Current variances`, then you can clear the current variances.

If you want to let your variances be complex numbers, you can press `Shift + Ctrl + P`, and input `latex-sympy-calculator: Toggle Complex Number Support For Variances`.

For example, `x = 1 + 2i`, `\int \cos xe^{-ikx}dx`.


### Matrix Symbol

You can **DEFINE** variance a matrix symbol. Use `Shift + Ctrl + Alt + D` (define) and grammar like `X \in \mathbb{R}^{n \times m}`.

``` latex
# Shift + Ctrl + D
X \in \mathbb{R}^{n \times m}

# Shift + Ctrl + E
# Before
X X^{T} X
# After
X X^{T} X

# Shift + Ctrl + E
# Before
X^{-1} X
# After
I
```

### Python

You can calculate a python expression by `Shift + Ctrl + Alt + P`.

This existing command ID and shortcut accept a restricted mathematical subset of Python/SymPy expressions, not a Python interpreter. Arithmetic, mathematical function calls, lists, dictionaries, stored variables, user-defined mathematical functions, and common symbolic matrix methods are supported. Statements, imports, arbitrary Python functions, and unrestricted attribute access are not supported. Use a normal Python file or notebook for general Python programming. A trusted workspace and explicit confirmation are still required.

For core 2.x, `parse("x=2")` converts an equality without defining a variable, whereas `execute("x=2")` performs an explicit mathematical assignment; `render(...)` prints a symbolic result and `calculate("1+2")` executes and renders it. The legacy math aliases `latex2sympy`, `latex2latex`, and `latex` remain available. Read-only snapshots of stored values are accessible as `variables` and `bindings`, with the original `var` and `variances` aliases preserved.

For example, you can get variances you assigned by:

``` python
# Before
var['y']

# After
var['y'] = x + 1
```

Calculator the roots of the equation:

``` python
# Before
solve([2 * x - y - 3, 3 * x + y - 7],[x, y])

# After
solve([2 * x - y - 3, 3 * x + y - 7],[x, y]) = {x: 2, y: 1}
```

Convert latex to sympy and convert sympy to latex:

``` python
# Select one expression at a time:
latex2sympy(r'x^2 + 3x + 1')
latex(latex2sympy(r'x^2 + 3x + 1'))
latex2latex(r'\frac{d}{dx}(x^3+x^2+1)')
```

**For example, you can calculator eigenvector with problem solving process:**

``` latex
For matrix: $A=\begin{bmatrix}	5 &6 &-3 \\	-1 &0 &1 \\	1 &2 &-1 \\\end{bmatrix}$

Let $B=\lambda\begin{bmatrix}1 &0 &0 \\0 &1 &0 \\0 &0 &1 \\\end{bmatrix}-\begin{bmatrix}	5 &6 &-3 \\	-1 &0 &1 \\	1 &2 &-1 \\\end{bmatrix}=\left[\begin{matrix}\lambda - 5 & -6 & 3\\1 & \lambda & -1\\-1 & -2 & \lambda + 1\end{matrix}\right]$

Its determinant is $latex(var["B"].doit().det()) = \lambda^{3} - 4 \lambda^{2} + 2 \lambda + 4$

Factor it: $latex(factor(var["B"].doit().det())) = \left(\lambda - 2\right) \left(\lambda^{2} - 2 \lambda - 2\right)$

Solve for eigenvalues $latex(solve(var["B"].doit().det())) = \left[ 2, \  1 - \sqrt{3}, \  1 + \sqrt{3}\right]$

Or via:$latex(var["A"].eigenvals()) = \left\{ 2 : 1, \  1 - \sqrt{3} : 1, \  1 + \sqrt{3} : 1\right\}$

Let $\lambda_1=2, \lambda_2=1-\sqrt{3}, \lambda_3=1+\sqrt{3}$

So $B_1=\lambda_1\begin{bmatrix}1 &0 &0 \\0 &1 &0 \\0 &0 &1 \\\end{bmatrix}-\begin{bmatrix}	5 &6 &-3 \\	-1 &0 &1 \\	1 &2 &-1 \\\end{bmatrix}=\left[\begin{matrix}-3 & -6 & 3\\1 & 2 & -1\\-1 & -2 & 3\end{matrix}\right]$

Assign it: $B_1=\left[\begin{matrix}-3 & -6 & 3\\1 & 2 & -1\\-1 & -2 & 3\end{matrix}\right]$

Simplify it by elementary row transformations:

$latex(var["B_1"].doit().rref()) = \left( \left[\begin{matrix}1 & 2 & 0\\0 & 0 & 1\\0 & 0 & 0\end{matrix}\right], \  \left( 0, \  2\right)\right)$

For the eigenvalue $\lambda_1=2$, its one eigenvector is $\xi_1=\begin{pmatrix}-2\\1\\0\end{pmatrix}$

So for the eigenvalue $\lambda_1=2$ its all eigenvectors are $k_1\xi_1 \ (k_1\neq 0, k_1\in P)$

In a same way, all eigenvalues and eigenvector are

$latex(var["A"].eigenvects()) = \left[ \left( 2, \  1, \  \left[ \left[\begin{matrix}-2\\1\\0\end{matrix}\right]\right]\right), \  \left( 1 - \sqrt{3}, \  1, \  \left[ \left[\begin{matrix}6 - 3 \sqrt{3}\\-2 + \sqrt{3}\\1\end{matrix}\right]\right]\right), \  \left( 1 + \sqrt{3}, \  1, \  \left[ \left[\begin{matrix}3 \sqrt{3} + 6\\-2 - \sqrt{3}\\1\end{matrix}\right]\right]\right)\right]$
```

## License

This project is licensed under the MIT License.
