# Migração do servidor FTV1

- [ ] Mapear as funções e os estados da simulação original, sem alterar o frontend.
- [ ] Implementar movimentação, pulo, limites e colisões dos quatro atletas, com testes.
- [ ] Implementar saque, contatos, três toques, shark, bloqueio e defesa de emergência, com testes.
- [ ] Implementar posicionamento e decisões da CPU por dificuldade, com testes.
- [ ] Validar uma partida completa (simulação CPU ok; falta teste com 4 jogadores conectados e comandos humanos).
- [ ] Revisar o escopo: nenhuma integração com frontend nem mudança no multiplayer atual.

## Validação de rede retomada

- [x] Revisar mecânicas e executar quatro clientes, comandos, desconexão/CPU, retorno e revanche (recusa de retorno confirmada, não implementado).
- [x] Executar compilação e todos os testes via npm test; registrar limitações reais em server/test/VALIDATION.md.
- [x] Salvar testes e relatório em commit, sem alterar jogo, multiplayer antigo ou Render.
- [ ] Retorno funcional após desconexão: depende de uma etapa autorizada para implementar reconexão; esta etapa preservou a lógica atual.
