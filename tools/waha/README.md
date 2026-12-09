# WAHA: o WhatsApp das Cotações

O número novo das Cotações fica vinculado ao [WAHA](https://waha.devlike.pro/), uma API não oficial do WhatsApp,
aberta e gratuita. Ele roda no PC de automações, dentro do Ubuntu do WSL (decisão de 2026-12-09).

Cuidados:

- O WAHA só atende o próprio PC (`127.0.0.1:3000`). Não abra essa porta na rede nem no roteador:
  [o WAHA pede isso](https://waha.devlike.pro/docs/how-to/security/).
- O `.env` guarda a chave da API e a senha do painel. Ele fica só no PC.
- No celular do chip, não crie passkey. De vez em quando, confira em WhatsApp › Aparelhos conectados se só o WAHA
  aparece.
- O celular precisa ficar ligado e com internet: depois de 14 dias sem uso, o WhatsApp desconecta os aparelhos
  vinculados.

## 1. Preparar o PC (uma vez)

No PowerShell como administrador (o WSL2 precisa da virtualização ligada na BIOS):

```powershell
wsl --install -d Ubuntu
```

Reinicie se ele pedir. Depois abra o Ubuntu e crie o usuário. No Ubuntu:

```bash
cat /etc/wsl.conf
```

O Docker precisa do systemd ([systemd no WSL](https://learn.microsoft.com/windows/wsl/systemd)). Se não aparecer
`systemd=true` abaixo de `[boot]`:

1. No Ubuntu, rode `printf '\n[boot]\nsystemd=true\n' | sudo tee -a /etc/wsl.conf`.
2. No PowerShell, rode `wsl --shutdown`.
3. Abra o Ubuntu de novo.

Depois instale o Docker:

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-v2
sudo systemctl enable --now docker
sudo usermod -aG docker $USER
```

Feche o Ubuntu. No Windows, na conta que fica logada no PC, crie o arquivo `%UserProfile%\.wslconfig` com:

```ini
[general]
instanceIdleTimeout=-1
```

Sem isso, o WSL desliga sozinho quando a janela do Ubuntu fecha
([configuração do WSL](https://learn.microsoft.com/windows/wsl/wsl-config)). Para o WSL subir quando o Windows
entrar, rode no PowerShell, na mesma conta:

```powershell
Set-Content "$([Environment]::GetFolderPath('Startup'))\waha-wsl.cmd" '@wsl.exe -d Ubuntu --exec /bin/true'
```

```powershell
wsl --shutdown
```

O WAHA só volta depois que alguém entra no Windows. Se o PC reinicia com a atualização do Windows e fica na tela de
senha, o WAHA fica parado até alguém entrar.

## 2. Subir o WAHA

Copie esta pasta para o Ubuntu (no Explorador: `\\wsl$\Ubuntu\home\<usuário>\waha`). No Ubuntu:

```bash
cd ~/waha
docker run --rm -v "$(pwd)":/app/env devlikeapro/waha init-waha /app/env
sudo chown "$USER" .env
{ echo; cat .env.example; } >> .env
docker compose up -d
```

O `init-waha` mostra o usuário e a senha do painel e a chave da API. Guarde-os num lugar seguro.

O painel abre no navegador do próprio PC, em http://localhost:3000/dashboard. A documentação da API (Swagger)
abre em http://localhost:3000.

## 3. Teste de vínculo (quando o chip chegar)

Antes do teste, o chip precisa estar no celular dedicado, com o WhatsApp comum (não o Business). Use o número
normalmente por alguns dias e não crie passkey.

1. No painel, crie a sessão `cotacoes` e inicie. Quando o estado for `SCAN_QR_CODE`, abra o QR (ícone da câmera) e
   leia no celular, em WhatsApp › Aparelhos conectados › Conectar aparelho. Se o QR não der, peça um código pelo
   Swagger: `POST /api/cotacoes/auth/request-code` com `{"phoneNumber": "5551999999999"}`. Digite esse código no
   celular.
2. Com o estado em `WORKING`, mande uma mensagem de outro celular para o chip e responda pelo Swagger:
   `POST /api/sendText` com `{"session": "cotacoes", "chatId": "5551999999999@c.us", "text": "Teste"}`. O
   `chatId` é o número do outro celular. Confira que a resposta chega.
3. Rode `docker compose restart`. A sessão deve voltar para `WORKING` sem pedir o QR.
4. Reinicie o PC e entre no Windows. O WAHA deve voltar sozinho.
5. Repita os passos 1 a 3 com o motor de navegador:
   - Primeiro apague a sessão no painel e desconecte o aparelho no celular.
   - No `.env`, troque para `WAHA_IMAGEM=latest` e `WHATSAPP_DEFAULT_ENGINE=WEBJS`.
   - Rode `docker compose up -d`.

Anote para cada motor:

- se vinculou;
- se apareceu `PASSKEY_REQUIRED`, `FAILED` ou o erro 516 no registro (`docker compose logs waha`);
- se voltou sozinho depois de reiniciar.

Se os dois funcionarem, fica o GOWS. Se nenhum funcionar, o plano B é um serviço pago (Whapi.Cloud).
