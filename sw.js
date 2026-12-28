// Guarda os arquivos do app para abrir sem internet. A lista e a versão são
// geradas por "npm run versao": qualquer mudança em um arquivo muda este script,
// e é isso que faz o navegador perceber que há versão nova.
/* gerado */
const VERSAO = 'a78c1b19';
const ARQUIVOS = {
  "index.html": "6ePMxZg3Aj9NRIv6Ejhkv47P9iWEv6QCyTdK35duF7M=",
  "manifest.webmanifest": "6nTU4vJZXY1FnOHBR5fNzbq3UyaDYhMsWd60XHNe8mY=",
  "css/app.css": "Y6bRuF6mqsC8DzrvAMjCSzKrrb6qIfjITolVIjJE/bY=",
  "icons/icone-192.png": "oBTjIOW5tLWI8lADLPfp4k/SgKBUverdUOHNWX5WM/U=",
  "icons/icone-512.png": "/kg9+jMxkXxYXTf0QQ5h7AXw0vyaFcogVX56I+4lPFE=",
  "icons/icone.svg": "/rMrvdId/+LLseRynu1IQOEAzi7dosQlEFrA2hX2jbI=",
  "icons/mascara-512.png": "F6zTFvDuQ3WnKOnF3musZRaISuwxkKWxkX5YQylHRwo=",
  "js/app.js": "UjuosfVS42a5FEnameKCjnGFZlfsHvcUfYmjmcPUM68=",
  "js/config.js": "AMYij3ZgvAGHaHpde+z/pM0cUl74uJZRjVKQXWSKUk0=",
  "js/dados.js": "X76ZyTVrgB+dlm1cNSZbJM1GfsV1byTPcrchecx6nNI=",
  "js/dominio/categorias.js": "lQQayZ5mjRP0zY7FbYtBxlBJtz4Gj1zLVrNWJE6lNnc=",
  "js/dominio/datas.js": "SuJ6JGXD3611PVoxV2zZjC5BMUBped/Zln4HI1sjEd8=",
  "js/dominio/dinheiro.js": "c3hYgRP785uDFxsYZu8FHcSznOBGkqnS/D+te8s+AgA=",
  "js/dominio/faturas.js": "kkJ9siu5OaetUwC9bAUPU1fq5Xp57+YkIMdkKapODRY=",
  "js/dominio/fixos.js": "Wcwq4yb+oUdHRwOCwhDrHhqda57LHdptJjMJUHyCdPU=",
  "js/dominio/lancamentos.js": "1YTx0U/YQCQWPKhn2GJczhEbBnYA10LAO5GTvaYWeF4=",
  "js/dominio/resumo.js": "6I8/dFj5TgpoMbGzoDKg3iNsBZoX2FZ4iEASFg5TuFg=",
  "js/estado.js": "i1AGbjF1ziA3VZ0nFAsTK+GQUpTVKtn8yDIqlqoaZCI=",
  "js/firebase.js": "RfNdiz68Gq7GtyLI3s/hZVErMlH7wFDYGNh5lmfo7/k=",
  "js/pwa.js": "5A+za3uiPzHXzG2DEVW0xKDuNNueNG0RXpZSzBL2bd8=",
  "js/sessao.js": "T5iEqIay9+2NxWiw1hCfHs4vSxmpZabFyvacmBR8g+o=",
  "js/telas/ajustes.js": "aT5jN/CL6LkT+Qyy6CFgZsixqEevSlLO25zkm42XjDU=",
  "js/telas/cartoes.js": "7y8DplEqESKN9nSCghYJkAl8WScoyHzn541OK/WHi6Y=",
  "js/telas/categorias.js": "QksZYYzmzsMM5QL3OcvFERM1abcDN4hThLF/Cn1qBBI=",
  "js/telas/contas.js": "piiyfomXnnjRRIxu3zUbgYQ4IC+Cu99Pj090KegI5NM=",
  "js/telas/entrar.js": "9kvJf6uJvtxVKrolfpRVyGi6LjhM1x+SexHjYoc0RgM=",
  "js/telas/fatura.js": "5LXqnZv9rMzw7gHIdw16hNkh3ZKYLUVMWZt6HMeF+8E=",
  "js/telas/fixos.js": "oG536x+zb/lIwYl0kY6C7vQuTxPkB5xa+zgXd4eYhgU=",
  "js/telas/form-lancamento.js": "0TqgjVTaokreeKsWlYkWS3595STvFXVWKYgz9Fsz5+Y=",
  "js/telas/graficos.js": "F9Xqf/d00baZdBDd3f0UwuUFhV6qhu3XHu92JE+gbZI=",
  "js/telas/inicio.js": "YSRUnaNC1T0fH8Y1O9CmMK5/X3NJYT88CPdzkb/c1WM=",
  "js/telas/lancamentos.js": "sZeFAi/R5budiJmG+Utqle0rkLhbbK2SLgts9S+bhwQ=",
  "js/telas/simulador.js": "dtWGPFh1zqR4RgTlcGXdc0j3OyyZ57VfS3oJFCd2cqM=",
  "js/ui/componentes.js": "2nPf6IMFDFYpXNOqzaqicUoj/azPxP5gaU1Q/SGp2KU=",
  "js/ui/dom.js": "yP6yckbFTzhipxJaS/C1o74COtUHYLGD5AjYMj8jwPc=",
  "js/ui/graficos.js": "0RbQaV38Yq5IuWnReTtXvccmT0kjysG2loHhQvJeySk=",
  "vendor/firebase.js": "t48TjdNvSkzxwW8VX4YEAjv2XN+0aDIGSITlMEcx7dk="
};
/* fim */
const CACHE = `financeiro-${VERSAO}`;
const RAIZ = new URL('./', self.location).href;

self.addEventListener('install', (e) => {
  // "integrity" garante que nenhum arquivo antigo de cache intermediário se
  // misture com os novos: se um não bater, a instalação falha e tenta de novo depois.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(Object.entries(ARQUIVOS)
    .map(([url, hash]) => new Request(url, { cache: 'reload', integrity: `sha256-${hash}` })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('financeiro-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => { if (e.data === 'atualizar') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(RAIZ)) return; // Firebase passa direto
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const alvo = request.mode === 'navigate' ? `${RAIZ}index.html` : request;
    return (await cache.match(alvo, { ignoreSearch: true })) || fetch(request);
  })());
});
