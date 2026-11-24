function verificarLogin(req, res, next) {
    if (!req.session.usuarioId) {
        return res.redirect("/login");
    }

    next();
}

function verificarCoordenador(req, res, next) {
    if (!req.session.usuarioId) {
        return res.redirect("/login");
    }

    if (req.session.tipo !== "coordenador") {
        return res.status(403).send(
            "Acesso permitido somente à coordenação."
        );
    }

    next();
}

module.exports = {
    verificarLogin,
    verificarCoordenador
};
