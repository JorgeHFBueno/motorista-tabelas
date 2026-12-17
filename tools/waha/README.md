# WhatsApp das Cotações: WAHA e ponte

Roteiro para instalar no PC de automações. Dois programas rodam no Docker, dentro do Ubuntu do WSL, e sobem sozinhos com o
Windows, mesmo sem ninguém logado:

- `waha`: o WhatsApp do número das Cotações ([WAHA](https://waha.devlike.pro/), uma API não oficial, aberta e gratuita).
  Só o próprio PC acessa.
- `ponte`: grava no Firebase as mensagens que chegam (texto, fotos e PDFs) e entrega as respostas que o sistema põe na
  fila. O código está em `ponte/`.

Cuidados:

- Não abra a porta 3000 na rede nem no roteador ([o WAHA pede isso](https://waha.devlike.pro/docs/how-to/security/)).
- O `.env` e o `.env.ponte` guardam chaves. Ficam só no PC: nada de git, e-mail ou conversa.
- Não rode `wsl --shutdown`: ele derruba o WhatsApp até o próximo reinício. Se rodar, veja o passo 5.
- No celular do chip, não crie passkey. O celular fica ligado e com internet: depois de 14 dias sem uso, o WhatsApp desconecta
  o WAHA.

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
2. No PowerShell, rode `wsl --shutdown`. Aqui pode, porque nada está rodando ainda.
3. Abra o Ubuntu de novo.

Depois instale o Docker:

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-v2
sudo systemctl enable --now docker
sudo usermod -aG docker $USER
```

Feche e abra o Ubuntu (para o `docker` funcionar sem `sudo`).

Para o WSL subir com o Windows, mesmo sem ninguém logado, crie uma tarefa agendada. Rode no PowerShell como administrador, na
mesma conta do Windows que instalou o Ubuntu:

```powershell
$acao = New-ScheduledTaskAction -Execute "$env:WINDIR\System32\wsl.exe" -Argument '-d Ubuntu -u root sleep infinity'
$noBoot = New-ScheduledTaskTrigger -AtStartup
$noBoot.Delay = 'PT1M'
$cada5min = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)
$conta = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType S4U -RunLevel Highest
$config = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName 'WAHA (WSL)' -Action $acao -Trigger $noBoot, $cada5min -Principal $conta -Settings $config
Start-ScheduledTask -TaskName 'WAHA (WSL)'
```

A tarefa deixa o Ubuntu ligado (o `sleep infinity` não gasta CPU). Ela roda sem janela e sem limite de tempo, e não guarda
senha. O systemd sobe o Docker, e o Docker sobe o WAHA e a ponte.

A tarefa tem dois gatilhos: um no boot e outro a cada 5 minutos. O de 5 minutos cobre o caso em que o Ubuntu cai com o
PC ligado, como em 2026-12-12, quando o Windows Update atualizou o WSL e a ponte ficou fora do ar até alguém religar. Se a
tarefa já está rodando, o disparo é ignorado (`IgnoreNew`).

Numa tarefa criada antes de 2026-12-17, só com o gatilho do boot, acrescente o de 5 minutos (PowerShell como administrador):

```powershell
$noBoot = New-ScheduledTaskTrigger -AtStartup
$noBoot.Delay = 'PT1M'
$cada5min = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)
Set-ScheduledTask -TaskName 'WAHA (WSL)' -Trigger $noBoot, $cada5min
```

## 2. Subir o WAHA

Copie esta pasta para o Ubuntu (no Explorador: `\\wsl$\Ubuntu\home\<usuário>\waha`). No Ubuntu:

```bash
cd ~/waha
docker run --rm -v "$(pwd)":/app/env devlikeapro/waha init-waha /app/env
sudo chown "$USER" .env
{ echo; cat .env.example; } >> .env
touch .env.ponte
docker compose up -d waha
```

O `init-waha` mostra o usuário e a senha do painel e a chave da API. Guarde-os num lugar seguro.

O painel abre no navegador do próprio PC, em http://localhost:3000/dashboard. A documentação da API (Swagger) abre em
http://localhost:3000.

## 3. Vincular o número (quando o chip chegar)

Antes de vincular, o chip precisa estar no celular, com o WhatsApp comum (não o Business). Use o número normalmente por
alguns dias e não crie passkey.

1. No painel, crie a sessão com o nome exato `cotacoes` e inicie. Quando o estado for `SCAN_QR_CODE`, abra o QR (ícone da
   câmera) e leia no celular, em WhatsApp › Aparelhos conectados › Conectar aparelho. Se o QR não der, peça um código pelo
   Swagger: `POST /api/cotacoes/auth/request-code` com `{"phoneNumber": "55519…"}` (o número do chip). Digite esse código no
   celular.
2. Com o estado em `WORKING`, mande uma mensagem de outro celular para o chip e responda pelo Swagger:
   `POST /api/sendText` com `{"session": "cotacoes", "chatId": "55519…@c.us", "text": "Teste"}`. O `chatId` é o número do
   outro celular. Confira que a resposta chega.
3. Rode `docker compose restart waha`. A sessão deve voltar para `WORKING` sem pedir o QR.

Se não vincular, por exemplo com `PASSKEY_REQUIRED`, `FAILED` ou o erro 516 no registro (`docker compose logs waha`), tente o
motor de navegador:

1. Apague a sessão no painel.
2. No `.env`, troque para `WAHA_IMAGEM=latest` e `WHATSAPP_DEFAULT_ENGINE=WEBJS`.
3. Rode `docker compose up -d waha`.
4. Repita os passos de 1 a 3.

Avise o Jorge do que aconteceu com cada motor.

## 4. Ligar a ponte (quando o Jorge mandar a chave)

A ponte entra no Firebase com uma chave `cmpr_`, que o Jorge cria em Cadastros › APIs, seção Compras. No Ubuntu, abra o
arquivo com `nano ~/waha/.env.ponte`, escreva a linha `COMPRAS_CHAVE=cmpr_…` com a chave inteira e salve (Ctrl+O, Enter,
Ctrl+X). Assim a chave não fica no histórico do terminal. Depois:

```bash
cd ~/waha
docker compose up -d --build
docker compose logs -f ponte
```

No registro devem aparecer "Entrou no Firebase." e "Ponte esperando o WAHA.". Se aparecer "A comprasApi recusou a entrada",
a chave está errada ou foi revogada: fale com o Jorge.

## 5. Conferir e manter

- Ver o que está rodando: `docker compose ps`. `waha` e `ponte` devem estar `Up`.
- Registros: `docker compose logs --tail 100 waha` e `docker compose logs --tail 100 ponte`. A ponte registra só ids e
  estados, sem o texto das mensagens.
- Reiniciar o PC: depois de uns 2 minutos, `wsl -l -v` (no PowerShell) mostra o Ubuntu `Running`, e o `docker compose ps`
  mostra os dois `Up`.
- Se alguém rodou `wsl --shutdown`, ou o Windows Update atualizou o WSL: a tarefa religa o Ubuntu em até 5 minutos.
  Para não esperar, rode no PowerShell `Start-ScheduledTask -TaskName 'WAHA (WSL)'`.
- Ponte sem sinal: na WEB, em Compras › Cotações, aba Conversas, o selo **Sem sinal do PC** aparece quando a ponte fica mais
  de 15 minutos sem gravar. Confira `wsl -l -v` e `docker compose ps`.
- Atualizar a ponte (quando o Jorge mandar uma versão nova desta pasta): copie os arquivos por cima, sem apagar `.env`,
  `.env.ponte` e `sessions/`, e rode `docker compose up -d --build ponte`.
