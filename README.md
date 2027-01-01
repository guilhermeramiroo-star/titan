# TITAN — Training Evolution

App web instalável (PWA) para iPhone. Sem conta, sem servidor, sem mensalidade.

## Instalar no iPhone (GitHub Pages, gratuito)
1. Em github.com, crie uma conta e um repositório **público** chamado `titan`.
2. No iPhone, abra o app Arquivos e toque no `titan.zip` para descompactar.
3. No Safari, no repositório: **Add file > Upload files**, escolha **todos** os arquivos da pasta e toque em **Commit changes**.
4. **Settings > Pages**: em Source escolha *Deploy from a branch*, branch `main`, pasta `/ (root)`, e salve.
5. Após alguns minutos, abra `https://SEU-USUARIO.github.io/titan/` no Safari.
6. **Compartilhar > Adicionar à Tela de Início**.

Use sempre o ícone da Tela de Início: os dados dele são separados dos da aba do Safari.
Abra uma vez com internet antes de usar offline.

## Backup
- **Perfil > Exportar backup** e salve no iCloud Drive (Salvar em Arquivos). Faça toda semana.
- **Restaurar backup** mescla sem duplicar e sem apagar. Um registro excluído volta se estiver no backup.
- Apagar os dados do Safari, remover o app ou mudar o endereço do site pode apagar ou esconder o histórico. Exporte antes.

## Funcionalidades
- **Início:** treino do dia, próxima atividade, semana, frequência, peso e meta, recordes, histórico, força.
- **Treino:** escolha da atividade e da ficha por data, imagens, carga anterior e sugerida, séries salvas ao tocar em ✓, observações, cronômetro.
- **Evolução:** gráficos de carga, repetições e volume, recorde, 1RM estimado, semana e mês, histórico.
- **Atividades:** corrida (ritmo, meta, gráficos), Muay Thai, lutas e outras.
- **Perfil:** peso, meta, backup, CSV.
- **Cofre:** renda mensal fixa + renda extra do mês, contas a pagar (com aviso de atraso), despesas do dia a dia por categoria, compras planejadas por prioridade, metas de economia com depósitos (já vem com "Meta 2027" de R$ 15.000 e "Reserva" de R$ 3.000) e resumo do mês.
- **Obrigações:** lista de afazeres com categoria, prioridade e prazo opcional; já vem com algumas sugestões a partir do que você me contou (edite ou exclua o que não fizer mais sentido).
- **Perfis (em Perfil):** cada perfil guarda seus próprios dados neste aparelho, sem login — útil se outra pessoa da casa (como o Gustavo) também quiser usar o TITAN aqui, sem misturar os dados.
- **Sugestões por regras locais (`coach.js`):** sobe a carga ao atingir o topo das repetições; reduz 10% após 3 sessões sem evoluir; avisa sobre recuperação, volume alto e semana leve. Uma IA externa pode substituir este módulo no futuro; não há nenhuma hoje.

## Limitações
- Sem sincronização na nuvem (Supabase não foi incluído).
- O cronômetro pode não tocar com a tela bloqueada ou o app em segundo plano; o modo silencioso pode calar o som.
- Usa IndexedDB (não SQLite) e JavaScript (não React Native/TypeScript).
- No GitHub Pages gratuito, o site e o código são públicos; seus registros não são enviados.
- A meta de 5 km compara o ritmo de corridas com 5 km ou mais.

## Estrutura (uma pasta só, para facilitar o envio pelo celular)
| Arquivo | Função |
|---|---|
| index.html, styles.css | interface |
| app.js | telas e ações |
| plan.js | ficha de treino (edite para mudar exercícios; não altere os `id`) |
| coach.js | regras de sugestão |
| db.js | banco local, backup e restauração |
| sw.js, manifest.webmanifest | offline e instalação |
| *.jpg, icon-*.png | imagens |
| test_app.py | teste automatizado |

## Executar no computador
`python -m http.server 8000` e abra `http://localhost:8000`.

## Atualizar
No GitHub, abra o repositório e use **Add file → Upload files** para enviar só os arquivos novos ou alterados (eles substituem os antigos pelo nome). Depois do commit, feche o TITAN pela Tela de Início e abra de novo duas vezes — a segunda vez carrega a versão nova. Os dados são mantidos.

## Imagens
free-exercise-db (https://github.com/yuhonas/free-exercise-db), domínio público (Unlicense).
