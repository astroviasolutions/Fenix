/**
 * Backup diário do sistema da Fenix → Google Drive.
 * Rode na conta Google da Fenix (script.google.com → Novo projeto → cole este arquivo).
 *
 * Configuração (Configurações do projeto → Propriedades do script):
 *   BACKUP_URL   = https://ekmnnlxyehejefzhqakx.supabase.co/functions/v1/backup
 *   BACKUP_TOKEN = o valor de:  select chave from privado.backup_config;  (SQL Editor do Supabase)
 *
 * Depois, execute UMA vez a função `instalar` (autoriza Drive/e-mail e cria o gatilho diário).
 * Teste com `fazerBackup`. O arquivo cai na pasta "Backup Fenix" do Drive, um por dia;
 * os 60 mais recentes ficam, os mais antigos vão para a lixeira.
 */
const PASTA = 'Backup Fenix';
const MANTER = 60;

function fazerBackup() {
  const p = PropertiesService.getScriptProperties();
  const url = p.getProperty('BACKUP_URL'), token = p.getProperty('BACKUP_TOKEN');
  if (!url || !token) throw new Error('Faltam BACKUP_URL e BACKUP_TOKEN nas propriedades do script.');
  try {
    const r = UrlFetchApp.fetch(url, { method: 'post', headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('HTTP ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
    const txt = r.getContentText();
    const dados = JSON.parse(txt);                                  // garante que veio JSON válido
    const n = Object.values(dados.tabelas).reduce((t, a) => t + a.length, 0);
    const nome = 'fenix-backup-' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd') + '.json';
    const pasta = pastaBackup_();
    const antigos = pasta.getFilesByName(nome);
    while (antigos.hasNext()) antigos.next().setTrashed(true);      // refazer no mesmo dia substitui
    pasta.createFile(nome, txt, 'application/json');
    limpar_(pasta);
    console.log('Backup ok: ' + nome + ' · ' + n + ' linhas');
  } catch (e) {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'FALHA no backup do sistema Fenix', String(e));
    throw e;
  }
}

function pastaBackup_() {
  const it = DriveApp.getFoldersByName(PASTA);
  return it.hasNext() ? it.next() : DriveApp.createFolder(PASTA);
}

function limpar_(pasta) {
  const arqs = [];
  const it = pasta.getFiles();
  while (it.hasNext()) { const f = it.next(); if (/^fenix-backup-\d{4}-\d{2}-\d{2}\.json$/.test(f.getName())) arqs.push(f); }
  arqs.sort((a, b) => b.getName().localeCompare(a.getName()));
  arqs.slice(MANTER).forEach((f) => f.setTrashed(true));
}

/** Rode uma vez: cria o gatilho diário (por volta das 3h) e faz o primeiro backup. */
function instalar() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'fazerBackup').forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('fazerBackup').timeBased().everyDays(1).atHour(3).inTimezone('America/Sao_Paulo').create();
  fazerBackup();
}
