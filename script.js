
/* =================================
   WORK - JAVASCRIPT
   Autenticação, navegação e busca
================================= */

document.addEventListener("DOMContentLoaded", () => {

    console.log("Work iniciado!");

    const supabase = window.workSupabase;

    // ELEMENTOS
    const modal = document.getElementById("auth-modal");
    const loginForm = document.getElementById("login-form");
    const registerForm = document.getElementById("register-form");
    const recoveryForm = document.getElementById("recovery-form");

    const loginMessage = document.getElementById("login-message");
    const registerMessage = document.getElementById("register-message");
    const recoveryMessage = document.getElementById("recovery-message");

    const authTitle = document.getElementById("auth-title");
    const authDescription = document.getElementById("auth-description");

    const loginTab = document.getElementById("login-tab");
    const registerTab = document.getElementById("register-tab");

    // NAVEGAÇÃO SUAVE
    document.querySelectorAll('a[href^="#"]').forEach(link => {
        link.addEventListener("click", event => {
            const targetId = link.getAttribute("href");

            if (targetId === "#") return;

            const target = document.querySelector(targetId);

            if (target) {

               document.addEventListener("click", function (event) {
    const botao = event.target.closest("[data-open-auth]");

    if (botao) {
        const modal = document.getElementById("auth-modal");

        if (modal) {
            modal.classList.add("active");
            modal.style.display = "flex";
        } else {
            console.error("Janela de cadastro não encontrada.");
        }
    }
});
                event.preventDefault();

                target.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            }
        });
    });

    // MENSAGENS
    function showMessage(element, message, type = "info") {
        if (!element) return;

        element.textContent = message;
        element.className = `form-message ${type}`;
    }

    function clearMessages() {
        [loginMessage, registerMessage, recoveryMessage]
            .forEach(element => {
                if (element) {
                    element.textContent = "";
                    element.className = "form-message";
                }
            });
    }

    // ALTERNAR TELAS DE AUTENTICAÇÃO
    function showAuthScreen(screen) {
        loginForm.hidden = screen !== "login";
        registerForm.hidden = screen !== "register";
        recoveryForm.hidden = screen !== "recovery";

        loginTab.classList.toggle("active", screen === "login");
        registerTab.classList.toggle("active", screen === "register");

        authTitle.textContent = {
            login: "Bem-vindo de volta!",
            register: "Crie sua conta no Work!",
            recovery: "Recupere sua senha"
        }[screen];

        authDescription.textContent = {
            login: "Entre para continuar.",
            register: "Preencha seus dados para começar.",
            recovery: "Enviaremos um link para seu e-mail."
        }[screen];

        clearMessages();
    }

    // ABRIR MODAL
    function openModal(screen = "login", userType = "") {
        if (!modal) return;

        modal.hidden = false;
        document.body.classList.add("modal-open");

        showAuthScreen(screen);

        if (userType) {
            document.getElementById("register-type").value = userType;
        }
    }

    // FECHAR MODAL
    function closeModal() {
        if (!modal) return;

        modal.hidden = true;
        document.body.classList.remove("modal-open");
        clearMessages();
    }

    document.querySelectorAll("[data-open-auth]").forEach(button => {
        button.addEventListener("click", () => {
            openModal(
                button.dataset.openAuth,
                button.dataset.userType || ""
            );
        });
    });

    document.querySelectorAll("[data-close-auth]").forEach(button => {
        button.addEventListener("click", closeModal);
    });

    document.querySelectorAll("[data-auth-tab]").forEach(button => {
        button.addEventListener("click", () => {
            showAuthScreen(button.dataset.authTab);
        });
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && modal && !modal.hidden) {
            closeModal();
        }
    });

    // GARANTIR CONEXÃO
    function checkConnection() {
        if (!supabase) {
            alert(
                "Não foi possível conectar ao Supabase. " +
                "Confira o config.js e a ordem dos scripts no index.html."
            );
            return false;
        }

        return true;
    }

    // SALVAR PERFIL NO BANCO
    async function saveProfile(user, profileData = {}) {
        const { error } = await supabase
            .from("profiles")
            .upsert({
                id: user.id,
                full_name: profileData.full_name || user.user_metadata?.full_name || "",
                phone: profileData.phone || user.user_metadata?.phone || "",
                user_type: profileData.user_type || user.user_metadata?.user_type || "client",
                neighborhood: profileData.neighborhood || user.user_metadata?.neighborhood || ""
            }, {
                onConflict: "id"
            });

        if (error) {
            console.error("Erro ao salvar perfil:", error);
            throw error;
        }
    }

    // CADASTRO
    registerForm.addEventListener("submit", async event => {
        event.preventDefault();

        if (!checkConnection()) return;

        const button = registerForm.querySelector('[type="submit"]');
        button.disabled = true;
        button.textContent = "Criando conta...";

        try {
            const fullName = document.getElementById("register-name").value.trim();
            const email = document.getElementById("register-email").value.trim();
            const phone = document.getElementById("register-phone").value.trim();
            const userType = document.getElementById("register-type").value;
            const neighborhood = document.getElementById("register-neighborhood").value.trim();
            const password = document.getElementById("register-password").value;
            const confirmPassword = document.getElementById("register-confirm-password").value;

            if (password !== confirmPassword) {
                throw new Error("As senhas não são iguais.");
            }

            if (password.length < 6) {
                throw new Error("A senha precisa ter pelo menos 6 caracteres.");
            }

            if (!["client", "professional"].includes(userType)) {
                throw new Error("Selecione o tipo de conta.");
            }

            const { data, error } = await supabase.auth.signUp({
                email,
                password,
                options: {
                    data: {
                        full_name: fullName,
                        phone,
                        user_type: userType,
                        neighborhood
                    }
                }
            });

            if (error) throw error;

            if (data.session && data.user) {
                await saveProfile(data.user, {
                    full_name: fullName,
                    phone,
                    user_type: userType,
                    neighborhood
                });

                showMessage(
                    registerMessage,
                    "Conta criada com sucesso! Você já pode utilizar o Work.",
                    "success"
                );
            } else {
                showMessage(
                    registerMessage,
                    "Cadastro iniciado! Confira seu e-mail para confirmar a conta. Depois, entre no Work.",
                    "success"
                );
            }

        } catch (error) {
            console.error(error);
            showMessage(registerMessage, error.message || "Erro ao criar conta.", "error");
        } finally {
            button.disabled = false;
            button.textContent = "Criar minha conta";
        }
    });

    // LOGIN
    loginForm.addEventListener("submit", async event => {
        event.preventDefault();

        if (!checkConnection()) return;

        const button = loginForm.querySelector('[type="submit"]');
        button.disabled = true;
        button.textContent = "Entrando...";

        try {
            const email = document.getElementById("login-email").value.trim();
            const password = document.getElementById("login-password").value;

            const { data, error } = await supabase.auth.signInWithPassword({
                email,
                password
            });

            if (error) throw error;

            try {
                await saveProfile(data.user);
            } catch (profileError) {
                console.error("Não foi possível sincronizar o perfil:", profileError);

                showMessage(
                    loginMessage,
                    "Login realizado, mas houve um problema ao sincronizar seu perfil: " + profileError.message,
                    "error"
                );
                return;
            }

            showMessage(
                loginMessage,
                "Login realizado com sucesso! Bem-vindo ao Work.",
                "success"
            );

            setTimeout(() => {
                closeModal();
                window.dispatchEvent(new CustomEvent("work:authenticated", {
                    detail: { user: data.user }
                }));
            }, 1200);

        } catch (error) {
            console.error(error);
            showMessage(loginMessage, error.message || "Não foi possível entrar.", "error");
        } finally {
            button.disabled = false;
            button.textContent = "Entrar na minha conta";
        }
    });

    // RECUPERAÇÃO DE SENHA
    recoveryForm.addEventListener("submit", async event => {
        event.preventDefault();

        if (!checkConnection()) return;

        const button = recoveryForm.querySelector('[type="submit"]');
        button.disabled = true;
        button.textContent = "Enviando...";

        try {
            const email = document.getElementById("recovery-email").value.trim();

            const { error } = await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: window.location.origin
            });

            if (error) throw error;

            showMessage(
                recoveryMessage,
                "Se o e-mail estiver cadastrado, você receberá as instruções de recuperação.",
                "success"
            );

        } catch (error) {
            console.error(error);
            showMessage(recoveryMessage, error.message || "Erro ao solicitar recuperação.", "error");
        } finally {
            button.disabled = false;
            button.textContent = "Enviar recuperação";
        }
    });

    // ABRIR RECUPERAÇÃO DE SENHA
    document.getElementById("forgot-password-btn")
        .addEventListener("click", () => {
            const email = document.getElementById("login-email").value.trim();

            showAuthScreen("recovery");

            document.getElementById("recovery-email").value = email;
        });

    // BUSCA VISUAL DE CATEGORIAS
    const searchInput = document.getElementById("service-search-input");
    const searchButton = document.getElementById("search-service-btn");
    const searchFeedback = document.getElementById("search-feedback");

    function searchServices() {
        const term = searchInput.value.trim().toLocaleLowerCase("pt-BR");
        const cards = document.querySelectorAll("#services-grid .service-card");

        let visible = 0;

        cards.forEach(card => {
            const content = card.textContent.toLocaleLowerCase("pt-BR");
            const match = !term || content.includes(term) ||
                card.dataset.category?.includes(term);

            card.hidden = !match;

            if (match) visible++;
        });

        if (searchFeedback) {
            searchFeedback.textContent = visible
                ? `${visible} categoria(s) encontrada(s).`
                : "Nenhuma categoria encontrada. Tente outro termo.";
        }
    }

    searchButton.addEventListener("click", searchServices);

    searchInput.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            searchServices();
        }
    });

    // CATEGORIAS: PREPARAÇÃO PARA A BUSCA DE PROFISSIONAIS
    document.querySelectorAll(".service-link").forEach(button => {
        button.addEventListener("click", () => {
            searchInput.value = button.dataset.service;
            searchServices();

            document.getElementById("servicos").scrollIntoView({
                behavior: "smooth"
            });

            showMessage(
                searchFeedback,
                "Categoria selecionada. A busca de profissionais cadastrados será conectada na próxima etapa.",
                "info"
            );
        });
    });

    // VERIFICAR SESSÃO EXISTENTE
    async function checkSession() {
        if (!supabase) {
            console.error("Cliente Supabase não encontrado.");
            return;
        }

        const { data, error } = await supabase.auth.getSession();

        if (error) {
            console.error("Erro ao verificar sessão:", error);
            return;
        }

        if (data.session) {
            console.log("Usuário autenticado:", data.session.user.email);
        } else {
            console.log("Nenhum usuário conectado.");
        }
    }

    checkSession();

    console.log("Work preparado para autenticação com Supabase.");

});
