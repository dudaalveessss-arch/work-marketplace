document.addEventListener('DOMContentLoaded', () => {
  const db = window.workSupabase;
  const $ = (id) => document.getElementById(id);
  const state = { user: null, profile: null, role: null, services: [], publicProfiles: {} };

  const modal = $('auth-modal');
  const showMessage = (id, text, type = '') => { const el = $(id); if (el) { el.textContent = text; el.className = `form-message ${type}`.trim(); } };
  const clearMessages = () => ['login-message','register-message','recovery-message','profile-message','service-message'].forEach(id => showMessage(id,''));
  const setAuthScreen = (screen) => {
    $('login-form').hidden = screen !== 'login'; $('register-form').hidden = screen !== 'register'; $('recovery-form').hidden = screen !== 'recovery';
    document.querySelectorAll('[data-auth-tab]').forEach(b => b.classList.toggle('active', b.dataset.authTab === screen));
    $('auth-title').textContent = screen === 'register' ? 'Crie sua conta no Work!' : screen === 'recovery' ? 'Recupere sua senha' : 'Bem-vindo ao Work!';
    $('auth-description').textContent = screen === 'register' ? 'Preencha seus dados para começar.' : screen === 'recovery' ? 'Enviaremos um link para seu e-mail.' : 'Entre para continuar.';
    clearMessages();
  };
  const openModal = (screen = 'login', role = '') => { modal.hidden = false; document.body.classList.add('modal-open'); setAuthScreen(screen); if (role) $('register-type').value = role; };
  const closeModal = () => { modal.hidden = true; document.body.classList.remove('modal-open'); };
  document.querySelectorAll('[data-open-auth]').forEach(b => b.addEventListener('click', () => openModal(b.dataset.openAuth, b.dataset.userType || '')));
  document.querySelectorAll('[data-close-auth]').forEach(b => b.addEventListener('click', closeModal));
  document.querySelectorAll('[data-auth-tab]').forEach(b => b.addEventListener('click', () => setAuthScreen(b.dataset.authTab)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });
  $('forgot-password-btn').addEventListener('click', () => { $('recovery-email').value = $('login-email').value.trim(); setAuthScreen('recovery'); });

  function setView(view) {
    $('dashboard-view').hidden = view !== 'dashboard'; $('account-view').hidden = view !== 'account'; $('my-services-view').hidden = view !== 'my-services';
    document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    if (view === 'account') loadProfileForm();
    if (view === 'my-services') loadMyServices();
    if (view === 'dashboard') loadFeed();
    $('app-area').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));

  async function ensureProfile(user, fallback = {}) {
    const { data: existing, error: readError } = await db.from('profiles').select('id,full_name,phone,user_type,neighborhood,avatar_url').eq('id', user.id).maybeSingle();
    if (readError) throw readError;
    if (existing) return existing;
    const payload = {
      id: user.id,
      full_name: fallback.full_name || user.user_metadata?.full_name || user.email?.split('@')[0] || '',
      phone: fallback.phone || user.user_metadata?.phone || '',
      user_type: fallback.user_type || user.user_metadata?.user_type || 'client',
      neighborhood: fallback.neighborhood || user.user_metadata?.neighborhood || ''
    };
    const { data, error } = await db.from('profiles').insert(payload).select('id,full_name,phone,user_type,neighborhood,avatar_url').single();
    if (error) throw error;
    return data;
  }

  function showMemberArea(profile) {
    state.profile = profile; state.role = profile.user_type;
    $('public-nav').hidden = true; $('public-actions').hidden = true; $('user-actions').hidden = false;
    $('header-user').textContent = profile.full_name || state.user.email;
    $('app-area').hidden = false; $('dashboard-title').textContent = state.role === 'professional' ? 'Painel do profissional' : 'Área do cliente';
    $('dashboard-subtitle').textContent = `Olá, ${profile.full_name || 'bem-vindo(a)'}! ${state.role === 'professional' ? 'Gerencie seus serviços e acompanhe sua vitrine.' : 'Encontre profissionais e serviços na sua região.'}`;
    $('my-services-tab').hidden = state.role !== 'professional';
    $('feed-title').textContent = state.role === 'professional' ? 'Serviços de outros profissionais' : 'Encontre o serviço que você precisa';
    setView('dashboard');
  }

  async function loadProfileForm() {
    if (!state.user) return;
    const { data, error } = await db.from('profiles').select('id,full_name,phone,user_type,neighborhood').eq('id', state.user.id).single();
    if (error) { showMessage('profile-message', error.message, 'error'); return; }
    state.profile = data; $('profile-name').value = data.full_name || ''; $('profile-phone').value = data.phone || ''; $('profile-neighborhood').value = data.neighborhood || '';
  }

  $('profile-form').addEventListener('submit', async e => {
    e.preventDefault(); const button = e.submitter; button.disabled = true; button.textContent = 'Salvando...';
    try {
      const updates = { full_name: $('profile-name').value.trim(), phone: $('profile-phone').value.trim(), neighborhood: $('profile-neighborhood').value.trim() };
      const { data, error } = await db.from('profiles').update(updates).eq('id', state.user.id).select('id,full_name,phone,user_type,neighborhood,avatar_url').single();
      if (error) throw error; state.profile = data; $('header-user').textContent = data.full_name; showMessage('profile-message', 'Seus dados foram atualizados!', 'success');
    } catch (err) { showMessage('profile-message', err.message || 'Não foi possível salvar.', 'error'); }
    finally { button.disabled = false; button.textContent = 'Salvar alterações'; }
  });

  async function loadFeed() {
    const container = $('member-feed'); container.innerHTML = '<div class="loading">Carregando serviços...</div>';
    try {
      let query = db.from('professional_services').select('id,professional_id,title,description,price,price_type,active,created_at').eq('active', true).order('created_at', { ascending: false });
      const { data, error } = await query; if (error) throw error;
      let services = data || [];
      if (state.role === 'professional') services = services.filter(s => s.professional_id !== state.user.id);
      const ids = [...new Set(services.map(s => s.professional_id).filter(Boolean))];
      let profiles = [];
      if (ids.length) { const result = await db.from('professional_public_profiles').select('id,full_name,neighborhood,avatar_url').in('id', ids); if (result.error) throw result.error; profiles = result.data || []; }
      state.publicProfiles = Object.fromEntries(profiles.map(p => [p.id, p])); state.services = services;
      renderFeed(services);
    } catch (err) { container.innerHTML = `<div class="empty-state">Não foi possível carregar o feed: ${escapeHtml(err.message)}<br>Confira as políticas e a view no Supabase.</div>`; }
  }
  function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function priceText(s) { if (s.price_type === 'quote' || s.price == null || s.price === '') return 'Preço a combinar'; const value = Number(s.price).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}); return s.price_type === 'hourly' ? `${value} / hora` : value; }
  function renderFeed(list) {
    const container = $('member-feed'); if (!list.length) { container.innerHTML = '<div class="empty-state">Ainda não há serviços publicados. Volte mais tarde para conferir as novidades.</div>'; return; }
    container.innerHTML = list.map(s => { const p = state.publicProfiles[s.professional_id] || {}; return `<article class="service-card"><p class="eyebrow">SERVIÇO WORK</p><h3>${escapeHtml(s.title)}</h3><p>${escapeHtml(s.description || 'Entre em contato para saber mais sobre este serviço.')}</p><div class="service-price">${escapeHtml(priceText(s))}</div><div class="professional-name">${escapeHtml(p.full_name || 'Profissional Work')}</div><div class="service-meta">${escapeHtml(p.neighborhood || 'Petrolina - PE')}</div></article>`; }).join('');
  }
  function filterFeed() { const term = $('feed-search').value.trim().toLocaleLowerCase('pt-BR'); const filtered = state.services.filter(s => { const p = state.publicProfiles[s.professional_id] || {}; return [s.title,s.description,p.full_name,p.neighborhood].join(' ').toLocaleLowerCase('pt-BR').includes(term); }); renderFeed(filtered); }
  $('feed-search-btn').addEventListener('click', filterFeed); $('feed-search').addEventListener('keydown', e => { if (e.key === 'Enter') filterFeed(); });

  function resetServiceForm() { $('service-form').reset(); $('service-id').value = ''; $('service-active').checked = true; $('service-form-title').textContent = 'Publicar um serviço'; $('cancel-service-edit').hidden = true; showMessage('service-message',''); }
  $('cancel-service-edit').addEventListener('click', resetServiceForm);
  async function loadMyServices() {
    const box = $('professional-services-list'); box.innerHTML = '<div class="loading">Carregando seus serviços...</div>';
    const { data, error } = await db.from('professional_services').select('id,professional_id,title,description,price,price_type,active,created_at').eq('professional_id', state.user.id).order('created_at', { ascending: false });
    if (error) { box.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`; return; }
    if (!data?.length) { box.innerHTML = '<div class="empty-state">Você ainda não publicou serviços. Use o formulário acima para criar sua primeira publicação.</div>'; return; }
    box.innerHTML = data.map(s => `<article class="manage-item"><div><strong>${escapeHtml(s.title)}</strong><p class="service-meta">${escapeHtml(priceText(s))} · ${s.active ? 'Visível no feed' : 'Pausado'}</p><p class="muted">${escapeHtml(s.description || '')}</p></div><div class="manage-buttons"><button class="btn btn-outline" data-edit-service="${s.id}">Editar</button><button class="btn btn-ghost" data-toggle-service="${s.id}" data-active="${s.active}">${s.active ? 'Pausar' : 'Ativar'}</button><button class="btn btn-ghost" data-delete-service="${s.id}">Excluir</button></div></article>`).join('');
    box.querySelectorAll('[data-edit-service]').forEach(b => b.addEventListener('click', () => { const s = data.find(x => x.id === b.dataset.editService); $('service-id').value = s.id; $('service-title').value = s.title || ''; $('service-description').value = s.description || ''; $('service-price').value = s.price ?? ''; $('service-price-type').value = s.price_type || 'fixed'; $('service-active').checked = !!s.active; $('service-form-title').textContent = 'Editar serviço'; $('cancel-service-edit').hidden = false; $('service-form-title').scrollIntoView({behavior:'smooth'}); }));
    box.querySelectorAll('[data-toggle-service]').forEach(b => b.addEventListener('click', async () => { const { error } = await db.from('professional_services').update({active: b.dataset.active !== 'true'}).eq('id', b.dataset.toggleService).eq('professional_id', state.user.id); if (error) alert(error.message); else loadMyServices(); }));
    box.querySelectorAll('[data-delete-service]').forEach(b => b.addEventListener('click', async () => { if (!confirm('Excluir este serviço?')) return; const { error } = await db.from('professional_services').delete().eq('id', b.dataset.deleteService).eq('professional_id', state.user.id); if (error) alert(error.message); else loadMyServices(); }));
  }
  $('service-form').addEventListener('submit', async e => {
    e.preventDefault(); const button = e.submitter; button.disabled = true;
    try {
      const title = $('service-title').value.trim(); const priceValue = $('service-price').value;
      const payload = { professional_id: state.user.id, title, description: $('service-description').value.trim(), price: priceValue === '' ? null : Number(priceValue), price_type: $('service-price-type').value, active: $('service-active').checked };
      const id = $('service-id').value; const result = id ? await db.from('professional_services').update(payload).eq('id', id).eq('professional_id', state.user.id) : await db.from('professional_services').insert(payload);
      if (result.error) throw result.error; showMessage('service-message', id ? 'Serviço atualizado!' : 'Serviço publicado!', 'success'); resetServiceForm(); await loadMyServices();
    } catch (err) { showMessage('service-message', err.message || 'Não foi possível salvar o serviço.', 'error'); }
    finally { button.disabled = false; }
  });

  $('login-form').addEventListener('submit', async e => {
    e.preventDefault(); if (!db) return showMessage('login-message','Conexão com Supabase não encontrada.','error');
    const button = e.submitter; button.disabled = true; button.textContent = 'Entrando...';
    try { const { data, error } = await db.auth.signInWithPassword({ email: $('login-email').value.trim(), password: $('login-password').value }); if (error) throw error; state.user = data.user; const profile = await ensureProfile(data.user); closeModal(); showMemberArea(profile); }
    catch (err) { showMessage('login-message', err.message || 'Não foi possível entrar.','error'); }
    finally { button.disabled = false; button.textContent = 'Entrar'; }
  });
  $('register-form').addEventListener('submit', async e => {
    e.preventDefault(); if (!db) return showMessage('register-message','Conexão com Supabase não encontrada.','error');
    const button = e.submitter; button.disabled = true; button.textContent = 'Criando conta...';
    try {
      const password = $('register-password').value; if (password !== $('register-confirm-password').value) throw new Error('As senhas não são iguais.');
      const profileData = { full_name: $('register-name').value.trim(), phone: $('register-phone').value.trim(), user_type: $('register-type').value, neighborhood: $('register-neighborhood').value.trim() };
      const { data, error } = await db.auth.signUp({ email: $('register-email').value.trim(), password, options: { data: profileData } }); if (error) throw error;
      if (data.session && data.user) { state.user = data.user; const profile = await ensureProfile(data.user, profileData); closeModal(); showMemberArea(profile); }
      else showMessage('register-message','Cadastro iniciado! Confirme seu e-mail e depois entre no Work.','success');
    } catch (err) { showMessage('register-message', err.message || 'Erro ao criar conta.','error'); }
    finally { button.disabled = false; button.textContent = 'Criar minha conta'; }
  });
  $('recovery-form').addEventListener('submit', async e => { e.preventDefault(); try { const { error } = await db.auth.resetPasswordForEmail($('recovery-email').value.trim(), {redirectTo: location.origin + location.pathname}); if (error) throw error; showMessage('recovery-message','Se o e-mail estiver cadastrado, enviaremos as instruções.','success'); } catch(err) { showMessage('recovery-message',err.message,'error'); } });
  $('logout-btn').addEventListener('click', async () => { const { error } = await db.auth.signOut(); if (error) return alert(error.message); state.user = null; state.profile = null; $('app-area').hidden = true; $('public-nav').hidden = false; $('public-actions').hidden = false; $('user-actions').hidden = true; window.scrollTo({top:0,behavior:'smooth'}); });

  async function start() {
    if (!db) { console.error('Cliente Supabase não encontrado. Confira config.js e a ordem dos scripts.'); return; }
    const { data, error } = await db.auth.getSession(); if (error) { console.error(error); return; }
    if (data.session) { try { state.user = data.session.user; const profile = await ensureProfile(state.user); showMemberArea(profile); } catch (err) { console.error('Erro ao carregar perfil:', err); alert('Sua sessão foi encontrada, mas não foi possível carregar seu perfil: ' + err.message); } }
    db.auth.onAuthStateChange(async (event, session) => { if (event === 'SIGNED_OUT') { state.user = null; state.profile = null; $('app-area').hidden = true; $('public-nav').hidden = false; $('public-actions').hidden = false; $('user-actions').hidden = true; } });
    console.log('Work iniciado e pronto para uso.');
  }
  start();
});
