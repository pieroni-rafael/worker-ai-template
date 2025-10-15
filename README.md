# Template Cloudflare Worker com IA

Um template pronto para uso na construção de aplicações com IA no Cloudflare Workers, incluindo integração com OpenAI e Durable Objects.

## Funcionalidades

- 🤖 **Chat com IA** integrado com OpenAI
- 🔄 **Durable Objects** para gerenciamento de estado persistente
- 🚀 **Roteador Hono** para roteamento HTTP rápido
- 🌐 **Suporte CORS** para integração com frontend
- 📦 **Dependências modernas** com o mais recente AI SDK

## Início Rápido

1. **Clone ou copie este template**

2. **Instale as dependências**
   ```bash
   npm install
   ```

3. **Configure seu worker**
   - Atualize o campo `name` no `wrangler.jsonc` para o nome desejado do seu worker
   - Configure sua chave da API OpenAI:
     ```bash
     npx wrangler secret put OPENAI_API_KEY
     ```

4. **Inicie o desenvolvimento**
   ```bash
   npm run dev
   ```

5. **Faça deploy para produção**
   ```bash
   npm run deploy
   ```

## Configuração

### Configuração Obrigatória

1. **Nome do Worker**: Altere o campo `name` no `wrangler.jsonc`
2. **Chave API OpenAI**: Configure usando `npx wrangler secret put OPENAI_API_KEY`
3. **Data de Compatibilidade**: Atualize para a data atual para recursos mais recentes

### Personalização Opcional

- Atualize o nome da classe ChatAgent e binding se necessário
- Adicione variáveis de ambiente na seção `vars` do `wrangler.jsonc`
- Personalize o endpoint de versão no `src/index.js`
- Adicione suas próprias rotas e endpoints

## Endpoints da API

- `GET /` - Verificação de saúde
- `GET /version` - Informações da versão da aplicação
- `POST /chat/:id` - Chat com agente de IA
- `POST /chat/:id/*` - Funcionalidade de chat estendida

## Saiba Mais

- [Documentação Cloudflare Workers](https://developers.cloudflare.com/workers/)
- [Guia Durable Objects](https://developers.cloudflare.com/durable-objects/)
- [Referência API OpenAI](https://platform.openai.com/docs/api-reference)
- [Framework Hono](https://hono.dev/)