// Commandes du site : lecture du message WhatsApp du client et choix du produit pour la fiche fournisseur.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const lire = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const html = lire('index.html'), site = lire('site-web.js');
const fn = (src, nom) => { const m = new RegExp(`function ${nom}\\([^\\n]*\\)\\{(?:[^\\n]*\\}(?=\\n)|[\\s\\S]*?\\n\\})`).exec(src); assert.ok(m, nom); return m[0]; };
const ctx = vm.createContext({});
vm.runInContext([/var CF_BRANDS=.*;/.exec(html)[0], ...['cfNorm', 'cfTokens', 'cfWeak', 'cfSet'].map((n) => fn(html, n)), ...['swLireMessage', 'swTrouver', 'swAvisMsg'].map((n) => fn(site, n)), "var SW_SITE='https://bgmarket.ci';"].join('\n'), ctx);

describe('Commandes du site', () => {
  it('le message du client remplit nom, numéro, adresse et référence', () => {
    const m = ctx.swLireMessage("[16/12 10:00] Client: Bonjour BG-MARKET, voici ma commande (réf. BGM-1612-1000-111) :\n1. Xiaomi Mi 11 Ultra\n\nNom : KOUASSI Jean\nTéléphone : 07 00 00 00 03\nLivraison : Hors d'Abidjan (paiement avant expédition)\nAdresse : Bouaké, Commerce");
    assert.deepEqual({ ...m }, { ref: 'BGM-1612-1000-111', nom: 'KOUASSI Jean', tel: '07 00 00 00 03', zone: "Hors d'Abidjan (paiement avant expédition)", adresse: 'Bouaké, Commerce', note: '' });
    assert.equal(ctx.swLireMessage('').nom, '');
  });
  it('un seul produit exact est choisi ; jamais un modèle voisin ni au hasard', () => {
    const l = [['a', 'Galaxy S24', '256GB', '8GB'], ['b', 'Galaxy S24 Ultra', '256GB', '12GB'], ['c', 'Galaxy S24 Ultra', '512GB', '12GB'], ['d', 'Galaxy A16 4G', '128GB', '4GB'], ['e', 'Galaxy A16 5G', '128GB', '4GB']]
      .map(([id, modele, stockage, ram]) => ({ id, marque: 'Samsung', modele, stockage, ram }));
    assert.equal(ctx.swTrouver('Samsung Galaxy S24 Ultra', '256GB', '', l).id, 'b');
    assert.equal(ctx.swTrouver('Samsung Galaxy S24', '256GB', '', l).id, 'a');
    assert.equal(ctx.swTrouver('Samsung Galaxy A16 5G', '128GB', '4GB', l).id, 'e');
    assert.equal(ctx.swTrouver('Samsung Galaxy A16', '128GB', '', l), null);
    assert.equal(ctx.swTrouver('Samsung Galaxy S24 Ultra', '128GB', '', l), null);
  });
  it('la demande d\'avis part vers WhatsApp Business avec le lien de la fiche', () => {
    assert.match(ctx.swAvisMsg([{ nom: 'Samsung Galaxy A56', url: '/smartphones/samsung/galaxy-a56/' }]), /https:\/\/bgmarket\.ci\/smartphones\/samsung\/galaxy-a56\/#donner-avis/);
    assert.match(fn(site, 'swDemanderAvis'), /waSupplier\(/);
  });
});
