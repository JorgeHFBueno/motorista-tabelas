# Puxada bruta dos Cadastros base (The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md): extrai do backup do Elevor restaurado
# (ElevorBkp no SQL Express) todas as colunas das tabelas de tabelas-360.json, um arquivo por tabela (JSON Lines: uma linha por
# registro), para o importar-360.ts gravar nas coleções 360-*. Só lê: conexão somente leitura, só SELECT.
#
# ATENÇÃO: os arquivos saem com todas as colunas em claro, inclusive as sensíveis (CPF, senhas de certificado, tokens). Quem cifra é
# o importar-360.ts, na gravação. Leve a pasta só por meio privado (pendrive ou pasta pessoal), não a deixe em pasta compartilhada e
# apague-a depois da importação.
#
# Uso, na máquina onde o ElevorBkp está restaurado (a mesma do colunas-elevor.ps1), com tabelas-360.json na mesma pasta do script:
#   powershell -NoProfile -ExecutionPolicy Bypass -File extrair-360.ps1
#   powershell -NoProfile -ExecutionPolicy Bypass -File extrair-360.ps1 -Modulo financeiro
#   powershell -NoProfile -ExecutionPolicy Bypass -File extrair-360.ps1 -Modulo comercial
#   powershell -NoProfile -ExecutionPolicy Bypass -File extrair-360.ps1 -Modulo producao
# Sem -Modulo, extrai as tabelas dos Cadastros base (as sem "modulo" em tabelas-360.json); com -Modulo, só as daquele módulo
# (2026-12-08: financeiro; 2026-12-16: comercial, que inclui Estoques; 2026-12-17: producao), na pasta elevor-360-<modulo>.
# Gera a pasta elevor-360 na Área de Trabalho: <tabela>.jsonl e _manifesto.json (data do backup, linhas e colunas de cada tabela).
param(
  [string]$Servidor = 'lpc:.\SQLEXPRESS',
  [string]$Banco = 'ElevorBkp',
  [string]$Modulo = '',
  [string]$Saida = (Join-Path ([Environment]::GetFolderPath('Desktop')) $(if ($Modulo) { "elevor-360-$Modulo" } else { 'elevor-360' }))
)
$ErrorActionPreference = 'Stop'
$inv = [Globalization.CultureInfo]::InvariantCulture

$lista = Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot 'tabelas-360.json') | ConvertFrom-Json
$tabelas = @($lista.tabelas | Where-Object { if ($Modulo) { $_.modulo -eq $Modulo } else { -not $_.modulo } })
if (-not $tabelas.Count) { throw "Nenhuma tabela do módulo '$Modulo' em tabelas-360.json." }
New-Item -ItemType Directory -Force -Path $Saida | Out-Null

function Texto-Json([string]$s) {
  $sb = New-Object System.Text.StringBuilder ($s.Length + 2)
  [void]$sb.Append('"')
  foreach ($ch in $s.ToCharArray()) {
    switch ($ch) {
      '"' { [void]$sb.Append('\"') }
      '\' { [void]$sb.Append('\\') }
      "`n" { [void]$sb.Append('\n') }
      "`r" { [void]$sb.Append('\r') }
      "`t" { [void]$sb.Append('\t') }
      default {
        if ([int]$ch -lt 32) { [void]$sb.Append(('\u{0:x4}' -f [int]$ch)) } else { [void]$sb.Append($ch) }
      }
    }
  }
  [void]$sb.Append('"')
  $sb.ToString()
}

function Valor-Json($v) {
  if ($v -is [DBNull] -or $null -eq $v) { return 'null' }
  if ($v -is [bool]) { if ($v) { return 'true' } else { return 'false' } }
  if ($v -is [byte[]]) { return (Texto-Json ([Convert]::ToBase64String($v))) }
  if ($v -is [datetime]) { return (Texto-Json ($v.ToString('yyyy-MM-ddTHH:mm:ss.fff', $inv))) }
  if ($v -is [byte] -or $v -is [int16] -or $v -is [int32] -or $v -is [int64] -or $v -is [decimal] -or $v -is [double] -or $v -is [single]) {
    return ([System.Convert]::ToString($v, $inv))
  }
  return (Texto-Json ([System.Convert]::ToString($v, $inv)))
}

$cn = New-Object System.Data.SqlClient.SqlConnection "Data Source=$Servidor;Integrated Security=SSPI;Initial Catalog=$Banco;Connect Timeout=15;ApplicationIntent=ReadOnly"
$cn.Open()
$manifesto = [ordered]@{ origem = "SQL Server $Servidor / $Banco"; extraido_em = (Get-Date).ToString('yyyy-MM-ddTHH:mm:ss'); backup_de = $null; tabelas = [ordered]@{} }
try {
  $cmd = $cn.CreateCommand()
  $cmd.CommandTimeout = 600
  $cmd.CommandText = "SELECT TOP 1 CONVERT(varchar(19), b.backup_finish_date, 126) FROM msdb.dbo.restorehistory r JOIN msdb.dbo.backupset b ON b.backup_set_id = r.backup_set_id WHERE r.destination_database_name = DB_NAME() ORDER BY r.restore_date DESC"
  try { $manifesto.backup_de = $cmd.ExecuteScalar() } catch { }

  $utf8 = New-Object System.Text.UTF8Encoding $false
  foreach ($t in $tabelas) {
    $nome = [string]$t.tabela
    if ($nome -notmatch '^[A-Za-z0-9_]+$') { throw "Nome de tabela inválido: $nome" }
    $cmd.CommandText = "SELECT * FROM dbo.[$nome]"
    $leitor = $cmd.ExecuteReader()
    $colunas = @(for ($i = 0; $i -lt $leitor.FieldCount; $i++) { $leitor.GetName($i) })
    $tipos = @(for ($i = 0; $i -lt $leitor.FieldCount; $i++) { $leitor.GetDataTypeName($i) })
    $chaves = @($colunas | ForEach-Object { Texto-Json $_ })
    $arquivo = New-Object System.IO.StreamWriter((Join-Path $Saida "$nome.jsonl"), $false, $utf8)
    $n = 0
    try {
      while ($leitor.Read()) {
        $partes = New-Object 'System.Collections.Generic.List[string]' $colunas.Count
        for ($i = 0; $i -lt $colunas.Count; $i++) { $partes.Add($chaves[$i] + ':' + (Valor-Json $leitor.GetValue($i))) }
        $arquivo.WriteLine('{' + [string]::Join(',', $partes) + '}')
        $n++
      }
    } finally { $arquivo.Close(); $leitor.Close() }
    $manifesto.tabelas[$nome] = [ordered]@{ linhas = $n; colunas = $colunas; tipos = $tipos }
    Write-Host ("{0,-45} {1,7} linhas" -f $nome, $n)
  }
} finally { $cn.Close() }

[IO.File]::WriteAllText((Join-Path $Saida '_manifesto.json'), ($manifesto | ConvertTo-Json -Depth 5), $utf8)
Write-Host "Pronto: $Saida ($($tabelas.Count) tabelas). Backup de: $(if ($manifesto.backup_de) { $manifesto.backup_de } else { 'não encontrado no histórico' })"
