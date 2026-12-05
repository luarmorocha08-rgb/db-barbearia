# Barbearia DB — Plataforma digital

Site público com agendamento online + painel administrativo completo (agenda, CRM, financeiro, notificações e fidelização).

- **Site:** `http://localhost:3000`
- **Painel:** `http://localhost:3000/admin`

## Publicar na Vercel

1. Na Vercel: **Add New → Project** e importe o repositório `db-barbearia`. Os ajustes de build vêm do `vercel.json`, então não precisa mudar nada.
2. No projeto, aba **Storage**:
   - **Neon (Postgres)** pelo Marketplace → *Connect*. Isso cria a variável `DATABASE_URL`.
   - **Blob** → *Create* → *Connect*. Isso cria `BLOB_READ_WRITE_TOKEN`, usado para fotos, logo e comprovantes.
3. Em **Settings → Environment Variables**, adicione:
   - `ADMIN_EMAIL` e `ADMIN_PASSWORD` (mín. 8 caracteres): o proprietário é criado no primeiro acesso;
   - `CRON_SECRET`: um texto aleatório longo, que protege a tarefa diária;
   - `SEED_DEMO=1` (opcional): cria dados demonstrativos se o banco estiver vazio.
4. Faça o **Redeploy**. As tabelas são criadas sozinhas na primeira requisição. Depois disso, entre em `/admin`.

Como funciona na Vercel:
- O site estático (`public/`) é servido pela CDN.
- A API Express roda como função em `api/index.js`.
- Uma tarefa diária (Vercel Cron, 06:00 de Brasília) gera as despesas recorrentes e limpa sessões expiradas.
- Os alertas de atraso são calculados na hora, sempre que o painel consulta (a cada 30 s), então não dependem do cron.
- Uploads aceitam até 4 MB, que é o limite de corpo de requisição da Vercel.

## Rodar localmente

Requisito: **Node.js 20+**. Sem `DATABASE_URL`, o app usa o **PGlite** (Postgres embutido, salvo em `./data/pglite`). Sem `BLOB_READ_WRITE_TOKEN`, os arquivos ficam em `./uploads`.

```bash
npm install
npm run seed                 # dados DEMONSTRATIVOS (opcional)
npm run create-admin -- voce@email.com "SuaSenhaForte" "Seu nome"
npm start                    # http://localhost:3000  e  /admin
```

Para usar o banco da Vercel localmente, coloque a `DATABASE_URL` do Neon no ambiente antes de rodar os comandos acima.

## O que tem

**Área do cliente**
- Hero animado, manifesto, serviços com preço e duração, galeria com filtros e visualização ampliada (fotos reais do Instagram da barbearia).
- Agendamento em 4 passos: serviço → profissional (ou “sem preferência”) → data e horário livres → dados. Gera um código (`DB-XXXXXX`).
- “Meu horário”: o cliente consulta com código + telefone. Ele pode reagendar ou cancelar sozinho até X horas antes do horário. Dentro desse prazo, o pedido vai para aprovação no painel.

**Painel (com login)**
- **Dashboard:** faturamento do dia, da semana e do mês; despesas, custos, lucro, ticket médio e status dos agendamentos. Gráficos interativos com filtros: hoje, 7 dias, 30 dias, este mês, mês anterior e período personalizado.
- **Agenda:** visualizações em lista, dia (uma coluna por profissional), semana e mês. Clique num horário vazio para agendar. Tem filtros, os 7 status, reagendamento e aprovação de pedidos dos clientes. Ao concluir, o pagamento é registrado.
- **Clientes (CRM):** histórico, último corte, serviços favoritos, total gasto, frequência e próximo horário. Segmentos: frequentes, novos e inativos.
- **Financeiro:** receitas (pagamentos) e despesas/custos com categoria, recorrência e comprovante. Análises e exportação em **PDF** e **Excel**.
- **Notificações e fidelização:** alertas de atraso com tolerância configurável e botão de WhatsApp. Lista de inativos (20/30/45/60 dias ou personalizado) e campanhas de recuperação.
- **Serviços & galeria:** cadastro de serviços e preços, profissionais e fotos da galeria.
- **Configurações:** dados da barbearia, logotipo, horários e intervalos, feriados e folgas, regras, modelos de mensagem, usuários e permissões, e remoção dos dados de demonstração.

## Regras de negócio importantes

- **Faturamento = soma dos pagamentos registrados.** Agendamento não pago não entra no faturamento.
- **Lucro líquido = Faturamento − Despesas − Custos operacionais.**
- **Sem conflitos de horário:** a verificação roda dentro de uma transação. Ela respeita a duração do serviço, o expediente, os intervalos, as folgas e a antecedência mínima.
- **Atraso não é falta:** o sistema alerta, mas o status só muda quando a equipe muda.
- **Campanhas:** só recebem mensagem os clientes que deram consentimento (checkbox no agendamento ou no cadastro). Há carência entre contatos e cada contato fica registrado, para evitar mensagens duplicadas.
- **Permissões:** os papéis são Proprietário (acesso total), Gerente (tudo, exceto configurações e usuários) e Profissional (só a própria agenda, clientes e notificações, **sem acesso ao financeiro**). Tudo é validado no servidor.

## WhatsApp

Sem configuração, o sistema funciona assim:
- notificações internas no painel;
- botões que abrem o WhatsApp com a mensagem pronta (cada contato fica registrado);
- na tela de confirmação, o cliente pode enviar o agendamento para o WhatsApp da barbearia.

Para envio automático pela **WhatsApp Business Cloud API** (Meta), defina no servidor:

```
WHATSAPP_TOKEN=...
WHATSAPP_PHONE_ID=...
```

A Meta exige **modelos aprovados** para mensagens fora da janela de 24h de conversa. Cadastre os modelos e informe os nomes em `WHATSAPP_TEMPLATE_CONFIRMACAO` e `WHATSAPP_TEMPLATE_REATIVACAO`. Veja `.env.example`.

## Dados demonstrativos

`npm run seed` cria clientes, agendamentos, pagamentos, despesas, serviços e profissionais **fictícios**, todos marcados como demo. O painel mostra um aviso enquanto eles existirem. Para preparar o sistema para operar de verdade:
1. cadastre seus serviços, preços e profissionais reais;
2. vá em **Configurações → Dados demonstrativos → Remover**.

As fotos da galeria são trabalhos reais da barbearia e continuam no sistema.

## Segurança

Medidas implementadas:
- senhas com scrypt;
- sessão em cookie `httpOnly` + `SameSite=Strict` (e `Secure` em produção);
- limite de tentativas de login e de agendamentos por IP, guardado no banco e valendo para todas as instâncias;
- reservas serializadas com lock no Postgres, o que impede dois agendamentos no mesmo horário mesmo em requisições simultâneas;
- validação de todos os dados no servidor;
- escrita na API só com JSON/multipart e verificação de origem;
- cabeçalhos de segurança (CSP, X-Frame-Options e outros);
- comprovantes de despesa servidos apenas para usuários com acesso ao financeiro.

## Produção

- **Backup:** o Neon guarda histórico e permite restaurar o banco. Os arquivos ficam no Vercel Blob.
- Nunca coloque segredos no código: use as variáveis de ambiente da Vercel.

## Estrutura

```
api/index.js          função serverless da Vercel (reaproveita server/app.js)
vercel.json           build, rotas, cron diário e cabeçalhos de segurança
scripts/              build (fontes/Chart.js), seed e criação de admin
server/
  app.js              app Express, segurança, rota do cron
  index.js            servidor local
  db.js               Postgres (Neon) / PGlite local, esquema e configurações
  lib/storage.js      uploads: Vercel Blob ou disco local
  routes/public.js    API pública (info, horários, agendar, consultar/alterar)
  routes/admin.js     API do painel (todas as rotas autenticadas)
  lib/availability.js cálculo de horários e prevenção de conflitos
  lib/notify.js       WhatsApp, notificações, detecção de atraso, recorrências
  lib/reports.js      métricas, PDF e Excel
  seed.js             dados demonstrativos
public/
  index.html, js/site.js, css/site.css     site do cliente
  admin/index.html, js/admin.js, css/admin.css  painel
  js/ui.js, css/base.css                   componentes e design tokens
```
