document.addEventListener("DOMContentLoaded", () => {
  const db = window.workSupabase;

  if (!db) {
    console.error("Supabase não conectado. Confira config.js e a ordem dos scripts.");
    return;
  }

  let currentUser = null;
  let currentProfile = null;
  let categories = [];

  const $ = (id) => document.getElementById(id);

  function message(id, text, error = false) {
    const el = $(id);
    if (!el) return;
    el.textContent = text;
    el.style.color = error ? "#d94b35" : "#16834a";
  }

  function money(value) {
    if (value === null || value === undefined || value === "") return "A combinar";
    return Number(value).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL"
    });
  }

  function openModal(mode = "login") {
    $("work-auth-modal").hidden = false;
    setAuthMode(mode);
  }

  function closeModal() {
    $("work-auth-modal").hidden = true;
  }

  function setAuthMode(mode) {
    $("work-login-form").hidden = mode !== "login";
    $("work-register-form").hidden = mode !== "register";
    $("work-recovery-form").hidden = mode !== "recovery";

    document.querySelectorAll("[data-auth-mode]").forEach(button => {
      button.classList.toggle("active", button.dataset.authMode === mode);
    });

    $("work-auth-heading").textContent =
      mode === "login" ? "Entre na sua conta" :
      mode === "register" ? "Crie sua conta" :
      "Recuperar senha";
  }

  function showView(view) {
    $("work-feed-view").hidden = view !== "feed";
    $("work-account-view").hidden = view !== "account";
    $("work-services-view").hidden = view !== "services";

    document.querySelectorAll("[data-work-view]").forEach(button => {
      button.classList.toggle("active", button.dataset.workView === view);
    });

    if (view === "feed") loadFeed();
    if (view === "account") fillProfileForm();
    if (view === "services") loadMyServices();
  }

  function showMemberArea(profile) {
    $("work-public-actions").hidden = true;
    $("work-user-actions").hidden = false;
    $("work-member-area").hidden = false;

    $("work-user-name").textContent = profile.full_name || currentUser.email;
    $("work-dashboard-title").textContent =
      `Olá, ${(profile.full_name || "usuário").split(" ")[0]}!`;

    const professional = profile.user_type === "professional";

    $("work-dashboard-description").textContent = professional
      ? "Gerencie seus serviços e acompanhe a vitrine do Work."
      : "Encontre profissionais e serviços na sua região.";

    $("work-services-tab").hidden = !professional;

    showView("feed");
    closeModal();
  }

  function showPublicArea() {
    $("work-public-actions").hidden = false;
    $("work-user-actions").hidden = true;
    $("work-member-area").hidden = true;
  }

  async function loadProfile(user) {
    const { data, error } = await db
      .from("profiles")
      .select("id, full_name, phone, user_type, neighborhood")
      .eq("id", user.id)
      .maybeSingle();

    if (error) throw error;

    const metadata = user.user_metadata || {};

    const profileData = {
      id: user.id,
      full_name: data?.full_name || metadata.full_name || "",
      phone: data?.phone || metadata.phone || "",
      user_type: data?.user_type || metadata.user_type || "client",
      neighborhood: data?.neighborhood || metadata.neighborhood || ""
    };

    const { data: saved, error: saveError } = await db
      .from("profiles")
      .upsert(profileData, { onConflict: "id" })
      .select()
      .single();

    if (saveError) throw saveError;

    return saved;
  }

  async function loadSession() {
    const { data, error } = await db.auth.getSession();
    if (error) {
      console.error(error);
      return;
    }

    if (data.session) {
      currentUser = data.session.user;
      try {
        currentProfile = await loadProfile(currentUser);
        showMemberArea(currentProfile);
      } catch (err) {
        console.error("Erro ao carregar perfil:", err);
        message("work-login-message", err.message, true);
      }
    } else {
      showPublicArea();
    }
  }

  document.addEventListener("click", async (event) => {
    const openButton = event.target.closest("[data-open-auth]");
    if (openButton) {
      openModal(openButton.dataset.openAuth);
      const type = openButton.dataset.userType;
      if (type && $("work-register-type")) $("work-register-type").value = type;
    }

    if (event.target.closest("[data-close-work-modal]")) closeModal();

    const authTab = event.target.closest("[data-auth-mode]");
    if (authTab) setAuthMode(authTab.dataset.authMode);

    const viewButton = event.target.closest("[data-work-view]");
    if (viewButton && currentUser) showView(viewButton.dataset.workView);
  });

  $("work-login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    message("work-login-message", "Entrando...");

    const email = $("work-login-email").value.trim();
    const password = $("work-login-password").value;

    const { data, error } = await db.auth.signInWithPassword({ email, password });

    if (error) {
      message("work-login-message", error.message, true);
      return;
    }

    currentUser = data.user;

    try {
      currentProfile = await loadProfile(currentUser);
      showMemberArea(currentProfile);
    } catch (err) {
      message("work-login-message", "Login feito, mas não foi possível carregar seu perfil: " + err.message, true);
    }
  });

  $("work-register-form").addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = $("work-register-name").value.trim();
    const email = $("work-register-email").value.trim();
    const phone = $("work-register-phone").value.trim();
    const type = $("work-register-type").value;
    const neighborhood = $("work-register-neighborhood").value.trim();
    const password = $("work-register-password").value;
    const confirm = $("work-register-confirm").value;

    if (password !== confirm) {
      message("work-register-message", "As senhas não coincidem.", true);
      return;
    }

    message("work-register-message", "Criando sua conta...");

    const { data, error } = await db.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: name,
          phone,
          user_type: type,
          neighborhood
        }
      }
    });

    if (error) {
      message("work-register-message", error.message, true);
      return;
    }

    if (data.session && data.user) {
      currentUser = data.user;

      try {
        currentProfile = await loadProfile(currentUser);
        showMemberArea(currentProfile);
      } catch (err) {
        message("work-register-message", "Conta criada, mas houve erro ao salvar o perfil: " + err.message, true);
      }
    } else {
      message("work-register-message", "Conta criada! Confirme seu e-mail e depois entre no Work.");
    }
  });

  $("work-forgot-password").addEventListener("click", () => {
    $("work-recovery-email").value = $("work-login-email").value;
    setAuthMode("recovery");
  });

  $("work-recovery-form").addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = $("work-recovery-email").value.trim();

    const { error } = await db.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + window.location.pathname
    });

    if (error) {
      message("work-recovery-message", error.message, true);
    } else {
      message("work-recovery-message", "Se o e-mail estiver cadastrado, você receberá as instruções de recuperação.");
    }
  });

  function fillProfileForm() {
    if (!currentProfile) return;

    $("work-profile-name").value = currentProfile.full_name || "";
    $("work-profile-phone").value = currentProfile.phone || "";
    $("work-profile-neighborhood").value = currentProfile.neighborhood || "";
  }

  $("work-profile-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    message("work-profile-message", "Salvando...");

    const updates = {
      id: currentUser.id,
      full_name: $("work-profile-name").value.trim(),
      phone: $("work-profile-phone").value.trim(),
      neighborhood: $("work-profile-neighborhood").value.trim(),
      user_type: currentProfile.user_type
    };

    const { data, error } = await db
      .from("profiles")
      .upsert(updates, { onConflict: "id" })
      .select()
      .single();

    if (error) {
      message("work-profile-message", error.message, true);
      return;
    }

    currentProfile = data;
    $("work-user-name").textContent = data.full_name;
    $("work-dashboard-title").textContent =
      `Olá, ${(data.full_name || "usuário").split(" ")[0]}!`;

    message("work-profile-message", "Dados atualizados com sucesso!");
  });

  async function loadCategories() {
    const { data, error } = await db
      .from("services")
      .select("id, name")
      .order("name");

    if (error) {
      console.error("Erro nas categorias:", error);
      return;
    }

    categories = data || [];

    $("work-service-category").innerHTML = categories.map(item =>
      `<option value="${item.id}">${escapeHTML(item.name)}</option>`
    ).join("");
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function categoryName(id) {
    return categories.find(item => String(item.id) === String(id))?.name || "Serviço";
  }

  async function loadFeed() {
    const container = $("work-feed");
    container.innerHTML = "<p>Carregando serviços...</p>";

    let query = db
      .from("professional_services")
      .select("id, professional_id, service_id, title, description, price, price_type, active, created_at")
      .eq("active", true)
      .order("created_at", { ascending: false });

    const search = $("work-search").value.trim();

    if (search) {
      query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%`);
    }

    const { data, error } = await query;

    if (error) {
      container.innerHTML = `<p class="work-error">Não foi possível carregar os serviços: ${escapeHTML(error.message)}</p>`;
      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML = "<p>Nenhum serviço publicado ainda. Volte em breve!</p>";
      return;
    }

    const professionalIds = [...new Set(data.map(item => item.professional_id))];

    const { data: professionals } = await db
      .from("professional_public_profiles")
      .select("id, full_name, neighborhood")
      .in("id", professionalIds);

    const professionalMap = new Map(
      (professionals || []).map(person => [person.id, person])
    );

    container.innerHTML = data.map(service => {
      const person = professionalMap.get(service.professional_id);
      return `
        <article class="work-service-card">
          <span class="work-card-category">${escapeHTML(categoryName(service.service_id))}</span>
          <h3>${escapeHTML(service.title)}</h3>
          <p>${escapeHTML(service.description || "Consulte este profissional para mais informações.")}</p>
          <strong>${money(service.price)}${service.price_type === "hourly" ? " / hora" : ""}</strong>
          <p>Profissional: ${escapeHTML(person?.full_name || "Profissional Work")}</p>
          <p>Bairro: ${escapeHTML(person?.neighborhood || "Não informado")}</p>
        </article>
      `;
    }).join("");
  }

  $("work-search-button").addEventListener("click", loadFeed);
  $("work-search").addEventListener("keydown", (event) => {
    if (event.key === "Enter") loadFeed();
  });

  async function loadMyServices() {
    const container = $("work-my-services");
    container.innerHTML = "<p>Carregando seus serviços...</p>";

    const { data, error } = await db
      .from("professional_services")
      .select("*")
      .eq("professional_id", currentUser.id)
      .order("created_at", { ascending: false });

    if (error) {
      container.innerHTML = `<p class="work-error">${escapeHTML(error.message)}</p>`;
      return;
    }

    if (!data || data.length === 0) {
      container.innerHTML = "<p>Você ainda não publicou serviços.</p>";
      return;
    }

    container.innerHTML = data.map(service => `
      <article class="work-service-card">
        <span class="work-card-category">${escapeHTML(categoryName(service.service_id))}</span>
        <h3>${escapeHTML(service.title)}</h3>
        <p>${escapeHTML(service.description || "")}</p>
        <strong>${money(service.price)}</strong>
        <p>${service.active ? "Visível no feed" : "Oculto do feed"}</p>
        <div class="work-form-actions">
          <button class="work-btn work-btn-outline" data-edit-service="${service.id}">Editar</button>
          <button class="work-btn work-btn-danger" data-delete-service="${service.id}">Excluir</button>
        </div>
      </article>
    `).join("");

    container.querySelectorAll("[data-edit-service]").forEach(button => {
      button.addEventListener("click", () => editService(data.find(item =>
        String(item.id) === button.dataset.editService
      )));
    });

    container.querySelectorAll("[data-delete-service]").forEach(button => {
      button.addEventListener("click", () => deleteService(button.dataset.deleteService));
    });
  }

  function editService(service) {
    $("work-service-id").value = service.id;
    $("work-service-category").value = service.service_id;
    $("work-service-title").value = service.title;
    $("work-service-description").value = service.description || "";
    $("work-service-price").value = service.price ?? "";
    $("work-service-price-type").value = service.price_type || "fixed";
    $("work-service-active").checked = service.active;
    $("work-service-form-heading").textContent = "Editar serviço";
    $("work-cancel-edit").hidden = false;
    $("work-service-form-heading").scrollIntoView({ behavior: "smooth" });
  }

  function resetServiceForm() {
    $("work-service-form").reset();
    $("work-service-id").value = "";
    $("work-service-active").checked = true;
    $("work-service-form-heading").textContent = "Publicar serviço";
    $("work-cancel-edit").hidden = true;
  }

  $("work-cancel-edit").addEventListener("click", resetServiceForm);

  $("work-service-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    message("work-service-message", "Salvando serviço...");

    if (!categories.length) {
      message("work-service-message", "Não há categorias cadastradas.", true);
      return;
    }

    const id = $("work-service-id").value;
    const priceValue = $("work-service-price").value;

    const service = {
      professional_id: currentUser.id,
      service_id: Number($("work-service-category").value),
      title: $("work-service-title").value.trim(),
      description: $("work-service-description").value.trim(),
      price: priceValue === "" ? null : Number(priceValue),
      price_type: $("work-service-price-type").value,
      active: $("work-service-active").checked
    };

    let result;

    if (id) {
      result = await db
        .from("professional_services")
        .update(service)
        .eq("id", id)
        .eq("professional_id", currentUser.id);
    } else {
      result = await db
        .from("professional_services")
        .insert(service);
    }

    if (result.error) {
      message("work-service-message", result.error.message, true);
      return;
    }

    message("work-service-message", "Serviço salvo com sucesso!");
    resetServiceForm();
    await loadMyServices();
  });

  async function deleteService(id) {
    if (!confirm("Tem certeza que deseja excluir este serviço?")) return;

    const { error } = await db
      .from("professional_services")
      .delete()
      .eq("id", id)
      .eq("professional_id", currentUser.id);

    if (error) {
      alert("Não foi possível excluir: " + error.message);
      return;
    }

    await loadMyServices();
  }

  $("work-logout").addEventListener("click", async () => {
    const { error } = await db.auth.signOut();

    if (error) {
      alert("Erro ao sair: " + error.message);
      return;
    }

    currentUser = null;
    currentProfile = null;
    showPublicArea();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  db.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
      currentUser = null;
      currentProfile = null;
      showPublicArea();
    }
  });

  async function start() {
    await loadCategories();
    await loadSession();
  }

  start();
});
