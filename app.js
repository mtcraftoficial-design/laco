import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const $ = (selector) => document.querySelector(selector);
const state = { client: null, user: null, profile: null, page: 'dogs', signup: false, role: 'person', dogs: [] };
const authView = $('#authView'), appView = $('#appView'), appMain = $('#appMain');

function escapeHTML(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function toast(message) {
  const element = $('#toast'); element.textContent = message; element.classList.add('show');
  window.clearTimeout(toast.timer); toast.timer = window.setTimeout(() => element.classList.remove('show'), 3000);
}
function showAuth(message = '') {
  state.user = null; state.profile = null; state.dogs = [];
  appView.classList.add('hidden'); authView.classList.remove('hidden');
  $('#authMessage').textContent = message;
}
function setAuthMode(signup) {
  state.signup = signup;
  $('#authEyebrow').textContent = signup ? 'FAZ PARTE DA COMUNIDADE' : 'BEM-VINDA À COMUNIDADE';
  $('#authTitle').textContent = signup ? 'Cria a tua conta' : 'Entra na Laço';
  $('#authIntro').textContent = signup ? 'Uma conta para ajudar ou gerir a tua associação.' : 'Usa o teu email para entrar na tua conta.';
  $('#signupFields').classList.toggle('hidden', !signup);
  $('#authSubmit').textContent = signup ? 'Criar conta' : 'Iniciar sessão';
  $('#authToggle').textContent = signup ? 'Já tens conta? Iniciar sessão' : 'Ainda não tens conta? Criar conta';
  $('#password').autocomplete = signup ? 'new-password' : 'current-password';
  $('#authMessage').textContent = '';
}
function setRole(role) {
  state.role = role;
  document.querySelectorAll('.role-option').forEach((button) => button.classList.toggle('active', button.dataset.role === role));
  $('#associationNameWrap').classList.toggle('hidden', role !== 'association');
}
function setPage(page) {
  state.page = page; renderApp();
}
function renderNav() {
  const options = state.profile.role === 'association'
    ? [['dashboard', 'Resumo'], ['dogs', 'Os meus cães'], ['requests', 'Pedidos']]
    : [['dogs', 'Descobrir cães'], ['requests', 'Os meus pedidos']];
  $('#mainNav').innerHTML = options.map(([page, label]) => `<button class="nav-button ${state.page === page ? 'active' : ''}" data-page="${page}">${label}</button>`).join('');
  $('#userLabel').textContent = state.profile.full_name || state.user.email || 'Membro';
}
function pageHead(title, subtitle, action = '') {
  return `<div class="page-head"><div><div class="eyebrow">LAÇO · ${state.profile.role === 'association' ? 'ÁREA DA ASSOCIAÇÃO' : 'COMUNIDADE'}</div><h1>${title}</h1><p>${subtitle}</p></div>${action}</div>`;
}
function loading() { appMain.innerHTML = '<div class="loading">A carregar…</div>'; }
function renderError(error, title = 'Não foi possível carregar os dados') {
  appMain.innerHTML = `${pageHead(title, 'Verifica a ligação e tenta novamente.')}<div class="error-box">${escapeHTML(error.message || error)}</div><button class="subtle-button" data-action="refresh">Tentar novamente</button>`;
}
async function getDogs({ own = false } = {}) {
  let query = state.client.from('dogs').select('*').order('created_at', { ascending: false });
  query = own ? query.eq('association_id', state.user.id) : query.eq('is_active', true);
  const { data, error } = await query;
  if (error) throw error;
  state.dogs = data || [];
  return state.dogs;
}

async function renderApp() {
  if (!state.profile) return;
  authView.classList.add('hidden'); appView.classList.remove('hidden'); renderNav(); loading();
  if (state.profile.role === 'association' && !state.profile.is_verified) { renderPending(); return; }
  try {
    if (state.profile.role === 'association' && state.page === 'dashboard') await renderAssociationDashboard();
    else if (state.profile.role === 'association' && state.page === 'requests') await renderAssociationRequests();
    else if (state.profile.role === 'association') await renderAssociationDogs();
    else if (state.page === 'requests') await renderPersonRequests();
    else await renderCommunityDogs();
  } catch (error) { renderError(error); }
}
function renderPending() {
  appMain.innerHTML = `<section class="pending"><div class="pending-icon">🏡</div><h1>Estamos a confirmar a associação</h1><p>A equipa da Laço precisa de confirmar a associação antes de ela poder publicar cães e receber pedidos. Após a verificação, atualiza esta página.</p><button class="button primary" data-action="refresh-profile">Verificar estado</button></section>`;
}
async function renderCommunityDogs() {
  const dogs = await getDogs();
  const cardMarkup = dogs.map((dog) => `<article class="dog-card"><div class="dog-art ${escapeHTML(dog.color)}"><span>${escapeHTML(dog.emoji || '🐶')}</span><label class="dog-label">${escapeHTML(dog.help || 'À procura de ajuda')}</label></div><div class="dog-content"><h3>${escapeHTML(dog.name)}</h3><div class="dog-meta">${escapeHTML(dog.details || 'Informações não adicionadas')}</div><div class="dog-help"><i>🐾</i><span>${escapeHTML(dog.help || 'Conhece este cão')}</span></div><button class="button primary wide" data-action="request" data-id="${dog.id}">Quero ajudar</button></div></article>`).join('');
  appMain.innerHTML = `${pageHead(`Olá, ${escapeHTML(state.profile.full_name || 'amigo/a')}`, 'Descobre cães e envia um pedido diretamente à associação.', '<button class="subtle-button" data-action="refresh">↻ Atualizar</button>')}<section class="hero"><div class="hero-copy"><div class="eyebrow">UMA REDE PARA CADA CÃO</div><h2>Pequenos gestos.<br>Grandes laços.</h2><p>Encontra associações perto de ti, conhece os cães e descobre como podes ajudar.</p><div class="stats"><span class="stat"><b>${dogs.length}</b> cães disponíveis</span><span class="stat">Pedidos chegam diretamente às associações</span></div></div></section><div class="section-title"><h2>Cães à procura de ajuda</h2></div>${dogs.length ? `<div class="grid">${cardMarkup}</div>` : '<div class="empty"><strong>Ainda não há cães publicados</strong>As associações verificadas ainda não publicaram cães. Volta mais tarde.</div>'}`;
}
async function renderPersonRequests() {
  const { data: requests, error } = await state.client.from('help_requests').select('*').eq('person_id', state.user.id).order('created_at', { ascending: false });
  if (error) throw error;
  let dogNames = {};
  if (requests?.length) {
    const { data: dogs, error: dogsError } = await state.client.from('dogs').select('id,name').in('id', [...new Set(requests.map((request) => request.dog_id))]);
    if (dogsError) throw dogsError;
    dogNames = Object.fromEntries((dogs || []).map((dog) => [dog.id, dog.name]));
  }
  const rows = (requests || []).map((request) => `<div class="list-row"><div><h3>${escapeHTML(dogNames[request.dog_id] || 'Cão')}</h3><p>${escapeHTML(request.message)}</p><div class="row-meta">Enviado ${new Date(request.created_at).toLocaleDateString('pt-PT')}</div></div><span class="badge ${request.status === 'Respondido' ? 'done' : ''}">${escapeHTML(request.status)}</span></div>`).join('');
  appMain.innerHTML = `${pageHead('Os meus pedidos', 'Acompanha as mensagens que enviaste às associações.', '<button class="subtle-button" data-action="refresh">↻ Atualizar</button>')}${rows ? `<section class="panel list">${rows}</section>` : '<div class="empty"><strong>Ainda não enviaste pedidos</strong>Quando quiseres ajudar um cão, o teu pedido aparece aqui.</div>'}`;
}
async function renderAssociationDashboard() {
  const dogs = await getDogs({ own: true });
  const ids = dogs.map((dog) => dog.id);
  let requests = [];
  if (ids.length) {
    const { data, error } = await state.client.from('help_requests').select('*').in('dog_id', ids);
    if (error) throw error;
    requests = data || [];
  }
  appMain.innerHTML = `${pageHead(`Olá, ${escapeHTML(state.profile.association_name || 'Associação')}`, 'Gere os cães e acompanha quem quer ajudar.', '<button class="subtle-button" data-action="refresh">↻ Atualizar</button>')}<section class="panel-grid"><div class="metric"><strong>${dogs.filter((dog) => dog.is_active).length}</strong><span>Cães publicados</span></div><div class="metric"><strong>${requests.filter((request) => request.status === 'Novo').length}</strong><span>Pedidos novos</span></div><div class="metric"><strong>${requests.length}</strong><span>Pedidos recebidos</span></div></section><div class="section-title"><h2>Atalhos</h2></div><section class="panel"><div class="list-row"><div><h3>Publica ou atualiza perfis</h3><p>Adiciona cães, altera informações e arquiva perfis quando já não precisam de ajuda.</p></div><button class="small-button" data-page="dogs">Gerir cães</button></div><div class="list-row"><div><h3>Responde a quem quer ajudar</h3><p>Vê a mensagem e o email da pessoa que enviou o pedido.</p></div><button class="small-button" data-page="requests">Abrir pedidos</button></div></section>`;
}
async function renderAssociationDogs() {
  const dogs = await getDogs({ own: true });
  const cards = dogs.map((dog) => `<article class="dog-card"><div class="dog-art ${escapeHTML(dog.color)}"><span>${escapeHTML(dog.emoji || '🐶')}</span><label class="dog-label">${dog.is_active ? 'Publicado' : 'Arquivado'}</label></div><div class="dog-content"><h3>${escapeHTML(dog.name)}</h3><div class="dog-meta">${escapeHTML(dog.details || 'Sem detalhes')}</div><div class="dog-help"><i>🐾</i><span>${escapeHTML(dog.help || 'Sem pedido de ajuda')}</span></div><div class="actions"><button class="small-button" data-action="edit-dog" data-id="${dog.id}">Editar</button>${dog.is_active ? `<button class="small-button danger" data-action="archive-dog" data-id="${dog.id}">Arquivar</button>` : ''}</div></div></article>`).join('');
  appMain.innerHTML = `${pageHead('Gerir cães', 'Mantém os perfis e pedidos de ajuda atualizados.', '<button class="button primary" data-action="add-dog">+ Adicionar cão</button>')}${cards ? `<div class="grid">${cards}</div>` : '<div class="empty"><strong>Ainda não publicaste cães</strong>Adiciona um perfil para as pessoas poderem enviar pedidos de ajuda.</div>'}`;
}
async function renderAssociationRequests() {
  const dogs = await getDogs({ own: true });
  if (!dogs.length) {
    appMain.innerHTML = `${pageHead('Pedidos recebidos', 'Os pedidos para os teus cães aparecem aqui.', '<button class="subtle-button" data-action="refresh">↻ Atualizar</button>')}<div class="empty"><strong>Publica primeiro um cão</strong>Quando alguém quiser ajudar, o pedido chega a esta página.</div>`;
    return;
  }
  const { data: requests, error } = await state.client.from('help_requests').select('*').in('dog_id', dogs.map((dog) => dog.id)).order('created_at', { ascending: false });
  if (error) throw error;
  if (!requests?.length) {
    appMain.innerHTML = `${pageHead('Pedidos recebidos', 'Os pedidos para os teus cães aparecem aqui.', '<button class="subtle-button" data-action="refresh">↻ Atualizar</button>')}<div class="empty"><strong>Ainda sem pedidos</strong>Quando alguém quiser ajudar, o pedido chega aqui.</div>`;
    return;
  }
  const personIDs = [...new Set(requests.map((request) => request.person_id))];
  const { data: people, error: peopleError } = await state.client.from('profiles').select('id,full_name,email').in('id', personIDs);
  if (peopleError) throw peopleError;
  const peopleByID = Object.fromEntries((people || []).map((person) => [person.id, person]));
  const dogsByID = Object.fromEntries(dogs.map((dog) => [dog.id, dog]));
  const rows = requests.map((request) => {
    const person = peopleByID[request.person_id] || {};
    return `<div class="list-row"><div><h3>${escapeHTML(dogsByID[request.dog_id]?.name || 'Cão')} · ${escapeHTML(person.full_name || 'Membro Laço')}</h3><p>${escapeHTML(request.message)}</p><div class="row-meta">${escapeHTML(person.email || '')} · ${new Date(request.created_at).toLocaleString('pt-PT')}</div></div><div class="row-actions"><span class="badge ${request.status === 'Respondido' ? 'done' : ''}">${escapeHTML(request.status)}</span>${request.status !== 'Respondido' ? `<button class="small-button" data-action="respond" data-id="${request.id}">Marcar respondido</button>` : ''}</div></div>`;
  }).join('');
  appMain.innerHTML = `${pageHead('Pedidos recebidos', 'Contacta as pessoas que querem ajudar os teus cães.', '<button class="subtle-button" data-action="refresh">↻ Atualizar</button>')}<section class="panel list">${rows}</section>`;
}

function openDogDialog(dog = null) {
  $('#dogForm').reset(); $('#dogId').value = dog?.id || '';
  $('#dogDialogTitle').textContent = dog ? 'Editar perfil' : 'Adicionar cão';
  $('#dogName').value = dog?.name || ''; $('#dogDetails').value = dog?.details || ''; $('#dogHelp').value = dog?.help || '';
  $('#dogDialog').showModal();
}
function openRequestDialog(dog) {
  $('#requestDogId').value = dog.id; $('#requestTitle').textContent = `Quero ajudar ${dog.name}`;
  $('#requestIntro').textContent = 'A associação responsável recebe o teu pedido e combina contigo os próximos passos.';
  $('#requestMessage').value = ''; $('#requestDialog').showModal();
}

$('#authToggle').addEventListener('click', () => setAuthMode(!state.signup));
$('#mainNav').addEventListener('click', (event) => {
  const button = event.target.closest('[data-page]');
  if (button) setPage(button.dataset.page);
});
document.querySelectorAll('.role-option').forEach((button) => button.addEventListener('click', () => setRole(button.dataset.role)));
$('#logoutButton').addEventListener('click', async () => { const { error } = await state.client.auth.signOut(); if (error) toast(error.message); });
$('#authForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!state.client) return;
  const button = $('#authSubmit'); button.disabled = true; button.textContent = 'A processar…'; $('#authMessage').textContent = '';
  const email = $('#email').value.trim(); const password = $('#password').value;
  try {
    if (state.signup) {
      const fullName = $('#fullName').value.trim(); const associationName = $('#associationName').value.trim();
      if (!fullName || (state.role === 'association' && !associationName)) throw new Error('Preenche os campos em falta.');
      const { data, error } = await state.client.auth.signUp({ email, password, options: { data: { full_name: fullName, role: state.role, association_name: associationName }, emailRedirectTo: window.location.origin + window.location.pathname } });
      if (error) throw error;
      if (!data.session) $('#authMessage').textContent = 'Conta criada. Confirma o email que te enviámos e depois inicia sessão.';
    } else {
      const { error } = await state.client.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
  } catch (error) { $('#authMessage').textContent = error.message || 'Não foi possível concluir. Tenta novamente.'; }
  finally { button.disabled = false; button.textContent = state.signup ? 'Criar conta' : 'Iniciar sessão'; }
});
$('#dogForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = $('#dogId').value;
  const values = { name: $('#dogName').value.trim(), details: $('#dogDetails').value.trim(), help: $('#dogHelp').value.trim() };
  const result = id ? await state.client.from('dogs').update(values).eq('id', id) : await state.client.from('dogs').insert({ ...values, association_id: state.user.id, emoji: '🐶', color: 'mint' });
  if (result.error) return toast(result.error.message);
  $('#dogDialog').close(); toast(id ? 'Perfil atualizado.' : 'Cão publicado.'); await renderApp();
});
$('#requestForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const { error } = await state.client.from('help_requests').insert({ person_id: state.user.id, dog_id: $('#requestDogId').value, message: $('#requestMessage').value.trim() });
  if (error) return toast(error.message);
  $('#requestDialog').close(); toast('Pedido enviado à associação.'); setPage('requests');
});
document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => document.getElementById(button.dataset.close).close()));
appMain.addEventListener('click', async (event) => {
  const pageButton = event.target.closest('[data-page]');
  if (pageButton) { setPage(pageButton.dataset.page); return; }
  const button = event.target.closest('[data-action]'); if (!button || !state.client) return;
  const { action, id } = button.dataset;
  try {
    if (action === 'refresh') { await renderApp(); return; }
    if (action === 'refresh-profile') { await loadProfile(state.user); return; }
    if (action === 'add-dog') { openDogDialog(); return; }
    if (action === 'request') { const dog = state.dogs.find((item) => item.id === id); if (dog) openRequestDialog(dog); return; }
    if (action === 'edit-dog') { const dog = state.dogs.find((item) => item.id === id); if (dog) openDogDialog(dog); return; }
    if (action === 'archive-dog') {
      if (!window.confirm('Arquivar este perfil? O cão deixa de aparecer na lista, mas os pedidos anteriores ficam guardados.')) return;
      const { error } = await state.client.from('dogs').update({ is_active: false }).eq('id', id);
      if (error) throw error; toast('Perfil arquivado.'); await renderApp(); return;
    }
    if (action === 'respond') {
      const { error } = await state.client.from('help_requests').update({ status: 'Respondido' }).eq('id', id);
      if (error) throw error; toast('Pedido atualizado.'); await renderApp();
    }
  } catch (error) { toast(error.message || 'Não foi possível concluir.'); }
});

async function loadProfile(user) {
  if (!user) return showAuth();
  state.user = user;
  const { data, error } = await state.client.from('profiles').select('*').eq('id', user.id).single();
  if (error) { showAuth(`Não consegui carregar o perfil: ${error.message}`); return; }
  state.profile = data;
  state.page = data.role === 'association' ? 'dashboard' : 'dogs';
  await renderApp();
}

const config = window.LACO_CONFIG || {};
const configured = /^https:\/\/.+\.supabase\.co$/.test(config.supabaseUrl || '') && config.supabasePublishableKey && !String(config.supabasePublishableKey).includes('YOUR_');
if (!configured) {
  $('#configNotice').classList.remove('hidden'); $('#authSubmit').disabled = true;
} else {
  try {
    state.client = createClient(config.supabaseUrl, config.supabasePublishableKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    state.client.auth.onAuthStateChange((_event, session) => { window.setTimeout(() => session ? loadProfile(session.user) : showAuth(), 0); });
    const { data, error } = await state.client.auth.getSession();
    if (error) throw error;
    if (data.session) await loadProfile(data.session.user); else showAuth();
  } catch (error) { showAuth(`Não foi possível ligar ao Supabase: ${error.message}`); }
}
