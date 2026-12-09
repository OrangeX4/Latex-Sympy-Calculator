const path = require('path');
const os = require('os');
const fs = require('fs');

const { runTests } = require('@vscode/test-electron');

async function main() {
	const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'latex-sympy-vscode-test-'));
	try {
		// The folder containing the Extension Manifest package.json
		// Passed to `--extensionDevelopmentPath`
		const extensionDevelopmentPath = path.resolve(__dirname, '../');

		// The path to the extension test script
		// Passed to --extensionTestsPath
		const extensionTestsPath = path.resolve(__dirname, './suite/index');

		// Download VS Code, unzip it and run the integration test
		await runTests({ extensionDevelopmentPath, extensionTestsPath, launchArgs: ['--disable-extensions', '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--user-data-dir', path.join(profile, 'user'), '--extensions-dir', path.join(profile, 'extensions')] });
	} catch (err) {
		console.error('Failed to run tests', err);
		process.exitCode = 1;
	} finally {
		fs.rmSync(profile, { recursive: true, force: true });
	}
}

main();
