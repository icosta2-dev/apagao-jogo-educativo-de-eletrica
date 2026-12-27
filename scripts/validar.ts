import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { montarCatalogo } from '../src/regras/catalogo.ts';
import { BAIRROS } from '../src/regras/catalogo.ts';

const raiz = join(import.meta.dirname, '..');

function lerPasta(pasta: string): Record<string, string> {
  return Object.fromEntries(
    readdirSync(join(raiz, pasta), { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile() && f.name.endsWith('.json') && f.name !== 'fase.schema.json')
      .map((f) => join(f.parentPath, f.name))
      .map((caminho) => [relative(raiz, caminho), readFileSync(caminho, 'utf8')]),
  );
}

const esquema = JSON.parse(readFileSync(join(raiz, 'fases/fase.schema.json'), 'utf8'));
const { fases, chamados, problemas } = montarCatalogo(lerPasta('fases'), lerPasta('chamados'), esquema);

for (const f of fases) {
  const bairro = BAIRROS.find((b) => b.id === f.bairro)?.nome;
  console.log(`  certo  ${bairro} ${f.ordem ?? '?'}: ${f.titulo}`);
}
console.log(`  certo  ${chamados.size} chamados rápidos`);
for (const { arquivo, erros } of problemas) {
  console.log(`\n  ERRO   ${arquivo}`);
  for (const erro of erros) console.log(`         - ${erro}`);
}
console.log(problemas.length ? `\n${problemas.length} arquivo(s) com erro.` : '\nTudo certo.');
process.exitCode = problemas.length ? 1 : 0;
