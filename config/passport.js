const passport = require("passport");
const LocalStrategy = require("passport-local").Strategy;
const bcrypt = require("bcryptjs");
const {
    fn,
    col,
    where
} = require("sequelize");

const { Usuario } = require("../models");

passport.use(new LocalStrategy({
    usernameField: "email",
    passwordField: "senha"
}, async (email, senha, done) => {
    try {
        const emailNormalizado = String(email || "")
            .trim()
            .toLowerCase();

        const usuario = await Usuario.findOne({
            where: where(
                fn("LOWER", fn("TRIM", col("email"))),
                emailNormalizado
            )
        });

        if (!usuario || !usuario.ativo || !usuario.senha) {
            return done(null, false);
        }

        const senhaValida = await bcrypt.compare(
            senha,
            usuario.senha
        );

        if (!senhaValida) {
            return done(null, false);
        }

        return done(null, usuario);
    } catch (erro) {
        return done(erro);
    }
}));

passport.serializeUser((usuario, done) => {
    done(null, usuario.id);
});

passport.deserializeUser(async (id, done) => {
    try {
        const usuario = await Usuario.findByPk(id);

        if (!usuario || !usuario.ativo) {
            return done(null, false);
        }

        return done(null, usuario);
    } catch (erro) {
        return done(erro);
    }
});

module.exports = passport;
