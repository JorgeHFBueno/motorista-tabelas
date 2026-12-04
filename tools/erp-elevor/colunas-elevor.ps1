# Lista a estrutura do backup do Elevor restaurado (banco ElevorBkp no SQL Express), para a análise de estrutura da
# implantação do ERP próprio (The Manuscript, 03_APLICACAO_WEB/24_ERP_IMPLANTACAO.md).
#
# Só lê o catálogo do SQL Server: nomes de tabelas e colunas, tipo, tamanho e quantas linhas cada tabela tem. Nenhuma linha
# de dados é lida nem sai daqui (nem CPF, nem senha de certificado, nem valores). Conexão somente leitura.
#
# Uso, na máquina onde o ElevorBkp está restaurado (a do Samuel, a mesma do scripts/extrair_elevor.ps1 do ERP dele):
#   powershell -NoProfile -ExecutionPolicy Bypass -File colunas-elevor.ps1
#   powershell -NoProfile -ExecutionPolicy Bypass -File colunas-elevor.ps1 -Servidor 'lpc:.\SQLEXPRESS' -Banco ElevorBkp
# Gera colunas-elevor.csv (separado por ;) na Área de Trabalho, com o esquema de cada tabela (o Elevor tem tabelas de mesmo
# nome em esquemas diferentes; as do ERP ficam em dbo).
param(
  [string]$Servidor = 'lpc:.\SQLEXPRESS',   # memória compartilhada, como no extrair_elevor.ps1 (o SQL Express não aceita TCP)
  [string]$Banco = 'ElevorBkp',
  [string]$Saida = (Join-Path ([Environment]::GetFolderPath('Desktop')) 'colunas-elevor.csv')
)
$ErrorActionPreference = 'Stop'

$sql = @'
SELECT c.TABLE_SCHEMA AS esquema,
       c.TABLE_NAME AS tabela,
       ISNULL(n.linhas, 0) AS linhas,
       c.ORDINAL_POSITION AS ordem,
       c.COLUMN_NAME AS coluna,
       c.DATA_TYPE AS tipo,
       c.CHARACTER_MAXIMUM_LENGTH AS tamanho,
       c.IS_NULLABLE AS aceita_nulo
FROM INFORMATION_SCHEMA.COLUMNS c
JOIN INFORMATION_SCHEMA.TABLES t ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME AND t.TABLE_TYPE = 'BASE TABLE'
LEFT JOIN (
  SELECT s.name AS esquema, o.name AS tabela, SUM(p.rows) AS linhas
  FROM sys.objects o JOIN sys.schemas s ON s.schema_id = o.schema_id
  JOIN sys.partitions p ON p.object_id = o.object_id AND p.index_id IN (0, 1)
  WHERE o.type = 'U'
  GROUP BY s.name, o.name
) n ON n.esquema = c.TABLE_SCHEMA AND n.tabela = c.TABLE_NAME
ORDER BY c.TABLE_SCHEMA, c.TABLE_NAME, c.ORDINAL_POSITION
'@

# Data do backup restaurado (histórico de restauração do próprio SQL Server), como no extrair_elevor.ps1.
$sqlBackup = @'
SELECT TOP 1 CONVERT(varchar(19), b.backup_finish_date, 126)
FROM msdb.dbo.restorehistory r JOIN msdb.dbo.backupset b ON b.backup_set_id = r.backup_set_id
WHERE r.destination_database_name = DB_NAME()
ORDER BY r.restore_date DESC
'@

$cn = New-Object System.Data.SqlClient.SqlConnection "Data Source=$Servidor;Integrated Security=SSPI;Initial Catalog=$Banco;Connect Timeout=15;ApplicationIntent=ReadOnly"
$cn.Open()
try {
  $cmd = $cn.CreateCommand()
  $cmd.CommandTimeout = 120
  $cmd.CommandText = $sqlBackup
  $backupDe = $null
  try { $backupDe = $cmd.ExecuteScalar() } catch { $backupDe = $null }

  $cmd.CommandText = $sql
  $tabela = New-Object System.Data.DataTable
  (New-Object System.Data.SqlClient.SqlDataAdapter $cmd).Fill($tabela) | Out-Null

  $linhas = foreach ($r in $tabela.Rows) {
    [pscustomobject]@{
      esquema = $r.esquema; tabela = $r.tabela; linhas = $r.linhas; ordem = $r.ordem; coluna = $r.coluna; tipo = $r.tipo
      tamanho = if ($r.tamanho -is [DBNull]) { '' } else { $r.tamanho }; aceita_nulo = $r.aceita_nulo
    }
  }
  $linhas | Export-Csv -Path $Saida -Delimiter ';' -NoTypeInformation -Encoding UTF8
  $qtdTabelas = ($linhas | ForEach-Object { "$($_.esquema).$($_.tabela)" } | Select-Object -Unique).Count
  Write-Host "Pronto: $Saida"
  Write-Host "$qtdTabelas tabelas, $($linhas.Count) colunas. Backup de: $(if ($backupDe) { $backupDe } else { 'não encontrado no histórico' })"
} finally {
  $cn.Close()
}
