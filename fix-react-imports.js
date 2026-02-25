const fs = require('fs');
const path = require('path');

const dirPath = './'; // adjust to your components folder if needed
const hooks = ['useEffect', 'useState', 'useRef', 'useCallback', 'useMemo'];

function fixFile(filePath) {
  let code = fs.readFileSync(filePath, 'utf8');
  const usesHooks = hooks.filter(hook => new RegExp(`\\b${hook}\\b`).test(code));
  const hasReactImport = code.includes("import React");
  const hasHookImports = /import\s+{[^}]*\b(useEffect|useState|useRef|useCallback|useMemo)\b[^}]*}\s+from\s+'react'/.test(code);

  // Build correct import line
  let newImport = `import React${usesHooks.length ? ', { ' + usesHooks.join(', ') + ' }' : ''} from 'react';`;

  // Fix import
  if (!hasReactImport) {
    code = newImport + '\n' + code;
  } else {
    code = code.replace(/import\s+React[^;]*;/, newImport);
  }

  fs.writeFileSync(filePath, code, 'utf8');
  console.log(`✔ Fixed: ${filePath}`);
}

function processDirectory(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      processDirectory(fullPath);
    } else if (entry.isFile() && entry.name.endsWith('.tsx')) {
      fixFile(fullPath);
    }
  }
}

processDirectory(dirPath);
