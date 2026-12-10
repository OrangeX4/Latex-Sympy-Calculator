const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { downloadAndUnzipVSCode, resolveCliArgsFromVSCodeExecutablePath, runTests } = require('@vscode/test-electron')

const identifier = 'OrangeX4.latex-sympy-calculator'
const previousVersion = '2.0.0'
const expectedVersion = require('../package.json').version

async function main() {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'latex-sympy-upgrade-'))
    try {
        const python = process.env.PYTHON_FOR_TESTS
        const vsix = process.env.VSIX_FOR_TESTS
        assert.ok(python && vsix, 'Set PYTHON_FOR_TESTS and VSIX_FOR_TESTS.')
        const setting = { darwin: 'mac', linux: 'linux', win32: 'windows' }[process.platform]
        assert.ok(setting)
        const user = path.join(profile, 'user')
        const extensions = path.join(profile, 'extensions')
        const userSettings = path.join(user, 'User', 'settings.json')
        fs.mkdirSync(path.dirname(userSettings), { recursive: true })
        fs.writeFileSync(userSettings, JSON.stringify({
            ['latex-sympy-calculator.' + setting]: python,
            'extensions.autoUpdate': false,
            'extensions.autoCheckUpdates': false
        }))
        const executable = await downloadAndUnzipVSCode()
        // The profile arguments below always point to a disposable directory;
        // do not use the user's installed VS Code profile or extensions.
        const [cli, ...cliArgs] = resolveCliArgsFromVSCodeExecutablePath(executable, { reuseMachineInstall: true })
        const profileArgs = ['--user-data-dir', user, '--extensions-dir', extensions]
        function cliCommand(...args) {
            const result = spawnSync(cli, [...cliArgs, ...profileArgs, ...args], { encoding: 'utf8' })
            assert.equal(result.status, 0, result.error?.message || result.stderr || result.stdout)
            return result.stdout
        }
        function manifestFor(version) {
            for (const name of fs.readdirSync(extensions)) {
                const dir = path.join(extensions, name)
                const manifestPath = path.join(dir, 'package.json')
                if (!fs.existsSync(manifestPath)) continue
                const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
                if ((manifest.publisher + '.' + manifest.name).toLowerCase() === identifier.toLowerCase() &&
                    manifest.version === version) return { dir, manifest }
            }
            throw new Error('Expected installed extension version ' + version)
        }
        const listed = version => cliCommand('--list-extensions', '--show-versions')
            .toLowerCase().split(/\r?\n/).includes(identifier.toLowerCase() + '@' + version)
        cliCommand('--install-extension', identifier + '@' + previousVersion, '--force')
        assert.ok(listed(previousVersion), 'Previous Marketplace version did not install.')
        const previous = manifestFor(previousVersion).manifest
        // Do not activate the legacy extension; verify upgrade of the real installed package.
        cliCommand('--install-extension', path.resolve(vsix), '--force')
        assert.ok(listed(expectedVersion), 'Candidate VSIX did not upgrade the installed extension.')
        assert.ok(!listed(previousVersion), 'Old version is still reported as installed.')
        const candidate = manifestFor(expectedVersion)
        const commands = manifest => manifest.contributes.commands.map(c => c.command).sort()
        const settings = manifest => {
            const config = manifest.contributes.configuration
            return (Array.isArray(config) ? config : [config]).flatMap(c => Object.keys(c.properties)).sort()
        }
        assert.ok(commands(previous).every(command => commands(candidate.manifest).includes(command)))
        assert.ok(settings(previous).every(setting => settings(candidate.manifest).includes(setting)))
        for (const previousBinding of previous.contributes.keybindings) {
            assert.ok(candidate.manifest.contributes.keybindings.some(binding =>
                binding.command === previousBinding.command && binding.key === previousBinding.key &&
                binding.mac === previousBinding.mac && binding.when.startsWith(previousBinding.when)),
            'Preserve existing shortcut: ' + previousBinding.command)
        }
        await runTests({
            vscodeExecutablePath: executable,
            extensionDevelopmentPath: candidate.dir,
            extensionTestsPath: path.resolve(__dirname, './suite/index'),
            extensionTestsEnv: {
                UPGRADE_TEST_EXPECTED_VERSION: expectedVersion,
                PYTHON_FOR_TESTS: python,
                REQUIRE_CALCULATOR_SESSION: process.env.REQUIRE_CALCULATOR_SESSION,
                REQUIRE_CORE_V2: process.env.REQUIRE_CORE_V2
            },
            launchArgs: ['--disable-extensions', '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes',
                ...profileArgs]
        })
    } finally {
        fs.rmSync(profile, { recursive: true, force: true })
    }
}

main().catch(error => {
    console.error(error)
    process.exitCode = 1
})
