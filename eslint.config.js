module.exports = [
    {
        ignores: ['.vscode-test/**', '.venv/**']
    },
    {
        files: ['**/*.js'],
        languageOptions: {
            ecmaVersion: 2022,
            sourceType: 'commonjs',
            globals: {
                process: 'readonly',
                __dirname: 'readonly',
                console: 'readonly',
                setTimeout: 'readonly',
                clearTimeout: 'readonly'
            }
        },
        rules: {
            'no-const-assign': 'error',
            'no-this-before-super': 'error',
            'no-undef': 'error',
            'no-unreachable': 'error',
            'no-unused-vars': 'error',
            'constructor-super': 'error',
            'valid-typeof': 'error'
        }
    }
]
