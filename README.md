# Multiplayer do FUTEVOLEIPRO

O Lovable hospeda a tela e os modelos. Uma instância do servidor Colyseus no Render roda a física a 60 Hz e envia mudanças de estado até 30 vezes por segundo. Os quatro jogadores têm o mesmo papel na simulação. Quem cria a sala escolhe quando começar e pedir revanche. Os códigos desta versão têm seis caracteres.

## Publicar a partir do ZIP

1. Extraia a pasta e atualize os arquivos no repositório GitHub conectado ao jogo no Lovable. O arquivo render.yaml deve ficar ao lado das pastas server e public, na raiz do repositório. Guarde a revisão anterior para poder voltar.
2. No Render, escolha New → Blueprint, selecione esse mesmo repositório e confira a criação do serviço ftv1-server. O arquivo render.yaml usa o plano gratuito e a raiz do repositório para dar acesso às regras compartilhadas em public. Se você já tem um serviço, atualize o existente com os comandos desse arquivo.
3. Quando o serviço estiver Live, copie a URL HTTPS exibida pelo Render. Abra essa URL com /health no final e confira a resposta ok.
4. Em public/ftv/js/online-config.js, entre as aspas de window.FTV_SERVER_URL, cole a URL base real, sem /health. Salve no repositório e publique no Lovable.
5. Abra o jogo em dois aparelhos com redes diferentes. Crie uma sala e entre com o código. Teste os dois lados, incluindo saque, pulo, levantamento (F), ataque (Shift), pingo/defesa (Ctrl), mira Q/E, pausa e revanche. Observe o ping em cada aparelho. Saia pelo aparelho que criou a sala para verificar se o segundo continua na partida.
6. A configuração de origens já inclui https://ftvpro.lovable.app. Se usar um domínio novo, adicione a origem HTTPS exata em ALLOWED_ORIGINS no Render e aplique a mudança. Todos os jogadores devem abrir a mesma versão publicada.

## Teste local

Com Node 22 atualizado, dentro de server execute npm install --include=dev, npm run build e npm test. Depois use npm start. Na raiz do projeto, sirva a pasta public (por exemplo python -m http.server 8000 --directory public) e abra http://localhost:8000/ftv/ em dois navegadores. Com a configuração de URL vazia, localhost usa a porta 2567. O modo solo pode ser aberto sem o servidor. O cliente Colyseus 0.16.22 é carregado ao entrar no online.

## Limites desta versão

Uma vaga desconectada passa para a CPU. Reentrar na partida em andamento ainda não é suportado. Salas vivem na memória de uma instância e terminam quando ela reinicia. Use a medição de ping dos dois aparelhos para avaliar a região de hospedagem. O registro antigo em test/VALIDATION.md descreve a versão anterior à integração da interface.
