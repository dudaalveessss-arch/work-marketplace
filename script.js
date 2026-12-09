
/* =================================
   WORK - JAVASCRIPT
================================= */

// Executado quando a página termina de carregar
document.addEventListener("DOMContentLoaded", () => {

    console.log("Work iniciado com sucesso!");

    // Navegação suave pelos links internos
    document.querySelectorAll('a[href^="#"]').forEach(link => {

        link.addEventListener("click", event => {

            const targetId = link.getAttribute("href");

            if (targetId === "#") {
                return;
            }

            const target = document.querySelector(targetId);

            if (target) {
                event.preventDefault();

                target.scrollIntoView({
                    behavior: "smooth",
                    block: "start"
                });
            }
        });

    });

    // Interação visual das categorias
    const serviceCards = document.querySelectorAll(".service-card");

    serviceCards.forEach(card => {

        card.addEventListener("mouseenter", () => {
            card.style.cursor = "pointer";
        });

    });

});
