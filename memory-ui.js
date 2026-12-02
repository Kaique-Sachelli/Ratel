(function () {
  const api = window.ratelDesktop;
  let page = 0;
  let revision = 0;
  let searchTimer;
  const element = id => document.getElementById(id);
  function status(text) { element('memory-status').textContent = text; }
  function resetProviderSessions() {
    // Novas sessões não carregam as memórias removidas de prompts anteriores.
    memoryEpoch++;
    S.chats.forEach(chat => { delete chat.providerSessionId; });
    save();
  }
  async function refresh() {
    if (!api?.listMemories) { status('As memórias estão disponíveis no aplicativo desktop Ratel.'); return; }
    const request = ++revision;
    try {
      const result = await api.listMemories({ query: element('memory-query').value, page });
      if (request !== revision) return;
      if (result.error) throw new Error(result.error);
      element('memory-enabled').checked = result.enabled;
      const privacy=element('memory-chat-private'),activeChat=cur();
      privacy.disabled=!activeChat||busy;privacy.checked=!!activeChat&&(result.excludedChats||[]).includes(activeChat.id);
      element('memory-chat-name').textContent=activeChat?'Não criar nem usar memórias nesta conversa: '+activeChat.title:'Abra uma conversa para ajustar sua privacidade.';
      element('memory-path').textContent = `Arquivo local: ${result.path}`;
      const vaultStatus = element('memory-obsidian-status');
      if (vaultStatus) {
        const vault = result.obsidian;
        vaultStatus.textContent = vault?.enabled
          ? `${vault.path} · ${vault.error ? 'Pendente: ' + vault.error : 'Sincronização automática a cada 3 segundos'}`
          : 'Desconectado. As notas existentes continuam no cofre.';
      }
      const grpCount = Array.isArray(result.groups) ? result.groups.length : 0;
      status(`${result.total} lembranças relevantes · ${grpCount} grupo${grpCount === 1 ? '' : 's'} · ${result.matched} encontradas`);
      const list = element('memory-list');
      list.replaceChildren();
      if (!result.entries.length) {
        const empty = document.createElement('p');
        empty.className = 'mu'; empty.textContent = 'Nenhuma memória encontrada.'; list.append(empty);
      }
      for (const memory of result.entries) {
        const card = document.createElement('article'); card.className = 'memory-card';
        const title = document.createElement('strong');
        title.textContent = (memory.group ? `[${memory.group}] ` : '') + memory.title;
        const text = document.createElement('p'); text.textContent = memory.summary;
        const footer = document.createElement('div'); footer.className = 'memory-card-footer';
        const date = document.createElement('small'); date.textContent = (memory.pinned?'★ Fixada · ':'')+(memory.manual?'Editada por você · ':'')+(memory.curatedBy==='ai'?'Curada pela IA · ':'')+'Grupo: '+(memory.group||'Geral')+' · '+new Date(memory.updatedAt).toLocaleString('pt-BR');
        const source = document.createElement('button'); source.type = 'button'; source.className = 'ghost'; source.textContent = 'Abrir conversa';
        source.disabled = !S.chats.some(chat => chat.id === memory.chatId);
        source.addEventListener('click', () => { element('ov-memory').hidden = true; openChat(memory.chatId); });
        const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'ghost'; remove.textContent = 'Excluir memória';
        remove.addEventListener('click', async () => {
          if (busy) { status('Aguarde ou cancele a resposta atual antes de excluir memórias.'); return; }
          remove.disabled = true;
          try {
            const response = await api.deleteMemory(memory.id);
            if (response.error || !response.ok) throw new Error(response.error || 'A memória já foi removida.');
            resetProviderSessions();
            await refresh();
          } catch (err) { status(err.message); remove.disabled = false; }
        });
        const pin=document.createElement('button');pin.type='button';pin.className='ghost';pin.textContent=memory.pinned?'Desafixar':'Fixar';
        pin.onclick=async()=>{try{if(busy)throw Error('Aguarde a resposta atual.');const r=await api.updateMemory({id:memory.id,pinned:!memory.pinned});if(r.error)throw Error(r.error);resetProviderSessions();await refresh();}catch(e){status(e.message);}};
        const edit=document.createElement('button');edit.type='button';edit.className='ghost';edit.textContent='Corrigir';
        edit.onclick=()=>{if(card.querySelector('textarea'))return;const editor=document.createElement('textarea');editor.className='rt-memory-editor';editor.value=memory.summary;editor.maxLength=4000;editor.setAttribute('aria-label','Editar memória');const apply=document.createElement('button');apply.type='button';apply.className='ghost';apply.textContent='Salvar correção';const cancel=document.createElement('button');cancel.type='button';cancel.className='ghost';cancel.textContent='Cancelar';const clear=()=>{editor.remove();apply.remove();cancel.remove();};cancel.onclick=clear;apply.onclick=async()=>{try{if(busy)throw Error('Aguarde a resposta atual.');apply.disabled=true;const r=await api.updateMemory({id:memory.id,summary:editor.value});if(r.error)throw Error(r.error);resetProviderSessions();await refresh();}catch(e){status(e.message);apply.disabled=false;}};card.append(editor,apply,cancel);editor.focus();};
        footer.append(date, source, pin, edit, remove); card.append(title, text, footer); list.append(card);
      }
      element('memory-prev').disabled = page === 0;
      element('memory-next').disabled = (page + 1) * 40 >= result.matched;
    } catch (err) { status(`Não foi possível carregar as memórias: ${err.message}`); }
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-memory]');
    if (!button) { if (event.target.id === 'ov-memory') element('ov-memory').hidden = true; return; }
    const action = button.dataset.memory;
    if (action === 'open') { page = 0; element('ov-memory').hidden = false; refresh(); element('memory-query').focus(); }
    if (action === 'close') { element('ov-memory').hidden = true; revision++; }
    if (action === 'prev') { page = Math.max(0, page - 1); refresh(); }
    if (action === 'next') { page++; refresh(); }
    if (action.startsWith('vault-')) {
      if (busy) { status('Aguarde ou cancele a resposta atual antes de alterar a sincronização.'); return; }
      (async () => {
        if (!api?.connectObsidian) throw new Error('Reinicie o Ratel para carregar a sincronização.');
        button.disabled = true;
        const result = action === 'vault-connect' ? await api.connectObsidian()
          : action === 'vault-disconnect' ? await api.disconnectObsidian() : await api.syncObsidian();
        if (result.error) throw new Error(result.error);
        await refresh();
      })().catch(err => status(err.message)).finally(() => { button.disabled = false; });
    }
    if (action === 'clear') {
      if (busy) { status('Aguarde ou cancele a resposta atual antes de limpar memórias.'); return; }
      (async () => {
        const result = await api.clearMemories();
        if (result.error) throw new Error(result.error);
        if (result.ok) { page = 0; resetProviderSessions(); await refresh(); }
      })().catch(err => status(err.message));
    }
  });
  const privacyLabel=document.createElement('label');privacyLabel.className='memory-toggle';
  privacyLabel.innerHTML='<input type="checkbox" id="memory-chat-private"><span id="memory-chat-name"></span>';
  element('memory-enabled').closest('label').after(privacyLabel);
  element('memory-chat-private').onchange=async event=>{const toggle=event.target,chat=cur();if(!chat)return;try{if(busy)throw Error('Aguarde a resposta atual.');const r=await api.setChatMemory({chatId:chat.id,excluded:toggle.checked});if(r.error)throw Error(r.error);resetProviderSessions();await refresh();status(toggle.checked?'Resumos desta conversa removidos. Ela continua no histórico e não usará memórias.':'Novas mensagens desta conversa poderão gerar memórias.');}catch(e){toggle.checked=!toggle.checked;status(e.message);}};
  element('memory-query').addEventListener('input', () => {
    clearTimeout(searchTimer); page = 0; searchTimer = setTimeout(refresh, 180);
  });
  element('memory-enabled').addEventListener('change', async event => {
    const toggle = event.target;
    if (busy) { toggle.checked = !toggle.checked; status('Aguarde ou cancele a resposta atual.'); return; }
    try {
      const result = await api.setMemoryEnabled(toggle.checked);
      if (result.error) throw new Error(result.error);
      resetProviderSessions(); status(toggle.checked ? 'Memórias ativadas nas respostas.' : 'Uso das memórias pausado. Os resumos continuam sendo salvos.');
    } catch (err) { toggle.checked = !toggle.checked; status(err.message); }
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') element('ov-memory').hidden = true; });
  if (api?.onMemoriesChanged) api.onMemoriesChanged(() => {
    resetProviderSessions();
    if (!element('ov-memory').hidden) refresh();
  });
})();
