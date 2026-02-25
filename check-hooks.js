const fs = require('fs');
const path = require('path');

const hooks = ['useEffect', 'useState', 'useRef', 'useCallback'];
const reactImportRegex = /import\s+{[^}]*\b(useEffect|useState|useRef|useCallback)\b[^}]*}\s+from\s+['"]react['"]/;
const reactNamespaceRegex = /import\s+React(,\s*{[^}]*})?\s+from\s+['"]react['"]/;

function scanFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');

  const missing = hooks.filter(hook =>
    content.includes(hook) &&
    !reactImportRegex.test(content) &&
    !reactNamespaceRegex.test(content)
  );

  if (missing.length > 0) {
    console.log(`❌ Missing import(s) in: ${filePath}`);
    console.log(`   ⚠️  Used: ${missing.join(', ')}\n`);
  }
}

function walk(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);

    if (stat.isDirectory()) {
      walk(fullPath);
    } else if (file.endsWith('.tsx') || file.endsWith('.ts')) {
      scanFile(fullPath);
    }
  }
}

console.log('🔍 Scanning for missing React hook imports...\n');
walk(path.resolve(__dirname));
console.log('\n✅ Done.');
