param([switch]$WithLlm,[switch]$PublicDns,[ValidateRange(1024,65535)][int]$OllamaPort=11436)
$ErrorActionPreference='Stop'
$labRoot=Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$labUrl="http://127.0.0.1:$OllamaPort"
try {
 try {$labTags=Invoke-RestMethod -Uri "$labUrl/api/tags" -TimeoutSec 5} catch {throw "Ollama no responde en $labUrl. Comprueba el puerto de Ollama y usa -OllamaPort para indicarlo."}
 $labCorpus=Get-Content -LiteralPath (Join-Path $labRoot 'outputs/search-sample-v2/active-vectors.json') -Raw | ConvertFrom-Json
 $labEmbedding=@($labTags.models | Where-Object { $_.name -eq $labCorpus.model.model -and $_.digest -eq $labCorpus.model.digest })
 if($labEmbedding.Count -ne 1){throw 'El modelo de embeddings instalado no coincide con el corpus aprobado.'}
 $env:SEMANTIC_SEARCH_ENABLED='true'
 $env:SEMANTIC_MODEL_DIGEST=$labCorpus.model.digest
 $env:SEMANTIC_OLLAMA_URL=$labUrl
 $env:SEMANTIC_TIMEOUT_MS='60000'
 $env:LAB_LLM_ENABLED='false'
 if($WithLlm){
  $labModel=@($labTags.models | Where-Object { $_.name -eq 'lfm3:1.7b' })
  if($labModel.Count -ne 1){throw 'No se encontró lfm3:1.7b instalado. No se descargará automáticamente.'}
  $env:LAB_LLM_ENABLED='true';$env:LAB_LLM_MODEL='lfm3:1.7b';$env:LAB_LLM_DIGEST=$labModel[0].digest;$env:LAB_LLM_URL=$labUrl
 }
 Push-Location $labRoot
 try {
  if($PublicDns){node -e "require('node:dns').setServers(['1.1.1.1','8.8.8.8']);require('./Backend/scripts/serve-search-lab-v2.cjs').start().catch(()=>{console.error('No pudo iniciarse el laboratorio local.');process.exitCode=1;});"}
  else {node Backend/scripts/serve-search-lab-v2.cjs}
 } finally {Pop-Location}
} catch {throw}
