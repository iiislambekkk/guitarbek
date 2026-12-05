import ts from 'typescript-eslint'
import hooks from 'eslint-plugin-react-hooks'
export default [{ignores:['dist/**','android/**','playwright-report/**','test-results/**','**/.wrangler/**']},...ts.configs.recommended,{files:['**/*.tsx'],plugins:{'react-hooks':hooks},rules:hooks.configs.recommended.rules}]
