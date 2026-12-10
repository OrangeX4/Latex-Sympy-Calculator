# Marketplace releases

The extension is published as [OrangeX4.latex-sympy-calculator](https://marketplace.visualstudio.com/items?itemName=OrangeX4.latex-sympy-calculator).

## One-time Trusted Publishing setup

In the [Visual Studio Marketplace publisher management page](https://marketplace.visualstudio.com/manage/publishers/), select the existing **OrangeX4** publisher, open **Trusted Publishing**, and create a policy for:

| Field | Value |
| --- | --- |
| Policy name | LaTeX SymPy Calculator release |
| Repository owner | OrangeX4 |
| Repository | Latex-Sympy-Calculator |
| Workflow | publish-marketplace.yml |
| Environment | marketplace |

In GitHub, configure the `marketplace` deployment environment, restrict it to the `main` branch, and add any required reviewer approval desired for releases. Do not add a PAT to repository secrets or chat; the workflow exchanges its GitHub OIDC identity for a short-lived Marketplace credential.

See the official [VS Code Trusted Publishing instructions](https://code.visualstudio.com/api/working-with-extensions/publishing-extension#publish-with-github-actions-and-trusted-publishing).

## Release checklist

1. Ensure the canonical core release is available on PyPI. Keep the exact tested core pin in both CI workflows current.
2. Update `package.json`, `package-lock.json`, and `CHANGELOG.md` consistently. Verify the version is not already in Marketplace.
3. Merge the release preparation after CI passes.
4. From GitHub Actions, start **Publish Marketplace release** on `main`, enter the exact extension version, and leave the publish checkbox off to run the full release test and package matrix without uploading to Marketplace.
5. After the tests and real Linux VS Code host smoke tests pass, rerun manually with the publish checkbox on. Only the isolated publishing job can request an OIDC token, and it uploads the artifact tested in the same run.
6. Verify the public Marketplace listing reports the expected version.

Publishing is never triggered merely by pushing code or merging a PR. A tested VSIX is downloadable from the workflow artifact even when publication is disabled.
